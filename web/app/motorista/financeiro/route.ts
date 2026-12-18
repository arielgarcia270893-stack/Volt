import {env} from "cloudflare:workers";
import {authorizeDriver} from "../../../lib/volt-access";
import {unseal} from "../../../lib/volt-vault";
import {gateway,validCPF,paid,reconcile,Notice,Refused,type Charge} from "../../../lib/finance";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; style-src 'self'; script-src 'self'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"};
const json=(obj:unknown,status=200)=>Response.json(obj,{headers,status});
async function handle(req:Request){
 const auth=await authorizeDriver(req,env);
 if(!auth.ok)return json({error:"Entre com a conta do motorista."},auth.status);
 const db=env.DB,owner=auth.userId;
 if(!db||!env.VOLT_VAULT_V1)return json({error:"Conexão indisponível."},503);
 if(req.method==="GET")return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Financeiro · Volt Executivo</title><link rel="stylesheet" href="/style.css?v=12"><body><main class="finance"><a class="text-btn" href="/motorista">‹ Painel do motorista</a><p class="eyebrow">Volt Executivo · Asaas</p><h1>Financeiro</h1><p id="msg" role="status">Carregando reservas…</p><div id="ledger"></div><a href="/motorista/asaas" class="text-btn">Gerenciar conexão</a></main><script src="/finance.js?v=14"></script></body></html>`,{headers:{...headers,"Content-Type":"text/html; charset=utf-8"}});
 if(req.headers.get("x-volt")!=="finance"||req.headers.get("sec-fetch-site")==="cross-site"||!req.headers.get("content-type")?.startsWith("application/json"))return json({error:"Abra o painel novamente."},403);
 try{
 const body=await req.json() as any;
 const {action,id}=body;
 if(action==="issue"&&env.VOLT_LIVE_PAYMENTS!=="enabled")return json({error:"Novas cobranças bloqueadas durante os testes."},403);
 const state=await db.prepare("SELECT revision,payload FROM demo_state WHERE user_id=?").bind(owner).first<{revision:number,payload:string}>();
 const bookings=JSON.parse(state?.payload||'{"bookings":[]}').bookings;
 const available=bookings.filter((b:any)=>b.status==="quoted"&&!b.paid&&!b.liveId&&b.price>0&&Date.parse(b.date+"T"+b.time+"-03:00")>Date.now());
 if(action==="list"){
 const rows=await db.prepare("SELECT * FROM volt_charges WHERE owner=? ORDER BY created DESC").bind(owner).all<Charge>();
 return json({rows:rows.results.map(({id,booking,passenger,ride,cents,method,state,url,updated})=>({id,booking,passenger,ride,cents,method,state,url,updated})),quotes:(env.VOLT_LIVE_PAYMENTS==="enabled"?available:[]).map((b:any)=>({id:b.id,name:b.name,date:b.date,time:b.time,cents:Math.round(b.price*100)})),revision:state?.revision});
 }
 const vault=await db.prepare("SELECT sealed FROM volt_vault WHERE owner=?").bind(owner).first<{sealed:string}>();
 if(!vault)throw new Notice("Conecte o Asaas primeiro.");
 const api=gateway(await unseal(vault.sealed,owner,env.VOLT_VAULT_V1));
 const now=Date.now();
 let c:Charge,p:any;
 if(action==="issue"){
 const b=available.find((x:any)=>x.id===id);
 const method=body.method,cpf=String(body.cpf||"").replace(/\D/g,"");
 if(!b||!state||state.revision!==body.revision||!/^\d+$/.test(id)||!b.name.trim()||!["PIX","CREDIT_CARD"].includes(method)||!validCPF(cpf)||body.cents!==Math.round(b.price*100)||!Number.isSafeInteger(body.cents)||body.cents<1)throw new Notice("Confira CPF e orçamento. Atualize a lista se a reserva mudou.");
 const ref="volt-"+crypto.randomUUID(),path="$.bookings["+bookings.indexOf(b)+"]";
 c={id:ref,booking:id,passenger:b.name,ride:b.date+" "+b.time,cents:body.cents,method,state:"CREATING",remote:null,url:null,updated:now,created:now};
 const lock=await db.batch([
 db.prepare("INSERT INTO volt_charges(id,owner,booking,passenger,ride,cents,method,state,updated,created) SELECT ?,?,?,?,?,?,?,?,?,? FROM demo_state WHERE user_id=? AND revision=?").bind(ref,owner,id,b.name,c.ride,c.cents,method,c.state,now,now,owner,state.revision),
 db.prepare("UPDATE demo_state SET payload=json_set(payload,?,?),revision=revision+1 WHERE user_id=? AND revision=?").bind(path+".liveId",ref,owner,state.revision)]);
 if(!lock[0].meta.changes)throw new Notice("Reserva alterada. Atualize o painel.");
 let attempted=false;
 try{
 const found=await api("customers?cpfCnpj="+cpf);
 const customer=found.data?.[0]||await api("customers","POST",{name:b.name,cpfCnpj:cpf,notificationDisabled:true});
 if(!/^cus_[\w-]+$/.test(customer.id))throw new Notice("Confira o cadastro do passageiro.");
 attempted=true;
 p=await api("payments","POST",{customer:customer.id,billingType:method,value:c.cents/100,dueDate:b.date,description:"Volt Executivo • Reserva #"+id,externalReference:ref});
 }catch(e){
 if(!attempted||e instanceof Refused){
 await db.batch([db.prepare("DELETE FROM volt_charges WHERE id=?").bind(ref),db.prepare("UPDATE demo_state SET payload=json_remove(payload,?),revision=revision+1 WHERE user_id=? AND json_extract(payload,?)=?").bind(path+".liveId",owner,path+".liveId",ref)]);
 }
 throw e;
 }
 }else{
 const row=await db.prepare("SELECT * FROM volt_charges WHERE id=? AND owner=?").bind(id,owner).first<Charge>();
 if(!row)throw new Notice("Cobrança não localizada.");
 c=row;
 if(!c.remote){
 if(action!=="sync"||now-c.created<20000)throw new Notice("Aguarde alguns segundos e atualize.");
 const matches=await api("payments?externalReference="+encodeURIComponent(id));
 if(matches.totalCount!==1)throw new Notice("Não foi possível identificar uma única cobrança. Confira o Asaas antes de emitir outra. Referência "+id);
 p=matches.data[0];
 }else{
 const endpoint="payments/"+c.remote;
 p=await api(endpoint);
 const current=reconcile(c,p);
 if(action!=="sync"){
 const refund=action==="refund"&&paid(current.state)&&paid(c.state);
 const cancel=action==="cancel"&&["PENDING","OVERDUE"].includes(current.state)&&["PENDING","OVERDUE"].includes(c.state);
 if((!refund&&!cancel)||body.cents!==c.cents)throw new Notice("Operação indisponível. Atualize o pagamento.");
 const next=refund?"REFUND_SENT":"DELETE_SENT";
 const lock=await db.prepare("UPDATE volt_charges SET state=?,url=NULL,updated=? WHERE id=? AND updated=? AND state=?").bind(next,now,id,c.updated,c.state).run();
 if(!lock.meta.changes)throw new Notice("Já existe uma operação em andamento.");
 c.state=next;c.updated=now;
 const result=await api(endpoint+(refund?"/refund":""),refund?"POST":"DELETE",refund?{}:undefined).catch(async err=>{
 if(err instanceof Refused)await db.prepare("UPDATE volt_charges SET state=?,updated=? WHERE id=? AND state=?").bind(current.state,Date.now(),id,next).run();
 throw err;
 });
 if(cancel&&result.deleted===true)p={...p,deleted:true};
 else p=await api(endpoint);
 }
 }
 }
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
 if(!saved[0].meta.changes)throw new Notice("Atualize para ver o resultado mais recente.");
 return json({ok:true});
 }catch(e){return json({error:e instanceof Notice?e.message:"Não foi possível confirmar a operação. Consulte o Asaas e atualize antes de repetir."},409)}
}
export const GET=handle;
export const POST=handle;
