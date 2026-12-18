import {env} from 'cloudflare:workers';
import {authorizeDriver} from '../../../lib/volt-access';
import {valid,send,signing} from '../../../lib/alerts';
import {seal} from '../../../lib/volt-vault';
export const dynamic="force-dynamic";
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 const auth=await authorizeDriver(req,env);
 if(!auth.ok||req.headers.get("x-volt")!=="alerts"||req.headers.get("sec-fetch-site")==="cross-site")return reply({},403);
 try{
 const db=env.DB!,secret=env.VOLT_VAULT_V1!,owner=auth.userId;
 const {action,sub}=await req.json() as any;
 const signer=await signing(db,owner,secret);
 if(action==="key")return reply({key:signer.pub});
 if(!valid(sub))return reply({error:"Use o ícone da Volt na Tela de Início do iPhone."},400);
 const id="device:"+owner+":"+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(sub.endpoint)))).join("-");
 if(action==="remove")await db.prepare("DELETE FROM volt_push WHERE id=? AND owner=?").bind(id,owner).run();
 else if(action==="enable"){
 const status=await send(sub,signer,true);
 if(status<200||status>=300)return reply({error:"A Apple recusou o aviso ("+status+")."},502);
 await db.prepare("INSERT OR REPLACE INTO volt_push VALUES(?,?,?)").bind(id,owner,await seal(JSON.stringify(sub),id,secret)).run();
 }else if(action==="status")return reply({active:!!await db.prepare("SELECT id FROM volt_push WHERE id=? AND owner=?").bind(id,owner).first()});
 else return reply({},400);
 return reply({ok:true});
 }catch{return reply({error:"Não foi possível confirmar o aviso. Tente novamente."},503)}
}
