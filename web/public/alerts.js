(async()=>{
 const info=document.querySelector('#alert-info'),actions=document.querySelector('#alert-actions');
 if(!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
 info.textContent='No Safari, toque em Compartilhar → Adicionar à Tela de Início. Abra o ícone Volt Motorista para ativar os avisos.';return;
 }
 if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window)){info.textContent='Avisos indisponíveis. Confira se o iPhone está atualizado.';return}
 const api=async(action,sub)=>{
 const r=await fetch('/api/alerts',{method:'POST',headers:{'Content-Type':'application/json','X-Volt':'alerts'},body:JSON.stringify({action,sub})});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'Entre novamente com a conta do motorista.');
 return result;
 };
 function button(text,fn){
 const b=document.createElement('button');b.className='btn secondary';b.textContent=text;
 b.onclick=async()=>{actions.inert=true;try{await fn()}catch(e){info.textContent=Notification.permission==='denied'?'Em Ajustes → Notificações → Volt Motorista, permita os avisos.':e.message||'Não foi possível ativar os avisos.'}finally{actions.inert=false}};
 actions.append(b);
 }
 try{
 await navigator.serviceWorker.register('/sw.js');
 const reg=await navigator.serviceWorker.ready;
 const {key}=await api('key');
 const applicationServerKey=Uint8Array.from(atob(key.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 let sub=await reg.pushManager.getSubscription();
 function draw(active){
 actions.replaceChildren();
 info.textContent=active?'Avisos ativados neste iPhone.':'Receba um aviso mesmo com a Volt fechada.';
 button(active?'Enviar aviso de teste':'Ativar avisos',async()=>{
 if(Notification.permission!=='granted'&&await Notification.requestPermission()!=='granted')throw Error('Permita os avisos no iPhone.');
 info.textContent='Confirmando com a Apple…';
 sub=sub||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
 await api('enable',sub);draw(true);info.textContent='Avisos ativados. Confira se a notificação chegou.';
 });
 if(active)button('Desativar',async()=>{await api('remove',sub);await sub.unsubscribe();sub=null;draw(false)});
 }
 draw(sub&&(await api('status',sub)).active);
 }catch{info.textContent='Não foi possível carregar os avisos. Reabra a Volt pela Tela de Início.'}
})();
