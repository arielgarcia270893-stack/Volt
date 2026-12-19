export class Notice extends Error {}
export class Refused extends Notice {}
// Persistent mismatch between Volt and Asaas: retrying will not fix it.
export class Divergent extends Notice {}
export type Charge={mode?:string,id:string,booking:string,passenger:string,ride:string,cents:number,method:string,state:string,remote:string|null,url:string|null,updated:number,created:number};
export type Mode="production"|"sandbox";
// Test mode only with an explicit server setting; anything else is production.
export const asaasMode=(env:{VOLT_ASAAS_ENV?:string}):Mode=>env.VOLT_ASAAS_ENV==="sandbox"?"sandbox":"production";
// The key itself says where it belongs, so a test key never reaches production
// and a production key is never accepted while testing.
export const keyMode=(token:string):Mode|null=>/^\$aact_prod_[!-~]{20,500}$/.test(token)?"production":/^\$aact_hmlg_[!-~]{20,500}$/.test(token)?"sandbox":null;
export const asaasBase=(mode:Mode)=>mode==="sandbox"?"https://api-sandbox.asaas.com/v3/":"https://api.asaas.com/v3/";
export function gateway(token:string,mode:Mode="production"){
 if(keyMode(token)!==mode)throw new Refused("A chave salva não corresponde ao ambiente configurado. Conecte novamente o Asaas.");
 return async(path:string,method="GET",body?:unknown)=>{
  const r=await fetch(asaasBase(mode)+path,{method,redirect:"manual",signal:AbortSignal.timeout(12000),headers:{access_token:token,"User-Agent":"VoltExecutivo/1.0","Content-Type":"application/json",Accept:"application/json","Cache-Control":"no-store"},body:body===undefined?undefined:JSON.stringify(body)});
  if(!r.ok){
   if(r.status===401||r.status===403)throw new Refused("Acesso recusado pelo Asaas. Confira as permissões da chave e da conta.");
   if(r.status===400)throw new Refused("O Asaas recusou a operação. Confira CPF, modalidade, valor e saldo disponível para estorno.");
   throw new Notice("Resposta inconclusiva do Asaas ("+r.status+"). Atualize a cobrança antes de tentar outra operação.");
  }
  return r.json() as Promise<any>;
 };
}
export function validCPF(value:string){
 if(!/^\d{11}$/.test(value)||/^(\d)\1+$/.test(value))return false;
 for(const n of [9,10]){
  const sum=[...value.slice(0,n)].reduce((a,x,i)=>a+Number(x)*(n+1-i),0);
  if((sum*10%11)%10!==Number(value[n]))return false;
 }
 return true;
}
export const paid=(s:string)=>["CONFIRMED","RECEIVED"].includes(s);
export function reconcile(c:Charge,p:any){
 if(!/^pay_[a-zA-Z0-9_-]+$/.test(p?.id)||p.externalReference!==c.id||(c.remote&&p.id!==c.remote)||Math.round(p.value*100)!==c.cents||p.billingType!==c.method||typeof p.status!=="string")throw new Divergent("Dados divergentes. Confira a cobrança diretamente no Asaas.");
 let state=p.deleted?"DELETED":p.status;
 if(c.state==="REFUND_SENT"&&paid(state))state="REFUND_SENT";
 if(c.state==="DELETE_SENT"&&["PENDING","OVERDUE"].includes(state))state="DELETE_SENT";
 const url=typeof p.invoiceUrl==="string"&&/^https:\/\/(www\.|sandbox\.)?asaas\.com\/i\/[a-zA-Z0-9_-]+$/.test(p.invoiceUrl)?p.invoiceUrl:null;
 return {remote:p.id,state,url:state==="PENDING"?url:null};
}
// Store the reconciled Asaas state and move the booking forward in the same
// batch. Optimistic: returns false when the charge changed in the meantime.
export async function settle(db:D1Database,owner:string,c:Charge,p:any,bookings:any[]){
 const out=reconcile(c,p);
 const index=bookings.findIndex((b:any)=>b.liveId===c.id||b.id===c.booking);
 const path="$.bookings["+index+"]";
 const updates=[db.prepare("UPDATE volt_charges SET state=?,remote=?,url=?,updated=? WHERE id=? AND owner=? AND updated=? AND state=?").bind(out.state,out.remote,out.url,Date.now(),c.id,owner,c.updated,c.state)];
 if(index>=0&&(paid(out.state)||["REFUNDED","DELETED"].includes(out.state))){
  const condition=paid(out.state)?" AND json_extract(payload,?)='quoted'":"";
  const args=[paid(out.state)?"confirmed":"cancelled",owner,path+".liveId",c.id,c.id,out.state];
  if(condition)args.push(path+".status");
  updates.push(db.prepare("UPDATE demo_state SET payload=json_set(payload,'"+path+".status',?), revision=revision+1 WHERE user_id=? AND json_extract(payload,?)=? AND EXISTS(SELECT 1 FROM volt_charges WHERE id=? AND state=?)"+condition).bind(...args));
 }
 const saved=await db.batch(updates);
 return !!saved[0].meta.changes;
}
