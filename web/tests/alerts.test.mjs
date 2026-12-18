import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Miniflare} from 'miniflare'
import {stripTypeScriptTypes} from 'node:module'
import {readFileSync} from 'node:fs'
test('aviso Apple assinado e criptografado pelo Worker',async()=>{
 const src=readFileSync('lib/alerts.ts','utf8').replace(/^import .*/,'')
 const script=stripTypeScriptTypes(src)+`
 export default {async fetch(){
 const p=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits'])
 const q=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify'])
 const raw=async k=>b64(new Uint8Array(await crypto.subtle.exportKey('raw',k.publicKey)))
 const sub={endpoint:'https://web.push.apple.com/test',keys:{p256dh:await raw(p),auth:b64(crypto.getRandomValues(new Uint8Array(16)))}}
 if(valid({...sub,endpoint:'https://example.org/path'}))throw Error()
 const signer={pub:await raw(q),priv:await crypto.subtle.exportKey('jwk',q.privateKey)}
 return new Response(String(await send(sub,signer)))
 }}`
 const m=new Miniflare({modules:true,compatibilityDate:'2025-10-01',script,outboundService:async r=>{
 assert.match(r.headers.get('Authorization'),/^vapid t=/)
 assert.equal(r.headers.get('Content-Encoding'),'aes128gcm')
 assert.equal((await r.arrayBuffer()).byteLength,107)
 return new Response(null,{status:201})
 }})
 try{assert.equal(await (await m.dispatchFetch('http://localhost')).text(),'201')}finally{await m.dispose()}
})
