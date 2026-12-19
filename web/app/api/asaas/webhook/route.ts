import {env} from "cloudflare:workers";
import {unseal} from "../../../../lib/volt-vault";
import {gateway,asaasMode,reconcile,settle,Divergent,Refused,type Charge} from "../../../../lib/finance";
export const dynamic="force-dynamic";

// Asaas webhook (server to server). The event body is only a hint: the charge is
// always read again from the Asaas API with the driver's stored key and goes
// through the same reconciliation as the Financeiro panel. Delivery is
// "at least once", so processing the same event twice must be harmless.
// Status codes: 200 = done or nothing to do (Asaas moves on); 401 = wrong token;
// 503 = temporary failure, Asaas retries later.
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const ignored=(reason:string)=>reply({ok:true,ignored:reason});
const utf=new TextEncoder();
async function sameSecret(given:string,expected:string){
 const [a,b]=await Promise.all([given,expected].map(async v=>new Uint8Array(await crypto.subtle.digest("SHA-256",utf.encode(v)))));
 let diff=0;
 for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 return diff===0;
}
export async function POST(req:Request){
 const expected=env.VOLT_ASAAS_WEBHOOK_TOKEN?.trim();
 if(!expected||expected.length<32||!env.DB||!env.VOLT_VAULT_V1)return reply({error:"unavailable"},503);
 if(!await sameSecret(req.headers.get("asaas-access-token")||"",expected))return reply({error:"unauthorized"},401);
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply({error:"format"},415);
 const raw=await req.text();
 if(raw.length>100000)return reply({error:"size"},413);
 let event:any;
 try{event=JSON.parse(raw)}catch{return reply({error:"format"},400)}
 const ref=event?.payment?.externalReference,remote=event?.payment?.id;
 if(typeof event?.event!=="string"||!event.event.startsWith("PAYMENT_"))return ignored("event");
 if(typeof ref!=="string"||!/^volt-[0-9a-f-]{36}$/.test(ref)||typeof remote!=="string"||!/^pay_[a-zA-Z0-9_-]+$/.test(remote))return ignored("reference");
 const db=env.DB;
 try{
  for(let attempt=0;attempt<2;attempt++){
   const c=await db.prepare("SELECT * FROM volt_charges WHERE id=?").bind(ref).first<Charge&{owner:string}>();
   if(!c)return ignored("unknown");
   if(c.remote&&c.remote!==remote)return ignored("mismatch");
   // Test and production histories stay apart.
   if((c.mode||"production")!==asaasMode(env))return ignored("mode");
   // The panel is still issuing this charge: let it finish first.
   if(!c.remote&&c.state==="CREATING"&&Date.now()-c.created<20000)return reply({retry:true},503);
   const vault=await db.prepare("SELECT sealed FROM volt_vault WHERE owner=?").bind(c.owner).first<{sealed:string}>();
   if(!vault)return ignored("disconnected");
   const api=gateway(await unseal(vault.sealed,c.owner,env.VOLT_VAULT_V1),asaasMode(env));
   const p=await api("payments/"+(c.remote||remote));
   const out=reconcile(c,p);
   if(out.state===c.state&&out.remote===c.remote&&out.url===c.url)return reply({ok:true,unchanged:true});
   const state=await db.prepare("SELECT payload FROM demo_state WHERE user_id=?").bind(c.owner).first<{payload:string}>();
   const bookings=JSON.parse(state?.payload||'{"bookings":[]}').bookings||[];
   if(await settle(db,c.owner,c,p,bookings))return reply({ok:true});
  }
  return reply({retry:true},503);
 }catch(e){
  // Refused key or divergent data will not change on retry: the driver
  // checks it in the Financeiro panel. Anything else is temporary.
  if(e instanceof Refused||e instanceof Divergent)return ignored("review");
  return reply({retry:true},503);
 }
}
