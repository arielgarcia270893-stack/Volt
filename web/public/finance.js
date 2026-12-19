'use strict';
const el=document.querySelector('#ledger'),msg=document.querySelector('#msg');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const money=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=s=>s.slice(0,10).split('-').reverse().join('/')+s.slice(10);
const labels={CREATING:'Emissão a conferir',PENDING:'Aguardando',OVERDUE:'Vencida',CONFIRMED:'Pagamento confirmado',RECEIVED:'Recebido',REFUNDED:'Estornado',DELETED:'Cancelada',REFUND_SENT:'Estorno a conferir',REFUND_REQUESTED:'Estorno solicitado',REFUND_IN_PROGRESS:'Estorno em andamento',DELETE_SENT:'Cancelamento a conferir',AWAITING_RISK_ANALYSIS:'Em análise',PARTIALLY_REFUNDED:'Estorno parcial'};
let data,busy=false;
async function api(action,detail={}){
 const r=await fetch('/motorista/financeiro',{method:'POST',headers:{'Content-Type':'application/json','X-Volt':'finance'},body:JSON.stringify({action,...detail})});
 const result=await r.json();
 if(!r.ok)throw Error(result.error||'Atualize o painel.');
 return result;
}
const button=(a,t,id='',style='secondary')=>'<button type="button" class="btn '+style+'" data-op="'+a+'" data-id="'+esc(id)+'">'+t+'</button>';
function draw(){
 const {rows,quotes}=data;
 const metric=(name,states)=>'<div class="metric"><span>'+name+'</span><strong>'+money(rows.reduce((s,r)=>s+(states.includes(r.state)?r.cents:0),0))+'</strong></div>';
 el.innerHTML=(data.mode==='sandbox'?'<p class="callout">AMBIENTE DE TESTES · sandbox do Asaas. Cobranças e estornos daqui não movimentam dinheiro real.</p>':'')+'<div class="metrics">'+metric('Pagamentos brutos',['CONFIRMED','RECEIVED'])+metric('Em aberto',['PENDING','OVERDUE'])+metric('Estornados',['REFUNDED'])+'</div><p class="hint">Somente cobranças da Volt. Valores antes de taxas. Atualização automática a cada minuto nesta tela.</p><section class="panel"><h2>Nova cobrança</h2>'+
 (quotes.length?'<form id="charge" class="form-stack"><label class="field">Reserva com orçamento<select name="booking">'+quotes.map(q=>'<option value="'+esc(q.id)+'" '+(location.hash.slice(1)===q.id?'selected':'')+'>#'+esc(q.id+' · '+q.name+' · '+date(q.date)+' · '+money(q.cents))+'</option>').join('')+'</select></label><label class="field">CPF do passageiro<input required name="cpf" autocomplete="off" inputmode="numeric" maxlength="14" placeholder="000.000.000-00"></label><label class="field">Pagamento<select name="method"><option value="PIX">Pix</option><option value="CREDIT_CARD">Cartão de crédito</option></select></label><p class="hint">Vencimento no dia da viagem. O Asaas poderá enviar notificações conforme o cadastro do cliente. Compartilhe o link somente com o passageiro.</p><button class="btn gold wide">'+(data.mode==='sandbox'?'Gerar cobrança de teste':'Gerar cobrança real')+'</button></form>':'<p>Novas cobranças reais estão bloqueadas durante a revisão da Volt. Simule Pix ou cartão em Minhas viagens.</p>')+'</section><div class="trip-top"><h2>Movimentações</h2>'+button('list','Recarregar lista')+'</div>'+
 (rows.map(r=>{
 const pending=['PENDING','OVERDUE'].includes(r.state),paid=['CONFIRMED','RECEIVED'].includes(r.state);
 return '<article class="panel"><div class="trip-top"><strong>'+esc(r.passenger)+'</strong><strong>'+money(r.cents)+'</strong></div><p>#'+esc(r.booking)+' · '+esc(date(r.ride))+' · '+(r.method==='PIX'?'Pix':'Cartão')+'</p><span class="status '+(paid?'confirmed':'quoted')+'">'+esc(labels[r.state]||r.state)+'</span><p class="hint">Última atualização em '+new Date(r.updated).toLocaleString('pt-BR')+'</p><div class="ops">'+(r.url?'<a class="btn gold" target="_blank" rel="noopener noreferrer" href="'+esc(r.url)+'">Abrir fatura</a>'+button('copy','Copiar link',r.id):'')+(!['REFUNDED','DELETED'].includes(r.state)?button('sync','Atualizar no Asaas',r.id):'')+(paid?button('refund','Cancelar e estornar',r.id,'danger'):pending?button('cancel','Cancelar cobrança e reserva',r.id,'danger'):'')+'</div></article>';
 }).join('')||'<p>Nenhuma cobrança emitida.</p>');
}
async function run(op='list',detail={}){
 if(busy)return;
 busy=true;el.inert=true;msg.textContent='Consultando…';
 let note='';
 try{
 if(op!=='list')await api(op,detail);
 if(op==='issue')note='Cobrança registrada. Confira o status e compartilhe o link.';
 }catch(e){note=e.message}
 try{data=await api('list');draw()}catch{note+=' Não foi possível carregar os dados. Reabra o financeiro.'}
 msg.textContent=note;el.inert=false;busy=false;
 if(note)window.scrollTo(0,0);
}
el.addEventListener('submit',e=>{
 e.preventDefault();
 const f=new FormData(e.target),q=data.quotes.find(x=>x.id===f.get('booking')),method=f.get('method');
 if(q&&confirm('Emitir cobrança REAL de '+money(q.cents)+' por '+(method==='PIX'?'Pix':'cartão')+' para '+q.name+' pela reserva #'+q.id+'?'))run('issue',{id:q.id,cents:q.cents,revision:data.revision,method,cpf:f.get('cpf')});
});
el.addEventListener('click',async e=>{
 const b=e.target.closest('[data-op]');if(!b||busy)return;
 const {op,id}=b.dataset,r=data.rows.find(x=>x.id===id);
 if(op==='copy'){try{await navigator.clipboard.writeText(r.url);b.textContent='Link copiado'}catch{prompt('Copie o link',r.url)}return}
 if(['refund','cancel'].includes(op)&&!confirm('Cancelar a reserva #'+r.booking+' de '+r.passenger+' e '+(op==='refund'?'solicitar o estorno integral de ':'cancelar a cobrança de ')+money(r.cents)+' no Asaas?'))return;
 run(op,{id,cents:r?.cents});
});
run();

setInterval(async()=>{
 if(busy||document.hidden||!data||document.activeElement?.matches('input,select'))return;
 const active=data.rows.filter(r=>!['REFUNDED','DELETED','RECEIVED','CONFIRMED'].includes(r.state));
 if(!active.length)return;
 busy=true;
 try{
 const res=await Promise.allSettled(active.slice(0,8).map(r=>api('sync',{id:r.id})));
 data=await api('list');draw();
 msg.textContent=res.some(x=>x.status==='rejected')?'Algumas cobranças precisam de conferência.':'';
 }catch{msg.textContent='Falha na atualização. Confira a conexão.'}finally{busy=false}
},60000);
