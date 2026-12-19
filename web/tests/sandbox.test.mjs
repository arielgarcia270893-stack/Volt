// Modo de testes do Asaas (VOLT_ASAAS_ENV=sandbox): a chave define o
// endereço da API, chaves de um ambiente nunca vão para o outro e o
// histórico de testes fica separado do de produção.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {stripTypeScriptTypes} from 'node:module'
import {gateway,keyMode,Refused} from '../lib/finance.ts'
import {verifyAccount} from '../lib/volt-vault.ts'

const PROD='$aact_prod_'+'p'.repeat(30),TEST='$aact_hmlg_'+'h'.repeat(30),TOKEN='w'.repeat(40)
const lib=readFileSync('lib/finance.ts','utf8').replaceAll('export ','')
const load=(file,names)=>Function(...names,stripTypeScriptTypes(lib+'\n'+readFileSync(file,'utf8').replace(/^import .*$/gm,'').replaceAll('export ',''))+';return {handle:typeof handle==="function"?handle:undefined,POST:typeof POST==="function"?POST:undefined}')

test('Chave de teste nunca vai para produção e vice-versa',async()=>{
 assert.equal(keyMode(PROD),'production')
 assert.equal(keyMode(TEST),'sandbox')
 assert.equal(keyMode('$aact_dev_'+'x'.repeat(30)),null)
 assert.throws(()=>gateway(TEST,'production'),Refused)
 assert.throws(()=>gateway(PROD,'sandbox'),Refused)
 assert.doesNotThrow(()=>gateway(PROD)) // padrão é produção
 const original=globalThis.fetch,urls=[]
 globalThis.fetch=async url=>{urls.push(url);return Response.json({general:'APPROVED'})}
 try{
  assert.equal(await verifyAccount(TEST,'sandbox'),'verified')
  assert.equal(await verifyAccount(PROD,'sandbox'),'format')
  assert.equal(await verifyAccount(TEST),'format')
  assert.equal(await verifyAccount(PROD),'verified')
  assert.deepEqual(urls,['https://api-sandbox.asaas.com/v3/myAccount/status/','https://api.asaas.com/v3/myAccount/status/'])
 }finally{globalThis.fetch=original}
})

test('Fluxo completo no sandbox sem liberar cobranças reais, com histórico separado',async()=>{
 const d=new DatabaseSync(':memory:')
 for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())d.exec(readFileSync('drizzle/'+f,'utf8'))
 d.prepare('insert into demo_state values(?,?,?,?)').run('one',1,JSON.stringify({bookings:[{id:'0001',name:'Fictício',status:'quoted',price:120,date:'2099-01-01',time:'08:00'}]}),'now')
 d.exec("insert into volt_vault values('one','dummy','now')")
 const DB={prepare(sql){const stmt=d.prepare(sql);return {bind(...args){return {first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})}}}},batch:arr=>arr.map(s=>s.run())}
 let payment,key=TEST
 const urls=[]
 const fetchMock=async(url,o)=>{
  urls.push(url)
  const body=JSON.parse(o.body||'{}')
  if(url.includes('customers?'))return Response.json({data:[{id:'cus_1'}]})
  if(url.endsWith('/payments'))payment={...body,status:'PENDING',invoiceUrl:'https://sandbox.asaas.com/i/abc123',id:'pay_9'}
  return Response.json(payment)
 }
 // Sem VOLT_LIVE_PAYMENTS: só o modo de testes libera a emissão.
 const env={DB,VOLT_VAULT_V1:'x',VOLT_ASAAS_ENV:'sandbox',VOLT_ASAAS_WEBHOOK_TOKEN:TOKEN}
 const finance=load('app/motorista/financeiro/route.ts',['env','authorizeDriver','unseal','fetch'])(env,async()=>({ok:true,userId:'one'}),async()=>key,fetchMock).handle
 const hook=load('app/api/asaas/webhook/route.ts',['env','unseal','fetch'])(env,async()=>key,fetchMock).POST
 const call=async(action,f={})=>(await finance(new Request('https://volt.test',{method:'POST',headers:{'x-volt':'finance','Content-Type':'application/json'},body:JSON.stringify({action,...f})}))).json()
 const send=async()=>(await hook(new Request('https://volt.test/api/asaas/webhook',{method:'POST',headers:{'asaas-access-token':TOKEN,'Content-Type':'application/json'},body:JSON.stringify({event:'PAYMENT_RECEIVED',payment:{id:'pay_9',externalReference:payment.externalReference}})}))).json()

 const listed=await call('list')
 assert.equal(listed.mode,'sandbox')
 assert.equal(listed.quotes.length,1)
 assert.deepEqual(await call('issue',{id:'0001',method:'PIX',cpf:'52998224725',revision:1,cents:12000}),{ok:true})
 assert.ok(urls.every(u=>u.startsWith('https://api-sandbox.asaas.com/v3/')))
 const row=(await call('list')).rows[0]
 assert.equal(row.url,'https://sandbox.asaas.com/i/abc123')
 assert.equal(d.prepare('select mode from volt_charges').get().mode,'sandbox')
 payment.status='RECEIVED'
 assert.deepEqual(await send(),{ok:true})
 assert.equal(JSON.parse(d.prepare('select payload from demo_state').get().payload).bookings[0].status,'confirmed')

 // Voltando para produção: o histórico de testes some da lista e é ignorado.
 delete env.VOLT_ASAAS_ENV;key=PROD
 const prod=await call('list')
 assert.equal(prod.mode,'production')
 assert.deepEqual(prod.rows,[])
 assert.ok((await call('sync',{id:row.id})).error)
 const before=urls.length
 assert.deepEqual(await send(),{ok:true,ignored:'mode'})
 assert.equal(urls.length,before)
 // E produção continua travada sem VOLT_LIVE_PAYMENTS.
 assert.ok((await call('issue',{id:'0001',method:'PIX',cpf:'52998224725',revision:2,cents:12000})).error)
})
