import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'

const TOKEN='t'.repeat(40)
const lib=readFileSync('lib/finance.ts','utf8').replaceAll('export ','')
const load=(file,names)=>Function(...names,stripTypeScriptTypes(lib+'\n'+readFileSync(file,'utf8').replace(/^import .*$/gm,'').replaceAll('export ',''))+';return {handle:typeof handle==="function"?handle:undefined,POST:typeof POST==="function"?POST:undefined}')

function setup(){
 const d=new DatabaseSync(':memory:')
 for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())d.exec(readFileSync('drizzle/'+f,'utf8'))
 const b={id:'0001',name:'Fictício',status:'quoted',price:90.5,date:'2099-01-01',time:'08:00'}
 d.prepare('insert into demo_state values(?,?,?,?)').run('one',1,JSON.stringify({bookings:[b]}),'now')
 d.exec("insert into volt_vault values('one','dummy','now')")
 const DB={prepare(sql){const stmt=d.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}},batch:arr=>arr.map(s=>s.run())}
 const s={d,payment:null,calls:0,down:false}
 const fetchMock=async(url,o)=>{
  s.calls++
  if(s.down)return new Response('',{status:500})
  const body=JSON.parse(o.body||'{}')
  if(url.includes('customers?'))return Response.json({data:[{id:'cus_1'}]})
  if(url.endsWith('/payments'))s.payment={...body,status:'PENDING',invoiceUrl:'https://www.asaas.com/i/test',id:'pay_1'}
  return Response.json(s.payment)
 }
 const env={DB,VOLT_VAULT_V1:'test',VOLT_LIVE_PAYMENTS:'enabled',VOLT_ASAAS_WEBHOOK_TOKEN:TOKEN}
 const finance=load('app/motorista/financeiro/route.ts',['env','authorizeDriver','unseal','fetch'])(env,async()=>({ok:true,userId:'one'}),async()=>'$aact_prod_'+'x'.repeat(30),fetchMock).handle
 const hook=load('app/api/asaas/webhook/route.ts',['env','unseal','fetch'])(env,async()=>'$aact_prod_'+'x'.repeat(30),fetchMock).POST
 s.env=env
 s.panel=async(action,fields={})=>(await finance(new Request('https://volt.invalid',{method:'POST',headers:{'x-volt':'finance','Content-Type':'application/json'},body:JSON.stringify({action,...fields})}))).json()
 s.send=async(event,payment,token=TOKEN)=>{
  const r=await hook(new Request('https://volt.invalid/api/asaas/webhook',{method:'POST',headers:{'asaas-access-token':token,'Content-Type':'application/json'},body:JSON.stringify({id:'evt_1',event,payment})}))
  return {status:r.status,body:await r.json()}
 }
 s.booking=()=>JSON.parse(d.prepare('select payload from demo_state').get().payload).bookings[0].status
 s.revision=()=>d.prepare('select revision from demo_state').get().revision
 s.charge=()=>d.prepare('select * from volt_charges').get()
 return s
}
async function issued(){
 const s=setup()
 assert.deepEqual(await s.panel('issue',{id:'0001',method:'PIX',cpf:'52998224725',revision:1,cents:9050}),{ok:true})
 s.event=()=>({id:'pay_1',externalReference:s.charge().id,status:'RECEIVED'})
 return s
}

test('Webhook recusa token ausente, errado ou não configurado sem consultar o Asaas',async()=>{
 const s=await issued(),before=s.calls
 assert.equal((await s.send('PAYMENT_RECEIVED',s.event(),'')).status,401)
 assert.equal((await s.send('PAYMENT_RECEIVED',s.event(),'x'.repeat(40))).status,401)
 s.env.VOLT_ASAAS_WEBHOOK_TOKEN='curto'
 assert.equal((await s.send('PAYMENT_RECEIVED',s.event(),'curto')).status,503)
 assert.equal(s.calls,before)
 assert.equal(s.booking(),'quoted')
})

test('Webhook confia no Asaas, não no conteúdo do aviso, e confirma a reserva paga',async()=>{
 const s=await issued()
 // Aviso diz RECEIVED, mas o Asaas ainda responde PENDING: nada muda.
 assert.deepEqual(await s.send('PAYMENT_RECEIVED',s.event()),{status:200,body:{ok:true,unchanged:true}})
 assert.equal(s.booking(),'quoted')
 s.payment.status='RECEIVED'
 assert.deepEqual(await s.send('PAYMENT_RECEIVED',s.event()),{status:200,body:{ok:true}})
 assert.equal(s.booking(),'confirmed')
 assert.equal(s.charge().state,'RECEIVED')
 assert.equal(s.charge().url,null)
 // Aviso repetido não altera a reserva de novo.
 const rev=s.revision()
 assert.deepEqual(await s.send('PAYMENT_RECEIVED',s.event()),{status:200,body:{ok:true,unchanged:true}})
 assert.equal(s.revision(),rev)
})

test('Webhook registra estorno e cancelamento feitos direto no Asaas',async()=>{
 const s=await issued()
 s.payment.status='CONFIRMED'
 assert.equal((await s.send('PAYMENT_CONFIRMED',s.event())).status,200)
 assert.equal(s.booking(),'confirmed')
 s.payment.status='REFUNDED'
 assert.equal((await s.send('PAYMENT_REFUNDED',s.event())).status,200)
 assert.equal(s.charge().state,'REFUNDED')
 assert.equal(s.booking(),'cancelled')
 const t=await issued()
 t.payment.deleted=true
 assert.equal((await t.send('PAYMENT_DELETED',t.event())).status,200)
 assert.equal(t.charge().state,'DELETED')
 assert.equal(t.booking(),'cancelled')
})

test('Webhook ignora avisos de outras cobranças sem consultar o Asaas',async()=>{
 const s=await issued(),before=s.calls
 for(const [event,payment] of [
  ['TRANSFER_DONE',s.event()],
  ['PAYMENT_RECEIVED',{...s.event(),externalReference:'outra-loja-123'}],
  ['PAYMENT_RECEIVED',{...s.event(),externalReference:'volt-00000000-0000-0000-0000-000000000000'}],
  ['PAYMENT_RECEIVED',{...s.event(),id:'pay_outro'}],
 ]){
  const r=await s.send(event,payment)
  assert.equal(r.status,200)
  assert.ok(r.body.ignored)
 }
 assert.equal(s.calls,before)
 assert.equal(s.booking(),'quoted')
})

test('Webhook pede nova tentativa em falha temporária e não insiste em dados divergentes',async()=>{
 const s=await issued()
 s.payment.status='RECEIVED'
 s.down=true
 assert.equal((await s.send('PAYMENT_RECEIVED',s.event())).status,503)
 assert.equal(s.booking(),'quoted')
 s.down=false
 s.payment.value=1
 const r=await s.send('PAYMENT_RECEIVED',s.event())
 assert.equal(r.status,200)
 assert.equal(r.body.ignored,'review')
 assert.equal(s.charge().state,'PENDING')
 assert.equal(s.booking(),'quoted')
})

test('Webhook aguarda a emissão em andamento no painel',async()=>{
 const s=setup(),ref='volt-11111111-1111-1111-1111-111111111111'
 s.d.prepare("insert into volt_charges(id,owner,booking,passenger,ride,cents,method,state,updated,created) values(?,?,?,?,?,?,?,?,?,?)").run(ref,'one','0001','Fictício','2099-01-01 08:00',9050,'PIX','CREATING',Date.now(),Date.now())
 assert.equal((await s.send('PAYMENT_CREATED',{id:'pay_1',externalReference:ref})).status,503)
 assert.equal(s.calls,0)
})
