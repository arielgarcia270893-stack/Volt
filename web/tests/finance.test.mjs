import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import * as finance from '../lib/finance.ts'
for(const cancel of [true,false])for(const method of ['PIX','CREDIT_CARD'])test('Reserva '+method+(cancel?' e cancelamento':' e estorno integral'),async()=>{
 const d=new DatabaseSync(':memory:')
 for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())d.exec(readFileSync('drizzle/'+f,'utf8'))
 const b={id:'0001',name:'Fictício',status:'quoted',price:90.5,date:'2099-01-01',time:'08:00'}
 d.prepare('insert into demo_state values(?,?,?,?)').run('one',1,JSON.stringify({bookings:[b]}),'now')
 d.exec("insert into volt_vault values('one','dummy','now')")
 const DB={prepare(sql){let stmt=d.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}},batch:arr=>arr.map(s=>s.run())}
 let payment,count=0,refunds=0
 const fetchMock=async(url,o)=>{
 const body=JSON.parse(o.body||'{}')
 if(url.includes('customers?'))return Response.json({data:[{id:'cus_1'}]})
 if(url.endsWith('/payments')){count++;payment={...body,status:'PENDING',invoiceUrl:'https://www.asaas.com/i/test',id:'pay_1'}}
 if(url.endsWith('/refund')){refunds++;payment.status='REFUNDED'}
 if(o.method==='DELETE')payment.deleted=true
 return Response.json(payment)
 }
 const src=readFileSync('app/motorista/financeiro/route.ts','utf8').replace(/^import .*$/gm,'').replaceAll('export ','')
 const lib=readFileSync('lib/finance.ts','utf8').replaceAll('export ','')
 const handle=Function('env','authorizeDriver','unseal','fetch',stripTypeScriptTypes(lib+'\n'+src)+';return handle')({DB,VOLT_VAULT_V1:'test',VOLT_LIVE_PAYMENTS:'enabled'},async()=>({ok:true,userId:'one'}),async()=>'$aact_prod_'+'x'.repeat(30),fetchMock)
 const call=async(action,fields={})=>(await handle(new Request('https://volt.invalid',{method:'POST',headers:{'x-volt':'finance','Content-Type':'application/json'},body:JSON.stringify({action,...fields})}))).json()
 const issue={id:b.id,method,cpf:'52998224725',revision:1,cents:9050}
 assert.ok((await call('issue',{...issue,cents:1})).error)
 assert.deepEqual(await call('issue',issue),{ok:true})
 assert.ok((await call('issue',issue)).error)
 assert.equal(count,1)
 const row=(await call('list')).rows[0]
 assert.equal(row.url,payment.invoiceUrl)
 const cmd={id:row.id,cents:9050}
 assert.ok((await call('refund',cmd)).error)
 if(cancel){
  assert.deepEqual(await call('cancel',cmd),{ok:true})
  assert.equal((await call('list')).rows[0].state,'DELETED')
  assert.equal(refunds,0)
  d.close()
  return
 }
 payment.status=method==='PIX'?'RECEIVED':'CONFIRMED'
 const status=()=>JSON.parse(d.prepare('select payload from demo_state').get().payload).bookings[0].status
 assert.deepEqual(await call('sync',cmd),{ok:true})
 assert.equal(status(),'confirmed')
 assert.deepEqual(await call('refund',cmd),{ok:true})
 assert.equal(status(),'cancelled')
 assert.equal((await call('list')).rows[0].state,'REFUNDED')
 assert.ok((await call('refund',cmd)).error)
 assert.equal(refunds,1)
 d.close()
})
