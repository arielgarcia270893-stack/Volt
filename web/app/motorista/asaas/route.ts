import {env} from "cloudflare:workers";
import {authorizeDriver} from "../../../lib/volt-access";
import {seal,unseal,verifyAccount} from "../../../lib/volt-vault";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","Referrer-Policy":"same-origin","X-Content-Type-Options":"nosniff","Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
function page(content:string,status=200){
  return new Response(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Asaas | Volt Executivo</title><link rel="stylesheet" href="/style.css?v=9"></head><body><main class="vault"><a class="text-btn" href="/motorista">Voltar ao painel</a><section class="panel"><p class="eyebrow">Volt Executivo · Motorista</p><h1>Conexão Asaas</h1>${content}</section></main></body></html>`,{headers,status});
}
async function handle(req:Request){
  const auth=await authorizeDriver(req,env);
  if(!auth.ok)return page("Entre com a conta do motorista para continuar.",auth.status);
  const db=env.DB,secret=env.VOLT_VAULT_V1,owner=auth.userId,sandbox=env.VOLT_ASAAS_ENV==="sandbox";
  if(!db||!secret)return page("Configuração indisponível.",503);
  try{
    const row=await db.prepare("SELECT sealed,verified FROM volt_vault WHERE owner=?").bind(owner).first<{sealed:string,verified:string}>();
    let message="";
    if(req.method==="POST"){
      const origin=req.headers.get("origin");
      if((origin && origin!=="null" && origin!==env.VOLT_ORIGIN) || req.headers.get("sec-fetch-site")==="cross-site")return page("Abra a página da Volt diretamente no Safari.",403);
      if(!req.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))return page("Formato de envio incompatível. Abra no Safari.",415);
      const raw=await req.text();
      if(raw.length>2400)return page("Confira o tamanho da chave.",400);
      const data=new URLSearchParams(raw),action=data.get("action");
      const expires=Number(await unseal(data.get("csrf")||"","form:"+owner,secret).catch(()=>"0"));
      if(!(expires>Date.now()))return page('<a href="/motorista/asaas">Formulário expirado. Toque para abrir novamente.</a>',403);
      if(action==="remove"){
        await db.prepare("DELETE FROM volt_vault WHERE owner=?").bind(owner).run();
        return page("<p>Chave removida da Volt. Para revogá-la, acesse o Asaas.</p>");
      }
      const token=action==="verify"&&row?await unseal(row.sealed,owner,secret):action==="connect"?data.get("key")?.trim()||"":"";
      const result=await verifyAccount(token,sandbox?"sandbox":"production");
      if(result==="verified"){
        const encrypted=await seal(token,owner,secret);
        await db.prepare("INSERT INTO volt_vault(owner,sealed,verified) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET sealed=excluded.sealed,verified=excluded.verified").bind(owner,encrypted,new Date().toISOString()).run();
        return new Response(null,{status:303,headers:{Location:"/motorista/asaas","Cache-Control":"no-store"}});
      }
      message=result==="format"?(sandbox?"Ambiente de testes: cole a chave completa do sandbox do Asaas.":"Cole a chave de produção completa do Asaas."):result==="denied"?"O Asaas recusou a consulta. Confira se a chave está ativa e permite consultar o cadastro.":"O Asaas não confirmou a conexão. Tente novamente mais tarde.";
    }
    const csrf=await seal(String(Date.now()+3600000),"form:"+owner,secret);
    const date=row?new Date(row.verified).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"";
    return page(`${sandbox?'<p class="callout">AMBIENTE DE TESTES (sandbox do Asaas). Nenhum dinheiro real é movimentado.</p>':''}${message?'<p role="alert">'+message+' Nenhuma alteração foi salva.</p>':''}
    ${row?'<h2>Chave salva</h2><p>Última conexão confirmada em '+date+' (Brasília).</p><form method="post"><button class="btn secondary wide" name="action" value="verify">Verificar novamente</button></form><hr class="divider">':'<p>Nenhuma chave vinculada.</p>'}
    <p class="callout">Esta tela só verifica a conexão. <a href="/motorista/financeiro">Abrir o Financeiro para emitir cobranças e solicitar estornos.</a></p>
    <form method="post" autocomplete="off" class="form-stack">
    <label class="field"><span>${row?'Substituir chave':(sandbox?'Chave de API do sandbox (testes)':'Chave de API de produção')}</span><input type="password" name="key" required maxlength="512" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Cole a chave do Asaas"></label>
    <span>Use uma chave sem permissão de saque. Após a validação, ela ficará criptografada no servidor da Volt.</span>
    <button class="btn gold wide" name="action" value="connect">${row?'Validar e substituir':'Validar e conectar'}</button></form>
    ${row?'<details><summary>Desconectar</summary><form method="post"><p>Remove a chave da Volt sem revogá-la no Asaas.</p><button class="btn danger" name="action" value="remove">Remover da Volt</button></form></details>':''}`.replaceAll(/(<form [^>]*>)/g,'$1<input type="hidden" name="csrf" value="'+csrf+'">'));
  }catch{return page('<p>Não foi possível confirmar a conexão. Nenhuma cobrança foi feita.</p><a href="/motorista/asaas">Consultar estado da conexão</a>',503)}
}
export async function GET(req:Request){return handle(req)}
export async function POST(req:Request){return handle(req)}
