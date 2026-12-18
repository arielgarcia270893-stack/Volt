import { env } from "cloudflare:workers";
import { authorizeView } from "./volt-access";
import { chatGPTSignInPath } from "../app/chatgpt-auth";
const htmlHeaders = {"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store, private","X-Content-Type-Options":"nosniff","Referrer-Policy":"same-origin"};
const markup = (driver:boolean,manager=true) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#f5f5ef">
<meta name="description" content="Agendamento de transporte executivo elétrico Volt.">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="${driver?"/driver.webmanifest":"/manifest.webmanifest"}">
<link rel="apple-touch-icon" href="/icon-192.png">
<link rel="icon" href="/icon-192.png">
<title>Volt Executivo | ${driver?"Motorista":"Reservas"}</title>
<link rel="stylesheet" href="/style.css?v=15">
</head>
<body data-mode="${driver?"driver":"passenger"}"${driver?' class="admin-mode"':''}>
<header class="header">
  <div class="header-inner">
    <button class="brand" data-nav="reserve" aria-label="Volt Executivo, início"><span class="brand-mark">V</span><span class="wordmark">VOLT<small>EXECUTIVO</small></span></button>
    ${driver?"":'<nav class="desktop-nav" aria-label="Navegação principal"><button data-nav="reserve">Reservar</button><button data-nav="trips">Minhas viagens</button><button data-nav="prefs">Preferências</button><button data-nav="profile">Perfil</button></nav>'}
    ${manager?`<a class="view-toggle" id="view-toggle" href="${driver?"/":"/motorista"}">${driver?"Área do passageiro":"Área do motorista"}</a>`:""}
  </div>
</header>
${driver?'<section id="alerts" class="panel"><strong>Avisos de novas reservas</strong><p id="alert-info">Para receber avisos, abra a Volt pela Tela de Início do iPhone.</p><div id="alert-actions"></div></section><script src="/alerts.js?v=15" defer></script>':""}
<main id="app" tabindex="-1"></main>
${driver?"":'<nav class="bottom-nav" aria-label="Navegação inferior"><button data-nav="reserve"><span aria-hidden="true">＋</span>Reservar</button><button data-nav="trips"><span aria-hidden="true">▤</span>Viagens</button><button data-nav="prefs"><span aria-hidden="true">◇</span>Preferências</button><button data-nav="profile"><span aria-hidden="true">◎</span>Perfil</button></nav>'}
<div id="toast" class="toast" role="status" aria-live="polite"></div>
<script src="/app.js?v=15" defer></script>
</body>
</html>`;

export async function renderVoltPage(request:Request,driver:boolean){
  const auth=await authorizeView(request,env,!driver);
  if(!auth.ok){
    const title=auth.status===503?"Acesso temporariamente indisponível":"Área privada";
    const message=auth.status===503?"A conexão segura do painel ainda não está disponível. Tente novamente mais tarde.":"Entre com a conta autorizada da Volt Executivo. Esta versão está restrita aos participantes autorizados.";
    const action=auth.status===401||auth.status===403?`<a class="btn gold" target="_top" href="${chatGPTSignInPath(driver?"/motorista":"/")}">Entrar na conta autorizada</a>`:'<a class="btn secondary" href="/">Tentar novamente</a>';
    return new Response(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Volt Executivo</title><link rel="stylesheet" href="/style.css?v=15"><main><section class="panel empty"><h1>${title}</h1><p>${message}</p>${action}</section></main></html>`,{status:auth.status,headers:htmlHeaders});
  }
  return new Response(markup(driver,auth.driver),{headers:htmlHeaders});
}
