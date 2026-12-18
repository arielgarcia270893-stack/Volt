import {available,mergeRider,riderView,removePilotProfile} from "../../../lib/riders";
import {notifyDriver} from "../../../lib/alerts";
import { env } from "cloudflare:workers";
import { z } from "zod";
import { authorizeView } from "../../../lib/volt-access";

export const dynamic = "force-dynamic";
const opts = { headers: { "Cache-Control": "no-store, private", "X-Content-Type-Options": "nosniff" } };
const bounded = z.string().max(10000);
const pref = z.object({ drinks: z.array(bounded).max(100), snacks: z.array(bounded).max(100), ambience: bounded, notes: bounded });
const demoPayment = z.object({
  id: z.string().max(100), method: z.enum(["card","pix"]),
  status: z.enum(["pending","approved","refunded","cancelled"]),
  amountCents: z.number().int().nonnegative().max(100000000),
  simulation: z.literal(true), createdAt: z.string().max(100),
  approvedAt: z.string().max(100).optional(), refundedAt: z.string().max(100).optional(),
  cancelledAt: z.string().max(100).optional(), refundAmountCents: z.number().int().nonnegative().max(100000000).optional()
});
const state = z.object({
  bookings: z.array(z.object({ id: z.string().max(20), status: z.enum(["pending","accepted","declined","quoted","confirmed","way","arrived","intrip","completed","cancelled"]), origin: bounded, destination: bounded, name: bounded, prefs: pref, payments: z.array(demoPayment).max(30).optional() }).passthrough()).max(500),
  blocks: z.array(z.object({ id: z.string().max(80), date: bounded, time: bounded, endDate: bounded, endTime: bounded }).passthrough()).max(500),
  profile: z.object({ name: bounded, email: bounded, phone: bounded, demoCard: z.boolean() }),
  preferences: pref,
  settings: z.object({ drinks: z.array(bounded).max(100), snacks: z.array(bounded).max(100) }).passthrough(),
  nextId: z.number().int().min(1).max(1000000)
});

function reply(payload: unknown, status=200){ return Response.json(payload, { ...opts, status }); }
export async function GET(request: Request) {
  const auth=await authorizeView(request,env,request.headers.get("x-volt-view")==="rider");
  if (!auth.ok) return reply({ error:"Acesso indisponível ou não autorizado." }, auth.status);
  const userId=auth.userId;
  if (!env.DB) return reply({ error:"Armazenamento indisponível." }, 503);
  try {
    const r=await env.DB.prepare("SELECT revision,payload,updated_at FROM demo_state WHERE user_id = ?").bind(userId).first<{ revision:number; payload:string; updated_at:string }>();
    return reply(r?{ revision:r.revision, state:request.headers.get("x-volt-view")==="rider"?riderView(JSON.parse(r.payload),auth.actor,userId):JSON.parse(r.payload), updatedAt:r.updated_at }:{ revision:0, state:null });
  } catch { return reply({ error:"Não foi possível carregar o teste." }, 503); }
}
export async function PUT(request: Request) {
  const auth=await authorizeView(request,env,request.headers.get("x-volt-view")==="rider");
  if (!auth.ok) return reply({ error:"Acesso indisponível ou não autorizado." }, auth.status);
  const userId=auth.userId;
  if (!env.DB) return reply({ error:"Armazenamento indisponível." }, 503);
  const origin=request.headers.get("origin");
  if (request.headers.get("sec-fetch-site")==="cross-site" || (origin && origin!==new URL(request.url).origin && origin!==env.VOLT_ORIGIN)) return reply({ error:"Origem não autorizada." }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({error:"Formato inválido."},415);
  try {
    const body=await request.text();
    if (new TextEncoder().encode(body).length>600000) return reply({ error:"Dados de teste excedem o limite." },413);
    const parsed=z.object({ revision:z.number().int().nonnegative(), state }).safeParse(JSON.parse(body));
    if (!parsed.success) return reply({ error:"Dados de teste inválidos." },400);
    const {revision,state:incoming}=parsed.data, now=new Date().toISOString();
    const existing=await env.DB.prepare("SELECT payload FROM demo_state WHERE user_id=?").bind(userId).first<{payload:string}>();
    const current=existing?JSON.parse(existing.payload):{...incoming,bookings:[],blocks:[],nextId:1,settings:{drinks:["Água sem gás","Água com gás","Refrigerante","Suco"],snacks:["Chocolate","Biscoitos","Castanhas","Barra de cereal"],buffer:30}};
    const before=current.bookings;
    const passenger=request.headers.get("x-volt-view")==="rider";
    if(passenger&&request.headers.get("x-volt-operation")==="delete-profile"){
      if(!existing)return reply({revision:0});
      const next=removePilotProfile(current,auth.actor,userId);
      if(!next)return reply({error:"Conclua ou cancele as viagens abertas. Para registros financeiros, fale com o atendimento."},409);
      const result=await env.DB.prepare("UPDATE demo_state SET payload=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=?").bind(JSON.stringify(next),now,userId,revision).run();
      return result.meta.changes?reply({revision:revision+1}):reply({error:"Atualize as viagens antes de excluir."},409);
    }
    const payload:typeof incoming & {riders?:unknown}=passenger?mergeRider(current,incoming,auth.actor,userId) as any:{...incoming,riders:current.riders};
    if(payload&&new TextEncoder().encode(JSON.stringify(payload)).length>580000)return reply({error:"Limite do piloto atingido. Fale com a Volt."},413);
    if(!payload)return reply({error:"Horário indisponível ou reserva alterada. Atualize e confira os dados."},409);
    for(const b of payload.bookings){
      const old=before.find((v:any)=>v.id===b.id);
      if(old&&old.rider!==b.rider)return reply({error:"Passageiro inválido."},409);
      if(!passenger&&old&&old.status!==b.status){
       const allowed:Record<string,string[]>={pending:["accepted","declined","cancelled"],accepted:["quoted","cancelled"],quoted:["cancelled"],confirmed:["way","cancelled"],way:["arrived","cancelled"],arrived:["intrip","cancelled"],intrip:["completed"]};
       if(!allowed[old.status]?.includes(b.status))return reply({error:"Etapa inválida."},409);
      }
      if(!passenger&&["accepted","quoted"].includes(b.status)&&(old?.status!==b.status||old?.duration!==b.duration)&&!available(payload,b))return reply({error:"Horário indisponível."},409);
    }
    const ids=new Set(payload.bookings.map(b=>b.id));
    if(ids.size!==payload.bookings.length)return reply({error:"Reservas duplicadas."},409);
    const phases=["confirmed","way","arrived","intrip","completed"];
    for(const old of before.filter((b:any)=>b.liveId)){
      const fresh=payload.bookings.find(b=>b.id===old.id);
      if(!fresh||["liveId","name","date","time","price","createdAt"].some(k=>fresh[k]!==old[k])||
        (fresh.status!==old.status&&(!phases.includes(old.status)||phases.indexOf(fresh.status)!==phases.indexOf(old.status)+1)))
        return reply({error:"Atualize os pagamentos no Financeiro."},409);
    }
    if(payload.bookings.some(b=>b.liveId&&!before.some((old:any)=>old.id===b.id&&old.liveId===b.liveId)))return reply({error:"Atualize a reserva."},409);
    let result;
    if (revision===0) {
      result=await env.DB.prepare("INSERT OR IGNORE INTO demo_state (user_id,revision,payload,updated_at) VALUES (?,?,?,?)").bind(userId,1,JSON.stringify(payload),now).run();
    } else {
      result=await env.DB.prepare("UPDATE demo_state SET revision = ?, payload = ?, updated_at = ? WHERE user_id = ? AND revision = ?").bind(revision+1,JSON.stringify(payload),now,userId,revision).run();
    }
    if (!result.meta.changes) return reply({ error:"Os dados foram atualizados em outro dispositivo." },409);
    if(env.VOLT_VAULT_V1 && payload.bookings.some(b=>b.status==="pending"&&!before.some((old:any)=>old.id===b.id))){
      await notifyDriver(env.DB,userId,env.VOLT_VAULT_V1).catch(()=>{});
    }
    return reply({ revision:revision+1, updatedAt:now });
  } catch {return reply({error:"Não foi possível sincronizar."},503);}
}
