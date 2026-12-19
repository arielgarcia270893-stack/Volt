const utf = new TextEncoder();
async function key(secret:string){
  if(!/^[a-f0-9]{64}$/.test(secret)) throw Error("vault unavailable");
  return crypto.subtle.importKey("raw",Uint8Array.from(secret.match(/../g)!,x=>parseInt(x,16)),"AES-GCM",false,["encrypt","decrypt"]);
}
export async function seal(token:string,owner:string,secret:string){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf.encode(owner)},await key(secret),utf.encode(token));
  return btoa(String.fromCharCode(...iv,...new Uint8Array(bytes)));
}
export async function unseal(value:string,owner:string,secret:string){
  const bytes=Uint8Array.from(atob(value),x=>x.charCodeAt(0));
  return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12),additionalData:utf.encode(owner)},await key(secret),bytes.slice(12)));
}
// Same rule as lib/finance.ts: the key prefix must match the configured mode.
export async function verifyAccount(token:string,mode:"production"|"sandbox"="production"){
  if(!(mode==="sandbox"?/^\$aact_hmlg_[!-~]{20,500}$/:/^\$aact_prod_[!-~]{20,500}$/).test(token))return "format";
  const res=await fetch((mode==="sandbox"?"https://api-sandbox.asaas.com":"https://api.asaas.com")+"/v3/myAccount/status/",{
    method:"GET",redirect:"manual",signal:AbortSignal.timeout(10000),
    headers:{access_token:token,"User-Agent":"VoltExecutivo/1.0",Accept:"application/json","Cache-Control":"no-store"}
  });
  if(res.status===401||res.status===403)return "denied";
  if(!res.ok)return "unavailable";
  const result=await res.json() as {general?:string};
  return typeof result.general==="string"?"verified":"unavailable";
}
