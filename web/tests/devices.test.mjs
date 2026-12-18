// Cenários de vários aparelhos na rota /api/demo-state: motorista e dois
// passageiros autorizados, cada um com sua sessão, sobre um banco real (SQLite
// com as migrações do projeto). Cobre acesso cruzado, edição simultânea,
// toques repetidos e repetição depois de perder a conexão.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {z} from 'zod'
import * as riders from '../lib/riders.ts'
import {authorizeView} from '../lib/volt-access.ts'

const people={driver:'motorista@example.test',ana:'ana@example.test',bia:'bia@example.test',eva:'eva@example.test'}
function setup(){
 const d=new DatabaseSync(':memory:')
 for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())d.exec(readFileSync('drizzle/'+f,'utf8'))
 const DB={prepare(sql){const stmt=d.prepare(sql);return {bind(...args){return {first:async()=>stmt.get(...args)??null,run:async()=>({meta:stmt.run(...args)})}}}}}
 const env={DB,VOLT_DRIVER_EMAIL:people.driver,VOLT_PILOT_EMAILS:people.ana+','+people.bia}
 const src=stripTypeScriptTypes(readFileSync('app/api/demo-state/route.ts','utf8').replace(/^import .*$/gm,'').replaceAll('export ',''))
 const route=Function('env','z','authorizeView','available','mergeRider','riderView','removePilotProfile','notifyDriver',src+';return {GET,PUT}')(env,z,authorizeView,riders.available,riders.mergeRider,riders.riderView,riders.removePilotProfile,async()=>{})
 // Um "aparelho" guarda a última revisão e o estado que recebeu, como o app.js.
 const device=who=>{
  const headers={'oai-authenticated-user-id':'id-'+who,'oai-authenticated-user-email':people[who],'x-volt-view':who==='driver'?'driver':'rider'}
  const me={revision:0,state:null,
   async get(){const r=await route.GET(new Request('https://volt.test/api/demo-state',{headers}));const b=await r.json();if(r.ok){me.revision=b.revision;me.state=b.state}return {status:r.status,body:b}},
   async put(state=me.state,revision=me.revision,extra={}){const r=await route.PUT(new Request('https://volt.test/api/demo-state',{method:'PUT',headers:{...headers,'content-type':'application/json',...extra},body:JSON.stringify({revision,state})}));const b=await r.json();if(r.ok){me.revision=b.revision;me.state=state}return {status:r.status,body:b}}}
  return me
 }
 return {d,device}
}
const blank=()=>({bookings:[],blocks:[],profile:{name:'Volt',email:'',phone:'',demoCard:false},preferences:{drinks:[],snacks:[],ambience:'Sem preferência',notes:''},settings:{drinks:['Água'],snacks:['Castanhas'],buffer:30},nextId:1})
const trip=(state,name,time='10:00')=>({...structuredClone(state),bookings:[...state.bookings,{id:String(state.nextId).padStart(4,'0'),status:'pending',type:'one',origin:'Origem fictícia',destination:'Destino fictício',date:'2099-03-10',time,returnDate:'',returnTime:'',wait:'60',hours:'3',passengers:'1',bags:'0',notes:'',name,phone:'',prefs:{drinks:[],snacks:[],ambience:'Sem preferência',notes:''}}]})
async function opened(){
 const s=setup(),driver=s.device('driver')
 await driver.get()
 assert.equal((await driver.put(blank())).status,200)
 return {...s,driver}
}

test('Pessoa fora da lista do piloto não acessa nada',async()=>{
 const {device}=await opened(),eva=device('eva')
 assert.equal((await eva.get()).status,403)
 assert.equal((await eva.put(blank(),1)).status,403)
})

test('Cada passageiro vê e altera somente as próprias viagens',async()=>{
 const {device,driver}=await opened(),ana=device('ana'),bia=device('bia')
 await ana.get()
 assert.equal((await ana.put(trip(ana.state,'Ana'))).status,200)
 await bia.get()
 assert.equal(bia.state.bookings.length,0)
 // Bia tenta mandar a viagem da Ana como se fosse dela: vira uma nova viagem inválida.
 await ana.get()
 const forged={...bia.state,bookings:[{...ana.state.bookings[0],status:'cancelled'}]}
 assert.equal((await bia.put(forged)).status,409)
 await driver.get()
 assert.equal(driver.state.bookings[0].status,'pending')
 assert.equal(driver.state.bookings[0].rider,'id-ana')
 // A viagem nova da Bia fica registrada em nome dela, não no de quem ela informar.
 await bia.get()
 const mine=trip(bia.state,'Bia','15:00');mine.bookings[0].rider='id-ana'
 assert.equal((await bia.put(mine)).status,200)
 await driver.get()
 assert.deepEqual(driver.state.bookings.map(b=>b.rider),['id-ana','id-bia'])
 await ana.get()
 assert.deepEqual(ana.state.bookings.map(b=>b.name),['Ana'])
 assert.equal('rider' in ana.state.bookings[0],false)
})

test('Toque repetido e repetição após perder a conexão não duplicam a reserva',async()=>{
 const {device,driver}=await opened(),ana=device('ana')
 await ana.get()
 const request=trip(ana.state,'Ana'),revision=ana.revision
 assert.equal((await ana.put(request,revision)).status,200)
 // Resposta perdida: o app reenvia o mesmo pedido com a revisão antiga.
 assert.equal((await ana.put(request,revision)).status,409)
 await driver.get()
 assert.equal(driver.state.bookings.length,1)
})

test('Edição simultânea em dois aparelhos do motorista: a segunda é recusada sem perder dados',async()=>{
 const {device}=await opened(),phone=device('driver'),laptop=device('driver')
 await phone.get();await laptop.get()
 const priced=structuredClone(phone.state);priced.settings.km='4.5'
 assert.equal((await phone.put(priced)).status,200)
 const blocked=structuredClone(laptop.state);blocked.blocks=[{id:'b1',date:'2099-03-10',time:'08:00',endDate:'2099-03-10',endTime:'09:00'}]
 assert.equal((await laptop.put(blocked)).status,409)
 await laptop.get()
 assert.equal(laptop.state.settings.km,'4.5')
 assert.equal(laptop.state.blocks.length,0)
})

test('Motorista não aceita dois pedidos no mesmo horário nem pula etapas',async()=>{
 const {device,driver}=await opened(),ana=device('ana'),bia=device('bia')
 await ana.get();await ana.put(trip(ana.state,'Ana','10:00'))
 await bia.get();await bia.put(trip(bia.state,'Bia','10:30'))
 await driver.get()
 const accept=(state,id,extra={})=>({...state,bookings:state.bookings.map(b=>b.id===id?{...b,status:'accepted',duration:60,...extra}:b)})
 assert.equal((await driver.put(accept(driver.state,'0001'))).status,200)
 assert.equal((await driver.put(accept(driver.state,'0002'))).status,409)
 const jump={...driver.state,bookings:driver.state.bookings.map(b=>b.id==='0001'?{...b,status:'completed'}:b)}
 assert.equal((await driver.put(jump)).status,409)
})

test('Passageiro não confirma viagem sem pagamento aprovado, mesmo editando o pedido',async()=>{
 const {device,driver}=await opened(),ana=device('ana')
 await ana.get();await ana.put(trip(ana.state,'Ana'))
 await driver.get()
 await driver.put({...driver.state,bookings:driver.state.bookings.map(b=>({...b,status:'accepted',duration:60}))})
 await driver.put({...driver.state,bookings:driver.state.bookings.map(b=>({...b,status:'quoted',price:200}))})
 await ana.get()
 const cheat=structuredClone(ana.state);cheat.bookings[0].status='confirmed';cheat.bookings[0].price=1
 assert.equal((await ana.put(cheat)).status,409)
 const fake=structuredClone(ana.state);fake.bookings[0].status='confirmed'
 fake.bookings[0].payments=[{id:'p1',method:'pix',status:'approved',amountCents:100,simulation:true,createdAt:'now'}]
 assert.equal((await ana.put(fake)).status,409)
 await driver.get()
 assert.equal(driver.state.bookings[0].status,'quoted')
 assert.equal(driver.state.bookings[0].price,200)
})

test('Gravação vinda de outro site é recusada',async()=>{
 const {driver}=await opened()
 assert.equal((await driver.put(driver.state,driver.revision,{'sec-fetch-site':'cross-site'})).status,403)
 assert.equal((await driver.put(driver.state,driver.revision,{origin:'https://outro.example'})).status,403)
})
