import {seal,unseal} from './volt-vault';
const enc=new TextEncoder(), u=(s:string)=>enc.encode(s);
const b64=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=(s:string)=>Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const join=(...xs:Uint8Array[])=>new Uint8Array(xs.flatMap(x=>Array.from(x)));
type Sub={endpoint:string,keys:{p256dh:string,auth:string}};
export function valid(s:Sub){
 try{return /^https:\/\/(?:[a-z0-9-]+\.)*push\.apple\.com\/[A-Za-z0-9_./=-]+$/.test(s.endpoint)&&s.endpoint.length<2048&&decode(s.keys.auth).length===16&&decode(s.keys.p256dh).length===65}catch{return false}
}
export async function signing(db:D1Database,owner:string,secret:string){
 const id="sign:"+owner;
 const read=()=>db.prepare("SELECT sealed FROM volt_push WHERE id=?").bind(id).first<{sealed:string}>();
 let r=await read();
 if(!r){
 const pair=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const value=JSON.stringify({pub:b64(new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey))),priv:await crypto.subtle.exportKey("jwk",pair.privateKey)});
 await db.prepare("INSERT OR IGNORE INTO volt_push VALUES(?,?,?)").bind(id,owner,await seal(value,id,secret)).run();
 r=await read();
 }
 return JSON.parse(await unseal(r!.sealed,id,secret));
}
async function hkdf(ikm:Uint8Array,salt:Uint8Array,info:Uint8Array,length:number){
 const key=await crypto.subtle.importKey("raw",new Uint8Array(ikm),"HKDF",false,["deriveBits"]);
 return new Uint8Array(await crypto.subtle.deriveBits({name:"HKDF",hash:"SHA-256",salt:new Uint8Array(salt),info:new Uint8Array(info)},key,length*8));
}
export async function send(s:Sub,signer:{priv:JsonWebKey,pub:string},test=false){
 if(!valid(s))throw Error();
 const alg={name:"ECDH",namedCurve:"P-256"};
 const pair=await crypto.subtle.generateKey(alg,true,["deriveBits"]) as CryptoKeyPair;
 const ua=decode(s.keys.p256dh),as=new Uint8Array(await crypto.subtle.exportKey("raw",pair.publicKey));
 const peer=await crypto.subtle.importKey("raw",ua,alg,false,[]);
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:"ECDH",public:peer},pair.privateKey,256));
 const ikm=await hkdf(shared,decode(s.keys.auth),join(u("WebPush: info\0"),ua,as),32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const key=await crypto.subtle.importKey("raw",await hkdf(ikm,salt,u("Content-Encoding: aes128gcm\0"),16),"AES-GCM",false,["encrypt"]);
 const iv=await hkdf(ikm,salt,u("Content-Encoding: nonce\0"),12);
 const data=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,u((test?"check":"ride")+"\x02"));
 const body=join(salt,new Uint8Array([0,0,16,0,65]),as,new Uint8Array(data));
 const jwt=b64(u('{"typ":"JWT","alg":"ES256"}'))+"."+b64(u(JSON.stringify({aud:new URL(s.endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:"https://voltexecutivo.com.br/"})));
 const pk=await crypto.subtle.importKey("jwk",signer.priv,{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},pk,u(jwt));
 return (await fetch(s.endpoint,{method:"POST",redirect:"manual",signal:AbortSignal.timeout(5000),headers:{Authorization:"vapid t="+jwt+"."+b64(new Uint8Array(sig))+", k="+signer.pub,TTL:"3600",Urgency:"high","Content-Encoding":"aes128gcm","Content-Type":"application/octet-stream"},body})).status;
}
export async function notifyDriver(db:D1Database,owner:string,secret:string){
 const rows=await db.prepare("SELECT id,sealed FROM volt_push WHERE owner=? AND id LIKE 'device:%'").bind(owner).all<{id:string,sealed:string}>();
 if(!rows.results.length)return;
 const signer=await signing(db,owner,secret);
 await Promise.allSettled(rows.results.map(async r=>{
 const status=await send(JSON.parse(await unseal(r.sealed,r.id,secret)),signer);
 if([404,410].includes(status))await db.prepare("DELETE FROM volt_push WHERE id=?").bind(r.id).run();
 }));
}
