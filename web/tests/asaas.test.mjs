import test from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare} from 'miniflare'
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
test('Asaas no Worker consulta somente a conta e nunca segue redirecionamentos', async()=>{
 const src=stripTypeScriptTypes(readFileSync('lib/volt-vault.ts','utf8'))
 let code=200,calls=0
 const m=new Miniflare({modules:true,compatibilityDate:'2025-10-01',script:src+`
 export default {async fetch(){return new Response(await verifyAccount('$aact_prod_'+'x'.repeat(40)))}}`,
 outboundService:req=>{
 calls++
 assert.equal(req.url,'https://api.asaas.com/v3/myAccount/status/')
 assert.equal(req.method,'GET')
 assert.equal(req.headers.get('access_token'),'$aact_prod_'+'x'.repeat(40))
 return Response.json({general:'APPROVED'},{status:code,headers:{Location:'https://example.org'}})
 }})
 try{
 for(const [status,result] of [[200,'verified'],[302,'unavailable'],[401,'denied']]){
 code=status
 assert.equal(await (await m.dispatchFetch('http://localhost')).text(),result)
 }
 assert.equal(calls,3)
 }finally{await m.dispose()}
})
