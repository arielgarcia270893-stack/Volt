import {test} from 'node:test'
import assert from 'node:assert/strict'
import {available,mergeRider,riderView} from '../lib/riders.ts'
const trip={id:'0001',type:'one',date:'2099-05-05',time:'10:00',duration:60,status:'accepted',name:'Exemplo',rider:'one'}
const db={bookings:[trip],nextId:2,settings:{buffer:30},blocks:[]}
test('Reserva aceita respeita o intervalo e bloqueios',()=>{
 const next={...trip,id:'0002',time:'11:29'}
 assert.equal(available(db,next),false)
 next.time='11:30'
 assert.equal(available(db,next),true)
 assert.equal(available({...db,blocks:[{date:trip.date,time:'11:30',endDate:trip.date,endTime:'12:00'}]},next),false)
})
test('Passageiro não altera a tarifa nem confirma sem orçamento',()=>{
 const view=riderView(db,'one','driver')
 view.bookings[0].price=5
 assert.equal(mergeRider(db,view,'one','driver').bookings[0].price,undefined)
 view.bookings[0].status='confirmed'
 assert.equal(mergeRider(db,view,'one','driver'),null)
 assert.equal(riderView(db,'two','driver').bookings.length,0)
})
import {removePilotProfile} from '../lib/riders.ts'
import {authorizeView} from '../lib/volt-access.ts'
test('Convidado precisa de aprovação e só abre a tela de passageiro',async()=>{
 const req=new Request('https://example.org',{headers:{'oai-authenticated-user-id':'rider','oai-authenticated-user-email':'pilot@example.org'}})
 const env={VOLT_DRIVER_EMAIL:'driver@example.org',DB:{prepare(){return {bind:()=>({first:()=>({user_id:'owner'})})}}}}
 assert.equal((await authorizeView(req,env,true)).ok,false)
 env.VOLT_PILOT_EMAILS='pilot@example.org'
 assert.equal((await authorizeView(req,env,false)).ok,false)
 assert.deepEqual(await authorizeView(req,env,true),{ok:true,userId:'owner',driver:false,actor:'rider'})
})
test('Excluir perfil preserva outros usuários e não apaga pagamentos reais',()=>{
 const s={...db,riders:{one:{},two:{}},bookings:[{...trip,status:'completed'},{...trip,rider:'two',id:'0002'}]}
 assert.equal(removePilotProfile(db,'one','driver'),null)
 const next=removePilotProfile(s,'one','driver')
 assert.deepEqual(next.riders,{two:{}})
 assert.deepEqual(next.bookings,[s.bookings[1]])
 s.bookings[0].liveId='real'
 assert.equal(removePilotProfile(s,'one','driver'),null)
})
