'use strict';
const root=document.getElementById('app'), toast=document.getElementById('toast');
const KEY='volt-executivo-demo-v1';
const defaultPrefs={drinks:[],snacks:[],ambience:'Sem preferência',notes:''};
const DEFAULT={bookings:[],blocks:[],profile:{name:'',email:'',phone:'',demoCard:false},preferences:defaultPrefs,settings:{drinks:['Água sem gás','Água com gás','Refrigerante','Suco'],snacks:['Chocolate','Biscoitos','Castanhas','Barra de cereal'],min:'',km:'',pickup:'',wait:'',hour:'',buffer:30},nextId:1};
let db=structuredClone(DEFAULT), page='reserve', step=1, admin=document.body.dataset.mode==='driver', adminPage='requests', detailId=null;
let revision=0, cloudReady=false, cloudStatus='Conectando', queued=false, syncing=false;
const types={'one':'Só ida','round':'Ida e volta','wait':'Com espera','hourly':'À disposição'};
const statuses={pending:'Aguardando motorista',accepted:'Aceita · aguardando orçamento',declined:'Recusada',quoted:'Orçamento disponível',confirmed:'Reserva confirmada',way:'Motorista a caminho',arrived:'Motorista no embarque',intrip:'Em viagem',completed:'Concluída',cancelled:'Cancelada'};
const viewHeaders={'X-Volt-View':admin?'driver':'rider'};
let submittedDraft=null;
let loading=false,lastSaved=structuredClone(db),note='';
function setCloudStatus(label){cloudStatus=label;const el=document.getElementById('cloud-status');if(el)el.textContent=label}
async function loadCloud(refresh=false){
 if(syncing||loading)return;
 loading=true;
 const initial=revision;
 try{
 const res=await localCall({headers:viewHeaders,cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error();
 const data=await res.json();
 if(syncing||revision!==initial)return;
 if(refresh&&data.revision===revision&&cloudReady){setCloudStatus('Salvo no aparelho');return}
 if(refresh&&(document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select')||document.querySelector('#quote-form[data-edited]'))){setCloudStatus('Há atualizações');return}
 revision=data.revision;cloudReady=true;
 db={...structuredClone(DEFAULT),...data.state,settings:{...DEFAULT.settings,...data.state?.settings}};
 lastSaved=structuredClone(db);
 if(!refresh)draft=newDraft();
 setCloudStatus('Salvo no aparelho');render();
 }catch{setCloudStatus('Sem conexão');if(!cloudReady)root.innerHTML='<article class="panel"><h2>Não foi possível abrir as reservas</h2><a class="btn secondary" href="">Tentar novamente</a></article>'}
 finally{loading=false}
}
async function save(){
 if(syncing||!cloudReady)return;
 syncing=true;root.inert=true;note='';setCloudStatus('Salvando…');
 try{
 const res=await localCall({method:'PUT',headers:{...viewHeaders,'Content-Type':'application/json'},body:JSON.stringify({revision,state:db}),signal:AbortSignal.timeout(16000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Falha ao salvar.');
 submittedDraft=null;revision=result.revision;lastSaved=structuredClone(db);setCloudStatus('Salvo no aparelho');
 if(note)showNote(note);
 }catch(e){
 db=structuredClone(lastSaved);detailId=null;
 if(submittedDraft){draft=submittedDraft;submittedDraft=null;page='reserve';step=1;}
 showNote(e.name==='Error'?e.message:'Sem confirmação. Confira a lista antes de repetir.');
 setCloudStatus('Atualizando…');render();setTimeout(()=>loadCloud(true),50);
 }finally{syncing=false;root.inert=false}
}
window.addEventListener('online',()=>loadCloud(true));
window.addEventListener('pageshow',e=>{if(e.persisted)loadCloud(true)});
function esc(v){return String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));}
const SERVICE_ZONE='America/Sao_Paulo';
function localDate(ms=Date.now()){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:SERVICE_ZONE,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ms);return ['year','month','day'].map(k=>parts.find(p=>p.type===k).value).join('-')}
function today(){return localDate()}
function shiftDay(date,days){const ms=Date.parse(date+'T12:00:00Z');return new Date(ms+days*86400000).toISOString().slice(0,10)}
function localTime(ms){return new Intl.DateTimeFormat('pt-BR',{timeZone:SERVICE_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(ms)}
let agendaDate=today(), requestFilter='open', requestSearch='';
const heldStatuses=['accepted','quoted','confirmed','way','arrived','intrip'];
const openStatuses=['pending',...heldStatuses];
function newDraft(){return {type:'one',origin:'',destination:'',date:'',time:'',returnDate:'',returnTime:'',wait:'60',hours:'3',passengers:'1',bags:'0',notes:'',prefs:structuredClone(db.preferences),name:db.profile.name,phone:db.profile.phone}}
let draft=newDraft();
function money(n){return Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}
function dateText(s){if(!s)return 'A definir';return s.split('-').reverse().join('/')}
function dt(date,time){return Date.parse(date+'T'+time+':00-03:00')}
function notify(msg){if(syncing){note=msg;return}showNote(msg)}
function showNote(msg){toast.textContent=msg;toast.classList.add('show');clearTimeout(notify.timer);notify.timer=setTimeout(()=>toast.classList.remove('show'),3600)}
function head(title,desc,eye=''){return '<div class="page-head"><div>'+(eye?'<p class="eyebrow">'+esc(eye)+'</p>':'')+'<h1>'+esc(title)+'</h1><p>'+esc(desc)+'</p></div><span class="test-notice">TESTE PRIVADO<br><span id="cloud-status">'+esc(cloudStatus)+'</span></span></div>'}
function input(name,label,value='',opts={}){const {type='text',placeholder='',required=false,extra=''}=opts;return '<label class="field"><span>'+esc(label)+'</span><input name="'+esc(name)+'" type="'+type+'" value="'+esc(value)+'" placeholder="'+esc(placeholder)+'" '+(required?'required ':'')+extra+'></label>'}
function select(name,label,val,options){return '<label class="field"><span>'+esc(label)+'</span><select name="'+esc(name)+'">'+options.map(x=>{let [value,text]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(value)+'" '+(String(value)===String(val)?'selected':'')+'>'+esc(text)+'</option>'}).join('')+'</select></label>'}
function textarea(name,label,value='',placeholder=''){return '<label class="field"><span>'+esc(label)+'</span><textarea name="'+esc(name)+'" placeholder="'+esc(placeholder)+'">'+esc(value)+'</textarea></label>'}
function kv(label,value){return '<div class="kv-row"><span>'+esc(label)+'</span><span>'+esc(value)+'</span></div>'}
function route(o,d){return '<div class="route-line"><div class="route-point"><small>Origem</small>'+esc(o||'Local de embarque')+'</div><div class="route-point"><small>Destino</small>'+esc(d||'Local de destino')+'</div></div>'}
function status(s){let cls=['way','arrived','intrip'].includes(s)?'progress':s;return '<span class="status '+cls+'">'+esc(statuses[s]||s)+'</span>'}
function syncNav(){document.body.classList.toggle('admin-mode',admin);document.querySelectorAll('[data-nav]').forEach(b=>{let a=!admin&&b.dataset.nav===page;b.classList.toggle('active',a);if(b.closest('nav'))b.setAttribute('aria-current',a?'page':'false')});}
function render(focus=false){syncNav();root.innerHTML=admin?adminView():page==='reserve'?reservation():page==='prefs'?prefsView():page==='profile'?profileView():tripsView();if(!admin)root.insertAdjacentHTML('beforeend','<div class="help-row"><a class="btn secondary" href="https://wa.me/5551991704662?text=Ol%C3%A1%2C%20tenho%20uma%20d%C3%BAvida%20sobre%20a%20Volt%20Executivo." target="_blank" rel="noopener noreferrer">Tirar dúvidas pelo WhatsApp ↗</a></div>');if(focus)window.scrollTo({top:0,behavior:'instant'});}
function summary(d){return '<div class="cover"><div class="electric-icon" aria-hidden="true">ϟ</div><div><h3>Volt Elétrico</h3><p>BYD Dolphin · 100% elétrico</p></div></div>'+route(d.origin,d.destination)+'<hr class="divider"><div class="kv">'+kv('Modalidade',types[d.type]||'Só ida')+kv('Data',dateText(d.date)+(d.time?' · '+d.time:''))+kv('Passageiros',d.passengers||'1')+(d.type==='wait'?kv('Espera',d.wait+' min'):d.type==='hourly'?kv('À disposição',d.hours+' h'):'')+'</div><hr class="divider"><div class="kv-row"><span>Valor da viagem</span><span><strong>A confirmar</strong></span></div><p class="hint">O orçamento e a taxa de deslocamento serão apresentados antes de qualquer pagamento.</p>'}
function reservation(){let stepLabels=['Trajeto','Preferências'];return head('Para onde vamos?','Escolha seu trajeto e reserve com antecedência.')+'<div class="layout"><section class="panel"><div class="steps" aria-label="Etapas da reserva">'+stepLabels.map((s,i)=>'<button type="button" class="step '+(step===i+1?'active':step>i+1?'done':'')+'" data-action="go-step" data-step="'+(i+1)+'" '+(step===i+1?'aria-current="step"':'')+'>'+esc(s)+'</button>').join('')+'</div>'+ (step===2?tripPreferences():tripForm())+'</section><aside class="panel summary" id="trip-summary">'+summary(draft)+'</aside></div>'}
function tripForm(){return '<form id="trip-form" class="form-stack"><div><div class="group-label" style="margin-bottom:8px">Tipo de viagem</div><div class="choice-row">'+Object.entries(types).map(([v,l])=>'<label class="choice"><input type="radio" name="type" value="'+v+'" '+(draft.type===v?'checked':'')+'><span class="dot" aria-hidden="true"></span>'+l+'</label>').join('')+'</div></div>'+input('origin','Origem',draft.origin,{placeholder:'Endereço e cidade/UF',required:true})+input('destination','Destino',draft.destination,{placeholder:'Endereço e cidade/UF',required:true})+'<div class="grid2">'+input('date','Data da viagem',draft.date,{type:'date',required:true,extra:'min="'+today()+'"'})+input('time','Horário de embarque',draft.time,{type:'time',required:true})+'</div>'+(draft.type==='round'?'<div class="grid2">'+input('returnDate','Data do retorno',draft.returnDate,{type:'date',required:true,extra:'min="'+(draft.date||today())+'"'})+input('returnTime','Horário do retorno',draft.returnTime,{type:'time',required:true})+'</div>':draft.type==='wait'?select('wait','Tempo de espera',draft.wait,[['30','30 minutos'],['60','1 hora'],['90','1h30'],['120','2 horas'],['180','3 horas'],['240','4 horas'],['360','6 horas']]):draft.type==='hourly'?select('hours','Tempo à disposição',draft.hours,[['1','1 hora'],['2','2 horas'],['3','3 horas'],['4','4 horas'],['6','6 horas'],['8','8 horas'],['12','12 horas']]):'')+'<div class="grid2">'+select('passengers','Passageiros',draft.passengers,['1','2','3','4'])+select('bags','Bagagens',draft.bags,['0','1','2','3','4'])+'</div>'+textarea('notes','Informações adicionais (opcional)',draft.notes,'Escreva aqui, se precisar.')+(!String(db.profile.name||'').trim()?'<div class="grid2">'+input('name','Seu nome',draft.name,{required:true,placeholder:'Como podemos te chamar?'})+input('phone','Telefone (opcional)',draft.phone,{type:'tel',placeholder:'(51) 99999-9999'})+'</div>':'')+'<button class="btn gold wide" type="submit">Solicitar orçamento</button></form>'}
function prefControls(p){const section=(key,title,opts)=>'<div class="pref-group"><h3>'+title+'</h3><div class="tag-grid">'+opts.map(v=>'<label class="tag"><input type="checkbox" name="'+key+'" value="'+esc(v)+'" '+((p[key]||[]).includes(v)?'checked':'')+'>'+esc(v)+'</label>').join('')+'</div></div>';return section('drinks','Bebidas',db.settings.drinks)+section('snacks','Snacks',db.settings.snacks)+select('ambience','Ambiente a bordo',p.ambience,['Sem preferência','Prefiro silêncio','Música ambiente'])+'<div style="height:14px"></div>'+textarea('prefNotes','Observações de conforto',p.notes,'Restrições alimentares, temperatura ou outras preferências') }
function tripPreferences(){return '<form id="trip-pref-form"><div class="panel-header"><h2>Personalize sua viagem</h2><p>Escolhas opcionais, sujeitas à disponibilidade.</p></div>'+prefControls(draft.prefs)+'<div class="actions"><button type="submit" class="btn gold">Salvar e voltar ao trajeto</button></div></form>'}
function prefList(p){return '<div class="kv">'+kv('Bebidas',(p.drinks||[]).join(', ')||'Sem preferência')+kv('Snacks',(p.snacks||[]).join(', ')||'Sem preferência')+kv('Ambiente',p.ambience||'Sem preferência')+(p.notes?kv('Outras preferências',p.notes):'')+'</div>'}
function showConfirmation(){
  if(document.getElementById('booking-confirmation'))return;
  root.insertAdjacentHTML('beforeend','<dialog id="booking-confirmation" class="confirm-dialog" aria-labelledby="booking-confirm-title"><form id="confirm-form"><h2 id="booking-confirm-title">Está tudo correto?</h2><p>Confirme para solicitar o orçamento da sua viagem.</p><div class="actions"><button type="button" class="btn secondary" data-action="confirm-cancel">Voltar</button><button type="submit" class="btn gold">Sim, solicitar</button></div></form></dialog>');
  const dialog=document.getElementById('booking-confirmation');
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  dialog.addEventListener('cancel',e=>{e.preventDefault();closeConfirmation()});
}
function closeConfirmation(){
  const dialog=document.getElementById('booking-confirmation');
  if(!dialog)return;
  if(typeof dialog.close==='function'&&dialog.open)dialog.close();
  dialog.remove();
  const submit=document.querySelector('#trip-form button[type=submit]');
  if(submit)submit.focus();
}
function prefsFrom(form){const f=new FormData(form);return {drinks:f.getAll('drinks'),snacks:f.getAll('snacks'),ambience:f.get('ambience')||'Sem preferência',notes:f.get('prefNotes')||''}}
function prefsView(){return head('Preferências','Personalize seu conforto nas próximas viagens.')+'<div class="layout"><section class="panel"><form id="prefs-form">'+prefControls(db.preferences)+'<div class="actions"><button type="submit" class="btn gold">Salvar preferências</button></div></form></section><aside class="panel"><h2>Suas escolhas</h2><p>As preferências serão preenchidas automaticamente na próxima reserva. Você poderá alterá-las a qualquer momento.</p>'+prefList(db.preferences)+'</aside></div>'}
function privacyPanel(){return '<details class="privacy-box"><summary>Privacidade e exclusão do perfil</summary><p>Esta é uma versão privada. Use dados fictícios. Nome, contato, preferências e viagens ficam somente neste aparelho para organizar os agendamentos. O motorista vê os dados da viagem. Os dois perfis simulados compartilham este aparelho. A simulação não usa dados de cartão.</p><p>O botão de WhatsApp abre uma conversa externa. Tu decide se quer enviar a mensagem. Para dúvidas sobre teus dados, fale com a Volt por esse canal.</p><p><a href="/privacidade.html" target="_blank" rel="noopener">Ler a Política de Privacidade</a></p><p>Excluir remove teu perfil de passageiro, preferências e histórico de testes encerrados. Não altera tua conta ChatGPT nem a área de motorista. Se houver uma viagem aberta ou cobrança real vinculada, o sistema vai avisar antes de excluir.</p><button class="btn danger wide" data-action="delete-profile">Excluir perfil de passageiro</button></details>'}
async function deleteProfile(){
 if(syncing||!confirm('Excluir definitivamente o perfil de passageiro e as viagens encerradas de teste?'))return;
 syncing=true;root.inert=true;
 try{
 const res=await localCall({method:'PUT',headers:{...viewHeaders,'Content-Type':'application/json','X-Volt-Operation':'delete-profile'},body:JSON.stringify({revision,state:db}),signal:AbortSignal.timeout(12000)});
 const result=await res.json();
 if(!res.ok)throw Error(result.error||'Não foi possível excluir.');
 for(const suffix of ['','-pending','-unsynced','-revision'])try{localStorage.removeItem(KEY+suffix)}catch{}
 location.replace('/');
 }catch(e){showNote(e.name==='Error'?e.message:'Não foi possível confirmar a exclusão. Reabra a Volt.')}finally{syncing=false;root.inert=false}
}
function profileView(){let p=db.profile;return head('Perfil','Seus dados e forma de pagamento.')+'<div class="layout"><div class="stack"><section class="panel"><h2>Dados pessoais</h2><p>Informações para facilitar suas reservas.</p><form id="profile-form" class="form-stack">'+input('name','Nome',p.name,{placeholder:'Seu nome'})+input('email','E-mail',p.email,{type:'email',placeholder:'nome@exemplo.com'})+input('phone','Telefone',p.phone,{type:'tel',placeholder:'(51) 99999-9999'})+'<button type="submit" class="btn gold">Salvar dados</button></form></section><section class="panel"><h2>Pagamento</h2><p>Durante os testes, Pix e cartão são simulados. Nenhum dinheiro será movimentado.</p>'+privacyPanel()+'</section></div></div>'}
function tripsView(){let b=detailId?db.bookings.find(x=>x.id===detailId):null;if(b)return tripDetail(b);return head('Minhas viagens','Acompanhe suas solicitações e reservas.')+(db.bookings.length?'<div class="layout"><div>'+[...db.bookings].reverse().map(b=>tripCard(b,false)).join('')+'</div><aside class="panel"><h3>Nova viagem</h3><p>Solicite um orçamento e organize seu próximo compromisso.</p><button class="btn gold wide" data-nav="reserve">Reservar viagem</button></aside></div>':'<section class="panel empty"><div class="empty-symbol" aria-hidden="true">▤</div><h2>Nenhuma viagem ainda</h2><p>Suas solicitações e reservas aparecerão aqui.</p><button class="btn gold" data-nav="reserve">Fazer uma reserva</button></section>')}
function decisions(b){return b.status==='pending'?'<div class="actions"><button class="btn gold" data-action="accept" data-id="'+esc(b.id)+'">Aceitar</button><button class="btn danger" data-action="decline" data-id="'+esc(b.id)+'">Recusar</button></div>':''}
function tripCard(b,a){return '<article class="trip-card"><div class="trip-top"><div><h3>'+esc(b.origin)+' → '+esc(b.destination)+'</h3><p>'+esc(dateText(b.date)+' · '+b.time+' · '+types[b.type])+'</p></div>'+status(b.status)+'</div><div class="kv">'+kv(a?'Passageiro':'Reserva',a?(b.name||'Não informado'):'#'+b.id)+kv('Valor',b.price!=null?money(b.price):'A confirmar')+'</div><div class="actions"><button class="btn secondary small" data-action="detail" data-id="'+b.id+'">'+(a?'Gerenciar':'Ver detalhes')+'</button></div>'+(a?decisions(b):'')+'</article>'}
function fareDetails(b){if(b.status==='cancelled'&&!b.price)return '<p>Reserva cancelada.</p>';if(b.status==='declined')return '<p>O motorista recusou a solicitação. Escolha outro horário.</p>';if(b.status==='accepted')return '<p>O motorista aceitou e está preparando o orçamento.</p>';return b.price==null?'<p class="hint">Aguardando a análise do motorista.</p>':'<div class="kv">'+kv('Serviço',money(b.fare||0))+kv('Deslocamento',money(b.pickupFee||0))+kv('Espera / disposição',money(b.waitFee||0))+kv('Pedágios e outros',money(b.extraFee||0))+(b.adjustment?kv('Ajuste de orçamento',money(b.adjustment)):'')+'<hr class="divider" style="margin:5px 0"><div class="kv-row"><span>Total</span><strong class="total">'+money(b.price)+'</strong></div></div>'}
function bookingDetails(b){return route(b.origin,b.destination)+'<div class="kv">'+kv('Reserva','#'+b.id)+kv('Modalidade',types[b.type])+kv('Data e hora',dateText(b.date)+' · '+b.time)+kv('Passageiros e bagagens',b.passengers+' / '+b.bags)+(b.type==='round'?kv('Retorno',dateText(b.returnDate)+' · '+b.returnTime):'')+(b.type==='wait'?kv('Tempo de espera',b.wait+' min'):'')+(b.type==='hourly'?kv('À disposição',b.hours+' h'):'')+(b.notes?kv('Informações adicionais',b.notes):'')+'</div><hr class="divider"><h3>Preferências a bordo</h3>'+prefList(b.prefs)}
function timeline(b){const stages=['pending','quoted','confirmed','way','arrived','intrip','completed'];return '<div class="timeline">'+stages.slice(2).map(s=>'<div class="'+(stages.indexOf(b.status)>=stages.indexOf(s)?'reached':'')+'"><i></i>'+esc(statuses[s])+'</div>').join('')+'</div>'}
const paymentLabels={pending:'Aguardando pagamento',approved:'Aprovado (teste)',refunded:'Reembolsado (teste)',cancelled:'Cancelado'};
function paymentMethod(p){return p?.method==='pix'?'Pix':'Cartão';}
function paymentRecords(b){
  if(Array.isArray(b.payments))return b.payments;
  // Preserve earlier private-pilot card simulations without recreating actual charges.
  return b.paid&&b.price!=null?[{id:'DEMO-ANTERIOR-'+b.id,method:'card',status:b.refund?'refunded':'approved',amountCents:Math.round(Number(b.price)*100),simulation:true,createdAt:b.createdAt||''}]:[];
}
function recordList(b){if(!Array.isArray(b.payments))b.payments=paymentRecords(b);return b.payments;}
function currentPayment(b){return paymentRecords(b).at(-1);}
function makeDemoPayment(b,method){return {id:'DEMO-'+crypto.randomUUID(),method,status:'pending',amountCents:Math.round(Number(b.price)*100),simulation:true,createdAt:new Date().toISOString()};}
function paymentAmount(p){return money(p.amountCents/100);}
function validQuote(b){if(!b||b.liveId||b.status!=='quoted'||!Number.isFinite(Number(b.price))||Math.round(Number(b.price)*100)<=0)return 'O orçamento não está disponível para pagamento.';if(dt(b.date,b.time)<=Date.now())return 'O horário da reserva já passou. Solicite um novo agendamento.';const range=activeInterval(b);if(!range||conflict(range[0],range[1],b.id))return 'A agenda mudou. Solicite uma atualização do orçamento.';return '';}
function cancelPendingPayment(b){const p=currentPayment(b);if(p?.status==='pending'){p.status='cancelled';p.cancelledAt=new Date().toISOString();}}
function completeDemoPayment(b,p){
  const error=validQuote(b);
  if(error){notify(error);return false;}
  if(!p||p.status!=='pending'||p.amountCents!==Math.round(Number(b.price)*100)){notify('O orçamento foi atualizado. Escolha novamente a forma de pagamento.');return false;}
  p.status='approved';p.approvedAt=new Date().toISOString();b.status='confirmed';b.paid=true;b.refund=false;
  save();render();notify('Reserva confirmada. Pagamento apenas simulado.');return true;
}
function refundDemoPayment(b){const list=recordList(b),p=list.at(-1);if(p?.status==='approved'){p.status='refunded';p.refundedAt=new Date().toISOString();p.refundAmountCents=p.amountCents;b.refund=true;}else if(p?.status==='pending'){p.status='cancelled';p.cancelledAt=new Date().toISOString();}else if(b.paid)b.refund=true;}
function paymentOptions(b){
 if(b.liveId)return '<p>Consulte o motorista sobre a cobrança.</p>';
 const pix=currentPayment(b)?.status==='pending';
 return '<h3>Pagamento simulado</h3><p>Nenhuma cobrança real.</p><div class="actions">'+(pix?'<button class="btn gold" data-action="confirm-pix-demo" data-id="'+b.id+'">Simular Pix pago</button><button class="btn secondary" data-action="change-payment" data-id="'+b.id+'">Trocar</button>':['pix','card'].map(m=>'<button class="btn gold" data-action="open-payment" data-method="'+m+'" data-id="'+b.id+'">'+(m==='pix'?'Pix':'Cartão')+'</button>').join(''))+'</div>';
}
function paymentReceipt(b){if(b.liveId)return '<p>Consulte o pagamento no Financeiro.</p>';
  const p=currentPayment(b);
  if(!p||p.status==='cancelled')return '';
  if(p.status==='pending')return '<div class="payment-note">'+esc(paymentMethod(p))+' · Aguardando pagamento (teste)</div>';
  return '<hr class="divider"><h3>Pagamento</h3><div class="kv">'+kv('Forma',paymentMethod(p)+' (teste)')+kv('Valor',paymentAmount(p))+kv('Status',paymentLabels[p.status]||p.status)+(p.status==='refunded'?kv('Reembolso integral',paymentAmount(p)):'')+'</div><p class="hint">Comprovante de simulação. Nenhuma cobrança ou devolução bancária real.</p>';
}
function openPaymentDialog(b,method){
  const error=validQuote(b);if(error){notify(error);return;}
  if(currentPayment(b)?.status==='pending'){notify('Cancele a cobrança de teste anterior para trocar a forma de pagamento.');return;}
  if(!['card','pix'].includes(method)||document.getElementById('payment-confirmation'))return;
  const card=method==='card';
  root.insertAdjacentHTML('beforeend','<dialog id="payment-confirmation" class="confirm-dialog" aria-labelledby="payment-confirm-title"><h2 id="payment-confirm-title">'+(card?'Pagar com cartão':'Pagar com Pix')+'</h2><div class="payment-total">'+money(b.price)+'</div><p>'+(card?(db.profile.demoCard?'Cartão fictício salvo •••• 4242.':'Usaremos um cartão fictício •••• 4242 para este teste.'):'Será criada uma cobrança Pix fictícia, sem QR Code ou código pagável.')+'</p><p class="hint">Nenhuma cobrança real.</p><div class="actions"><button class="btn secondary" data-action="close-payment">Voltar</button><button class="btn gold" data-action="'+(card?'confirm-card-demo':'create-pix-demo')+'" data-id="'+b.id+'">'+(card?'Simular aprovação':'Gerar Pix teste')+'</button></div></dialog>');
  const dialog=document.getElementById('payment-confirmation');
  if(typeof dialog.showModal==='function')dialog.showModal();else dialog.setAttribute('open','');
  dialog.addEventListener('cancel',e=>{e.preventDefault();closePaymentDialog()});
}
function closePaymentDialog(){const dialog=document.getElementById('payment-confirmation');if(!dialog)return;if(typeof dialog.close==='function'&&dialog.open)dialog.close();dialog.remove();}
function tripDetail(b){return head('Detalhes da viagem','Reserva #'+b.id)+'<button class="text-btn" data-action="back-trips">Voltar para minhas viagens</button><div class="layout" style="margin-top:12px"><section class="panel"><div class="trip-top"><h2>Seu trajeto</h2>'+status(b.status)+'</div>'+bookingDetails(b)+'</section><aside class="panel"><h2>Orçamento</h2>'+fareDetails(b)+(b.status==='quoted'?paymentOptions(b):paymentReceipt(b))+(['confirmed','way','arrived','intrip','completed'].includes(b.status)?'<hr class="divider"><h3>Acompanhamento</h3>'+timeline(b)+'<p class="hint">Os dados são atualizados enquanto esta página está aberta.</p>':'')+(!b.liveId&&['pending','accepted','quoted','confirmed'].includes(b.status)?'<button class="btn danger wide" style="margin-top:18px" data-action="cancel" data-id="'+b.id+'">Cancelar solicitação</button>':'')+'</aside></div>'}
function adminView(){let top=head('Área do motorista','Controle de reservas e disponibilidade.','Volt Executivo');let nav='<div class="admin-tabs" aria-label="Administração">'+[['requests','Reservas'],['agenda','Agenda'],['payments','Simulações'],['settings','Tarifas e itens']].map(([v,l])=>'<button data-admin="'+v+'" class="'+(adminPage===v?'active':'')+'">'+l+'</button>').join('')+'</div>';let b=detailId?db.bookings.find(x=>x.id===detailId):null;return top+nav+''+(adminPage==='agenda'?agendaView():adminPage==='settings'?settingsView():adminPage==='payments'?adminPayments():b?adminDetail(b):adminRequests())}
function adminPayments(){
  const records=db.bookings.flatMap(b=>paymentRecords(b).map(p=>({...p,bookingId:b.id,passenger:b.name}))).sort((a,b)=>(b.createdAt||'').localeCompare(a.createdAt||''));
  const sum=s=>records.filter(p=>p.status===s).reduce((n,p)=>n+p.amountCents,0)/100;
  return '<div class="metrics pay-metrics"><div class="metric"><span>Recebido (teste)</span><strong>'+money(sum('approved'))+'</strong></div><div class="metric"><span>Aguardando</span><strong>'+money(sum('pending'))+'</strong></div><div class="metric"><span>Reembolsado (teste)</span><strong>'+money(sum('refunded'))+'</strong></div></div><div class="layout"><section class="panel"><h2>Movimentações de teste</h2><p>As transações abaixo são fictícias.</p>'+(records.length?records.map(p=>'<div class="payment-record"><div class="trip-top"><div><strong>'+esc(paymentMethod(p))+' · Reserva #'+esc(p.bookingId)+'</strong><div class="hint">'+esc(p.passenger||'Passageiro')+'</div></div><strong>'+paymentAmount(p)+'</strong></div><span class="status '+(p.status==='approved'?'confirmed':p.status==='refunded'||p.status==='cancelled'?'cancelled':'quoted')+'">'+esc(paymentLabels[p.status]||p.status)+'</span><p class="hint" style="overflow-wrap:anywhere">'+esc(p.id)+'</p></div>').join(''):'<p>Nenhum pagamento simulado ainda.</p>')+'</section></div>';
}
function adminRequests(){
  const pending=db.bookings.filter(x=>x.status==='pending').length, ongoing=db.bookings.filter(x=>heldStatuses.includes(x.status)).length, completed=db.bookings.filter(x=>x.status==='completed').length;
  const matches=b=>requestFilter==='all'||requestFilter==='open'&&openStatuses.includes(b.status)||requestFilter==='confirmed'&&['confirmed','way','arrived','intrip'].includes(b.status)||requestFilter==='closed'&&['completed','cancelled','declined'].includes(b.status)||b.status===requestFilter;
  const search=requestSearch.trim().toLocaleLowerCase('pt-BR');
  const visible=db.bookings.filter(b=>matches(b)&&(!search||[b.id,b.name,b.origin,b.destination].some(v=>String(v||'').toLocaleLowerCase('pt-BR').includes(search)))).sort((a,b)=>dt(a.date,a.time)-dt(b.date,b.time));
  return '<div class="metrics"><div class="metric"><span>Novas solicitações</span><strong>'+pending+'</strong></div><div class="metric"><span>Em atendimento</span><strong>'+ongoing+'</strong></div><div class="metric"><span>Concluídas</span><strong>'+completed+'</strong></div></div><section class="panel filters"><form id="request-filter-form" class="filter-form">'+select('status','Status',requestFilter,[['open','Em aberto'],['pending','Aguardando motorista'],['accepted','Aceitas'],['quoted','Aguardando pagamento'],['confirmed','Confirmadas e em andamento'],['closed','Encerradas e recusadas'],['all','Todas']])+input('search','Buscar reserva',requestSearch,{placeholder:'Nome, número ou endereço',type:'search'})+'<button class="btn secondary" type="submit">Buscar</button></form></section>'+(visible.length?visible.map(b=>tripCard(b,true)).join(''):'<section class="panel empty"><h2>Nenhuma reserva encontrada</h2><p>'+(!db.bookings.length?'Crie uma reserva na área do passageiro para testar o fluxo.':'Altere o filtro para ver outras reservas.')+'</p>'+(!db.bookings.length?'<button class="btn gold" data-action="go-passenger">Área do passageiro</button>':'<button class="btn secondary" data-action="reset-filter">Ver todas</button>')+'</section>');
}
function minDuration(b){
  if(b.type==='hourly')return Number(b.hours)*60;
  if(b.type==='wait')return Number(b.wait)+1;
  if(b.type==='round')return Math.ceil((dt(b.returnDate,b.returnTime)-dt(b.date,b.time))/60000)+1;
  return 1;
}
function tripInterval(b,includeBuffer=true){
  if(!b.date||!b.time||!b.duration)return null;
  const start=dt(b.date,b.time), duration=Number(b.duration);
  if(!Number.isFinite(start)||!Number.isFinite(duration)||duration<=0)return null;
  let end=start+duration*60000;
  // Earlier pilot quotes used a conservative additional interval after the return.
  if(b.type==='round'&&b.durationMode!=='total'&&b.returnDate&&b.returnTime)end=Math.max(end,dt(b.returnDate,b.returnTime)+duration*60000);
  if(!Number.isFinite(end))return null;
  return [start,end+(includeBuffer?Math.max(0,Number(db.settings.buffer)||0)*60000:0)];
}
function activeInterval(b){return tripInterval(b)}
function conflict(start,end,except=null){return db.blocks.some(x=>start<dt(x.endDate,x.endTime)&&end>dt(x.date,x.time))||db.bookings.some(b=>{if(b.id===except||!heldStatuses.includes(b.status))return false;let r=activeInterval(b);return r&&start<r[1]&&end>r[0]})}
function agendaEntries(date){
  const start=dt(date,'00:00'),end=dt(shiftDay(date,1),'00:00');
  const entries=[];
  for(const b of db.bookings){
    if(!openStatuses.includes(b.status))continue;
    const r=activeInterval(b), t=dt(b.date,b.time);
    if(r&&b.status!=='pending'?r[0]<end&&r[1]>start:t>=start&&t<end)entries.push({kind:b.status==='pending'?'request':'booking',start:t,end:r?.[1]||null,b});
  }
  for(const b of db.blocks){
    const a=dt(b.date,b.time),z=dt(b.endDate,b.endTime);
    if(a<end&&z>start)entries.push({kind:'block',start:a,end:z,b});
  }
  return entries.sort((a,b)=>a.start-b.start);
}
function weekButton(date){
  const entries=agendaEntries(date), reserved=entries.some(x=>x.kind!=='request'), requested=entries.some(x=>x.kind==='request');
  const label=new Intl.DateTimeFormat('pt-BR',{timeZone:SERVICE_ZONE,weekday:'short'}).format(dt(date,'12:00')).replace('.','');
  return '<button type="button" data-action="agenda-day" data-date="'+date+'" class="day-button '+(date===agendaDate?'selected':'')+'" aria-pressed="'+(date===agendaDate)+'" aria-label="'+esc(dateText(date)+(entries.length?' · '+entries.length+' compromisso(s)':' · sem compromissos'))+'"><span>'+label+'</span><strong>'+Number(date.slice(-2))+'</strong><span class="day-indicator '+(reserved?'busy':requested?'requested':'')+'"></span></button>';
}
function entryTime(e){
  const dateLabel=ms=>localDate(ms)===agendaDate?localTime(ms):dateText(localDate(ms))+' '+localTime(ms);
  return dateLabel(e.start)+(e.end?' – '+dateLabel(e.end):'');
}
function agendaView(){
  const entries=agendaEntries(agendaDate), weekStart=shiftDay(agendaDate,-((new Date(agendaDate+'T12:00:00Z').getUTCDay()+6)%7));
  return '<div class="layout"><section class="panel"><div class="agenda-heading"><div><h2>Agenda</h2><p>Horário de Brasília · '+esc(dateText(agendaDate))+'</p></div><button class="btn secondary small" data-action="agenda-today">Hoje</button></div><div class="agenda-controls"><button class="btn secondary small" data-action="agenda-prev" aria-label="Semana anterior">‹</button><input type="date" id="agenda-date" aria-label="Selecionar data" value="'+agendaDate+'"><button class="btn secondary small" data-action="agenda-next" aria-label="Próxima semana">›</button></div><div class="week-grid">'+Array.from({length:7},(_,i)=>weekButton(shiftDay(weekStart,i))).join('')+'</div><div class="agenda-legend"><span><i class="day-indicator busy"></i> Reservado ou bloqueado</span><span><i class="day-indicator requested"></i> Solicitação</span></div><hr class="divider"><h3>Compromissos do dia</h3>'+(entries.length?entries.map(e=>'<div class="agenda-entry"><div class="agenda-time">'+esc(entryTime(e))+'</div><div class="agenda-body">'+(e.kind==='block'?'<strong>'+esc(e.b.reason||'Indisponível')+'</strong><span class="status cancelled">Bloqueado</span><button type="button" class="text-btn" data-action="unblock" data-id="'+esc(e.b.id)+'">Remover bloqueio</button>':'<strong>'+esc(e.b.origin)+' → '+esc(e.b.destination)+'</strong><span>'+esc(e.b.name||'Passageiro')+'</span>'+status(e.b.status)+'<button class="text-btn" type="button" data-action="agenda-detail" data-id="'+esc(e.b.id)+'">Ver reserva</button>')+'</div></div>').join(''):'<p class="hint">Nenhum compromisso registrado nesta data.</p>')+'<div class="callout" style="margin-top:16px">O orçamento reserva o período até ser cancelado. Solicitações ainda sem orçamento não bloqueiam a agenda. A duração programada inclui o intervalo entre reservas.</div></section><aside class="panel"><h2>Bloquear horário</h2><p>Deixe indisponíveis os períodos em que você não poderá atender.</p><form id="block-form" class="form-stack"><div class="grid2">'+input('date','Data inicial',agendaDate<today()?today():agendaDate,{type:'date',required:true,extra:'min="'+today()+'"'})+input('time','Início','',{type:'time',required:true})+'</div><div class="grid2">'+input('endDate','Data final',agendaDate<today()?today():agendaDate,{type:'date',required:true,extra:'min="'+today()+'"'})+input('endTime','Fim','',{type:'time',required:true})+'</div>'+input('reason','Motivo (opcional)','',{placeholder:'Compromisso pessoal'})+'<button class="btn gold" type="submit">Bloquear período</button></form></aside></div>';
}
function settingsView(){let s=db.settings;const n={type:'number',extra:'min="0" step="0.01"'};return '<div class="layout"><section class="panel"><h2>Configuração de tarifas</h2><p>Os valores finais serão definidos após pesquisa de mercado. Confira o total antes de emitir uma cobrança.</p><form id="rates-form" class="form-stack">'+input('min','Tarifa mínima (R$)',s.min,n)+input('km','Valor por km da viagem (R$)',s.km,n)+input('pickup','Valor por km de deslocamento (R$)',s.pickup,n)+input('wait','Valor por hora de espera (R$)',s.wait,n)+input('hour','Valor por hora à disposição (R$)',s.hour,n)+input('buffer','Intervalo entre reservas (min)',s.buffer,{type:'number',extra:'min="0" max="240" step="1"'})+'<button class="btn gold" type="submit">Salvar tarifas</button></form></section><section class="panel"><h2>Itens a bordo</h2><p>Escolha o que estará disponível ao passageiro.</p><form id="items-form" class="form-stack">'+textarea('drinks','Bebidas (uma por linha)',s.drinks.join('\n'))+textarea('snacks','Snacks (um por linha)',s.snacks.join('\n'))+'<button type="submit" class="btn gold">Salvar itens</button></form><hr class="divider"><h3>Operação</h3><p>Categoria única · 100% elétrico · viagens agendadas.</p><p>Em desenvolvimento: CNPJ/MEI, cartão real, notas fiscais, GPS, acesso individual de passageiros e motoristas.</p></section></div>'}
function quoteForm(b){const n={type:'number',extra:'min="0" step="0.01"'};return '<form id="quote-form" data-id="'+b.id+'" class="form-stack"><div class="grid2">'+input('tripKm','Km da viagem',b.tripKm??'',n)+input('pickupKm','Km de deslocamento',b.pickupKm??'',n)+'</div>'+input('duration','Duração total até o desembarque (min)',b.status==='accepted'?'':b.duration??'',{type:'number',required:true,extra:'min="'+Math.max(1,minDuration(b))+'" step="1"'})+'<button type="button" class="btn secondary" data-action="calculate" data-id="'+b.id+'">Calcular com tarifas</button>'+input('fare','Serviço (R$)',b.fare??'',{...n,required:true})+input('pickupFee','Deslocamento (R$)',b.pickupFee??0,n)+input('waitFee','Espera / disposição (R$)',b.waitFee??0,n)+input('extraFee','Pedágios e outros (R$)',b.extraFee??0,n)+input('adjustment','Ajuste de valor (R$)',b.adjustment??0,{type:'number',extra:'step="0.01"'})+'<div class="kv-row"><span>Total do orçamento</span><strong class="total" id="quote-total">'+money(b.price??0)+'</strong></div><div class="callout">Confira as distâncias manualmente. A duração deve incluir toda a viagem, espera e retorno. O intervalo entre reservas será acrescentado na agenda.</div><button type="submit" class="btn gold">Salvar orçamento</button></form>'}
function adminDetail(b){const next={confirmed:['way','Iniciar deslocamento'],way:['arrived','Confirmar chegada'],arrived:['intrip','Iniciar viagem'],intrip:['completed','Finalizar viagem']};return '<button class="text-btn" data-action="back-trips">Voltar às reservas</button><div class="layout" style="margin-top:12px"><section class="panel"><div class="trip-top"><h2>'+esc(b.name||'Passageiro')+'</h2>'+status(b.status)+'</div>'+(b.phone?'<p>'+esc(b.phone)+'</p>':'')+bookingDetails(b)+'</section><aside class="panel"><h2>'+(b.status==='accepted'||b.status==='quoted'?'Preparar orçamento':'Acompanhamento')+'</h2>'+(!b.liveId&&(b.status==='accepted'||b.status==='quoted')?quoteForm(b):fareDetails(b))+(b.liveId?'<a class="btn secondary wide" href="/motorista/financeiro#'+esc(b.id)+'">'+(b.liveId?'Consultar pagamento real':'Cobrar pelo Asaas')+'</a>':'')+decisions(b)+(next[b.status]?'<button class="btn gold wide" style="margin-top:18px" data-action="advance" data-id="'+b.id+'" data-status="'+next[b.status][0]+'">'+next[b.status][1]+'</button>':'')+(!b.liveId&&['accepted','quoted','confirmed','way','arrived'].includes(b.status)?'<button class="btn danger wide" style="margin-top:14px" data-action="cancel" data-id="'+b.id+'">Cancelar reserva</button>':'')+paymentReceipt(b)+'</aside></div>'}
function formValues(form){return Object.fromEntries(new FormData(form).entries())}
function tripChange(e){const x=e.target;if(!x.name||!Object.hasOwn(draft,x.name))return;draft[x.name]=x.value;if(x.name==='type'){render();return}let summaryEl=document.getElementById('trip-summary');if(summaryEl)summaryEl.innerHTML=summary(draft);if(x.name==='date'){const rd=root.querySelector('[name="returnDate"]');if(rd)rd.min=x.value||today()}}
function quoteTotal(form){return ['fare','pickupFee','waitFee','extraFee','adjustment'].reduce((a,k)=>a+(Number(form.elements[k]?.value)||0),0)}
function captureDraft(){
  const trip=document.getElementById('trip-form');
  if(trip)Object.assign(draft,formValues(trip));
  const prefs=document.getElementById('trip-pref-form');
  if(prefs)draft.prefs=prefsFrom(prefs);
}
function tripError(){
  if(!String(draft.origin).trim()||!String(draft.destination).trim())return 'Informe a origem e o destino da viagem.';
  let start=dt(draft.date,draft.time);
  if(!Number.isFinite(start)||start<=Date.now())return 'Escolha uma data e um horário futuros.';
  if(draft.type==='round'){
    let end=dt(draft.returnDate,draft.returnTime);
    if(!Number.isFinite(end)||end<=start)return 'Informe um horário de retorno depois da ida.';
  }
  const min=minDuration(draft);
  if(!Number.isFinite(min)||min<1)return 'Confira a duração da viagem.';
  if(conflict(start,start+(min+Math.max(0,Number(db.settings.buffer)||0))*60000))return 'Esse horário está indisponível. Escolha outro.';
  return '';
}
function moveStep(next){
  captureDraft();
  step=next===2?2:1;render(true);
}
root.addEventListener('input',e=>{if(e.target.closest('#trip-form'))tripChange(e);if(e.target.closest('#quote-form'))e.target.closest('#quote-form').dataset.edited='1';if(e.target.closest('#quote-form'))document.getElementById('quote-total').textContent=money(quoteTotal(e.target.closest('#quote-form')));});
root.addEventListener('change',e=>{if(e.target.id==='agenda-date'&&/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)){agendaDate=e.target.value;render();return}if(e.target.closest('#trip-form')&&e.target.name==='type'&&draft.type!==e.target.value)tripChange(e)});
root.addEventListener('submit',e=>{e.preventDefault();if(syncing)return;let f=e.target, v=formValues(f);if(f.id==='trip-form'){Object.assign(draft,v);const error=tripError();if(error){notify(error);return}if(!String(draft.name||'').trim()){notify('Informe seu nome para solicitar o orçamento.');return}showConfirmation()}
else if(f.id==='trip-pref-form'){moveStep(1);notify('Preferências da viagem salvas.')}
else if(f.id==='confirm-form'){const error=tripError();if(error){closeConfirmation();step=1;render(true);notify(error);return}if(!String(draft.name||'').trim()){closeConfirmation();notify('Informe seu nome.');return}let booking={...structuredClone(draft),id:String(db.nextId++).padStart(4,'0'),status:'pending',createdAt:new Date().toISOString(),price:null,paid:false,refund:false};submittedDraft=structuredClone(draft);db.bookings.push(booking);save();draft=newDraft();step=1;page='trips';detailId=booking.id;render(true);notify('Solicitação registrada.')}
else if(f.id==='prefs-form'){db.preferences=prefsFrom(f);draft.prefs=structuredClone(db.preferences);save();render();notify('Preferências salvas.')}
else if(f.id==='profile-form'){db.profile={...db.profile,...v};draft.name=db.profile.name;draft.phone=db.profile.phone;save();notify('Dados salvos.')}
else if(f.id==='request-filter-form'){requestFilter=v.status;requestSearch=v.search;render();}
else if(f.id==='block-form'){let start=dt(v.date,v.time), end=dt(v.endDate,v.endTime);if(start<=Date.now()){notify('Escolha um horário futuro para o bloqueio.');return}if(!(end>start)){notify('O fim precisa ser depois do início.');return}if(conflict(start,end)){notify('Existe um bloqueio ou uma reserva nesse período.');return}db.blocks.push({...v,id:crypto.randomUUID()});agendaDate=v.date;save();render();notify('Horário bloqueado.')}
else if(f.id==='rates-form'){
  const previous=db.settings;
  db.settings={...previous,...v};
  const overlaps=db.bookings.filter(b=>heldStatuses.includes(b.status)).some(b=>{const r=activeInterval(b);return r&&r[1]>Date.now()&&conflict(r[0],r[1],b.id)});
  if(overlaps){db.settings=previous;notify('O novo intervalo conflita com uma reserva. Ajuste o valor.');return}
  save();notify('Tarifas salvas.')
}
else if(f.id==='items-form'){const split=s=>[...new Set(s.split('\n').map(x=>x.trim()).filter(Boolean))];db.settings.drinks=split(v.drinks);db.settings.snacks=split(v.snacks);save();notify('Itens atualizados.')}
else if(f.id==='quote-form'){let b=db.bookings.find(x=>x.id===f.dataset.id);if(!b||b.liveId||!['accepted','quoted'].includes(b.status))return;let price=quoteTotal(f);if(!Number.isFinite(price)||price<=0||price>1000000){notify('Informe um orçamento maior que zero.');return}const duration=Number(v.duration);if(dt(b.date,b.time)<=Date.now()){notify('O horário já passou.');return}if(!Number.isInteger(duration)||duration<minDuration(b)){notify('A duração deve incluir toda a viagem, espera ou retorno.');return}let range=activeInterval({...b,duration,durationMode:'total'});if(!range||conflict(range[0],range[1],b.id)){notify('A duração informada conflita com a agenda.');return}for(let k of ['tripKm','pickupKm','duration','fare','pickupFee','waitFee','extraFee','adjustment'])b[k]=Number(v[k])||0;cancelPendingPayment(b);b.durationMode='total';b.price=Math.round(price*100)/100;b.status='quoted';save();render();notify('Orçamento salvo.')}
});
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.nav){if(admin){location.assign('/');return}if(page==='reserve')captureDraft();page=b.dataset.nav;detailId=null;render(true);return}if(b.dataset.admin){adminPage=b.dataset.admin;detailId=null;render(true);return}let act=b.dataset.action, id=b.dataset.id, booking=db.bookings.find(x=>x.id===id);if(!act)return;
if(syncing)return;
switch(act){
case 'delete-profile':if(!admin)void deleteProfile();break;
case 'accept':
 if(booking?.status!=='pending')break;
 {const start=dt(booking.date,booking.time),duration=minDuration(booking);
 if(!(start>Date.now())||conflict(start,start+(duration+Number(db.settings.buffer||0))*60000,id)){notify('Horário passado ou indisponível. Confira a agenda.');break}
 booking.status='accepted';booking.duration=duration;booking.durationMode='total';detailId=id;save();render(true);notify('Solicitação aceita. Informe a duração e o valor.');}break;
case 'decline':
 if(booking?.status==='pending'&&confirm('Recusar a solicitação #'+id+' de '+booking.name+'?')){booking.status='declined';detailId=null;save();render(true);notify('Solicitação recusada.')}break;
case 'confirm-cancel':closeConfirmation();break;case 'go-step':moveStep(Number(b.dataset.step));break;case 'prev':moveStep(Math.max(1,step-1));break;case 'detail':detailId=id;render(true);break;case 'back-trips':detailId=null;render(true);break;case 'go-passenger':if(admin){location.assign('/');break;}page='reserve';detailId=null;render(true);break;case 'demo-card':db.profile.demoCard=true;save();render();notify('Cartão fictício adicionado.');break;case 'remove-card':db.profile.demoCard=false;save();render();break;case 'clear-local':if(confirm('Limpar todas as reservas, preferências e dados de teste deste navegador?')){db=structuredClone(DEFAULT);save();draft=newDraft();step=1;render(true);notify('Dados de teste limpos.')}break;
case 'agenda-today':agendaDate=today();render();break;
case 'agenda-day':agendaDate=b.dataset.date;render();break;
case 'agenda-prev':agendaDate=shiftDay(agendaDate,-7);render();break;
case 'agenda-next':agendaDate=shiftDay(agendaDate,7);render();break;
case 'agenda-detail':adminPage='requests';detailId=id;render(true);break;
case 'reset-filter':requestFilter='all';requestSearch='';render();break;
case 'unblock':db.blocks=db.blocks.filter(x=>x.id!==id);save();render();notify('Bloqueio removido.');break;
case 'calculate':{const f=document.getElementById('quote-form'),s=db.settings,v=formValues(f);if(s.min===''||s.km===''||s.pickup===''||(booking.type==='wait'&&s.wait==='')||(booking.type==='hourly'&&s.hour==='')){notify('Configure as tarifas antes de calcular.');break}if(v.tripKm===''||v.pickupKm===''){notify('Informe as distâncias conferidas.');break}const service=booking.type==='hourly'?Math.max(Number(s.min),Number(s.hour)*Number(booking.hours)):Math.max(Number(s.min),Number(v.tripKm)*Number(s.km));f.elements.fare.value=service.toFixed(2);f.elements.pickupFee.value=(Number(v.pickupKm)*Number(s.pickup)).toFixed(2);f.elements.waitFee.value=(booking.type==='wait'?Number(s.wait)*Number(booking.wait)/60:0).toFixed(2);document.getElementById('quote-total').textContent=money(quoteTotal(f));notify('Estimativa calculada. Confira antes de enviar.');break}
case 'open-payment':openPaymentDialog(booking,b.dataset.method);break;
case 'close-payment':closePaymentDialog();break;
case 'confirm-card-demo':{const error=validQuote(booking);if(error){closePaymentDialog();notify(error);break;}if(currentPayment(booking)?.status==='pending'){closePaymentDialog();notify('Existe uma cobrança pendente.');break;}db.profile.demoCard=true;const p=makeDemoPayment(booking,'card');recordList(booking).push(p);closePaymentDialog();completeDemoPayment(booking,p);break;}
case 'create-pix-demo':{const error=validQuote(booking);if(error){closePaymentDialog();notify(error);break;}if(currentPayment(booking)?.status==='pending'){closePaymentDialog();notify('Já existe um Pix de teste pendente.');break;}recordList(booking).push(makeDemoPayment(booking,'pix'));closePaymentDialog();save();render();notify('Cobrança Pix fictícia criada.');break;}
case 'confirm-pix-demo':if(booking&&currentPayment(booking)?.method==='pix')completeDemoPayment(booking,currentPayment(booking));break;
case 'change-payment':if(booking&&booking.status==='quoted'){cancelPendingPayment(booking);save();render();notify('Cobrança fictícia cancelada. Escolha outra forma.');}break;
case 'cancel':if(booking&&!booking.liveId&&['pending','accepted','quoted','confirmed','way','arrived'].includes(booking.status)&&confirm('Confirmar cancelamento desta reserva de teste?')){refundDemoPayment(booking);booking.status='cancelled';save();render();notify(booking.refund?'Cancelada. Reembolso integral simulado.':'Reserva cancelada.')}break;
case 'advance':{const allowed={confirmed:'way',way:'arrived',arrived:'intrip',intrip:'completed'};if(booking&&allowed[booking.status]===b.dataset.status){booking.status=b.dataset.status;save();render();notify(statuses[booking.status]);}break}}
});
root.innerHTML='<section class="panel empty"><h2>Volt Executivo</h2><p>Preparando suas reservas…</p></section>';void loadCloud();

setInterval(()=>{if(!document.hidden&&(admin&&adminPage==='requests'||!admin&&page==='trips'))loadCloud(true)},15000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(admin||page==='trips'))loadCloud(true)});

                              
function riderView(state      ,user       ,owner       ){
 const profile=state.riders?.[user] || (user===owner?state:null);
 return {bookings:state.bookings.filter((b      )=>(b.rider||owner)===user).map(({rider,...b}      )=>b),blocks:[],profile:profile?.profile||{name:"",email:"",phone:"",demoCard:false},preferences:profile?.preferences||{drinks:[],snacks:[],ambience:"Sem preferência",notes:""},nextId:state.nextId,settings:{drinks:state.settings.drinks,snacks:state.settings.snacks}};
}
const stamp=(date       ,time       )=>Date.parse(date+"T"+time+":00-03:00");
function interval(b      ,buffer=0){
 const start=stamp(b.date,b.time);
 const min=b.type==="round"?1+(stamp(b.returnDate,b.returnTime)-start)/60000:b.type==="hourly"?Number(b.hours)*60:b.type==="wait"?Number(b.wait)+1:1;
 const duration=Math.max(min,Number(b.duration||0));
 return [start,start+(duration+Number(buffer))*60000];
}
function available(s      ,b      ){
 const [start,end]=interval(b,s.settings.buffer);
 if(!(start>Date.now()&&end>start))return false;
 return !s.blocks.some((x      )=>start<stamp(x.endDate,x.endTime)&&end>stamp(x.date,x.time))&&!s.bookings.some((x      )=>{
 if(x.id===b.id||!["accepted","quoted","confirmed","way","arrived","intrip"].includes(x.status))return false;
 const [a,z]=interval(x,s.settings.buffer);return start<z&&end>a;
 });
}
function mergeRider(current      ,input      ,user       ,owner       ){
 const s=structuredClone(current);
 const own=riderView(s,user,owner).bookings;
 if(input.bookings.length<own.length||input.bookings.length>own.length+1)return null;
 for(let i=0;i<own.length;i++){
 const b=s.bookings.find((v      )=>v.id===own[i].id),n=input.bookings[i];
 if(n.id!==b.id)return null;
 if(b.liveId||["way","arrived","intrip","completed","declined","cancelled"].includes(b.status)){
 if(b.status!==n.status)return null;
 continue;
 }
 if(n.status==="cancelled"){
 b.status="cancelled";
 const p=b.payments?.at(-1);
 if(p?.status==="approved"){p.status="refunded";p.refundedAt=new Date().toISOString();p.refundAmountCents=p.amountCents;b.refund=true}
 else if(p?.status==="pending")p.status="cancelled";
 }else if(b.status==="quoted"&&["quoted","confirmed"].includes(n.status)){
 const p=n.payments?.at(-1);
 if(n.status==="confirmed"&&(!p||p.status!=="approved"||!available(s,b)))return null;
 if(p&&(!p.simulation||p.amountCents!==Math.round(b.price*100)))return null;
 b.payments=n.payments;b.status=n.status;b.paid=n.status==="confirmed";
 }else if(b.status!==n.status)return null;
 }
 if(input.bookings.length>own.length){
 const n=input.bookings.at(-1);
 if(n.id!==String(s.nextId).padStart(4,"0")||n.status!=="pending"||!n.name.trim()||!n.origin.trim()||!n.destination.trim()||!["one","round","wait","hourly"].includes(n.type)||!/^\d{4}-\d\d-\d\d$/.test(n.date)||!/^\d\d:\d\d$/.test(n.time))return null;
 if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(n.time)||!/^([1-4])$/.test(n.passengers)||!/^[0-4]$/.test(n.bags))return null;
 if(n.type==="round"&&!(stamp(n.returnDate,n.returnTime)>stamp(n.date,n.time)))return null;
 if(n.type==="hourly"&&![1,2,3,4,6,8,12].includes(Number(n.hours)))return null;
 if(n.type==="wait"&&![30,60,90,120,180,240,360].includes(Number(n.wait)))return null;
 if([n.name,n.origin,n.destination,n.notes,n.phone].some(v=>typeof v!=="string"||v.length>1000))return null;
 const b      ={rider:user,status:"pending",price:null,paid:false,refund:false,createdAt:new Date().toISOString()};
 for(const k of ["id","name","phone","type","origin","destination","date","time","returnDate","returnTime","wait","hours","passengers","bags","notes","prefs"])b[k]=n[k];
 if(!available(s,b)||s.bookings.length>=500)return null;
 s.bookings.push(b);s.nextId++;
 }
 s.riders={...s.riders,[user]:{profile:input.profile,preferences:input.preferences}};
 return s;
}
function removePilotProfile(current      ,user       ,owner       ){
 const own=riderView(current,user,owner).bookings;
 if(own.some((b      )=>b.liveId||!["completed","declined","cancelled"].includes(b.status)))return null;
 const next=structuredClone(current);
 next.bookings=next.bookings.filter((b      )=>(b.rider||owner)!==user);
 if(next.riders)delete next.riders[user];
 if(user===owner){
 next.profile={name:"",email:"",phone:"",demoCard:false};
 next.preferences={drinks:[],snacks:[],ambience:"Sem preferência",notes:""};
 }
 return next;
}

async function localCall(opts){
 const key='volt-piloto1',owner='demo',record=JSON.parse(localStorage.getItem(key)||'null')||{revision:0,state:structuredClone(DEFAULT)};
 const reply=(v,status=200)=>new Response(JSON.stringify(v),{status,headers:{'Content-Type':'application/json'}});
 if(opts.method!=='PUT')return reply({revision:record.revision,state:admin?record.state:riderView(record.state,owner,owner)});
 const incoming=JSON.parse(opts.body);
 if(incoming.revision!==record.revision)return reply({error:'Atualize a tela.'},409);
 const state=opts.headers['X-Volt-Operation']==='delete-profile'?removePilotProfile(record.state,owner,owner):admin?incoming.state:mergeRider(record.state,incoming.state,owner,owner);
 if(!state)return reply({error:'Confira as viagens em aberto e os horários indisponíveis.'},409);
 localStorage.setItem(key,JSON.stringify({revision:record.revision+1,state}));
 return reply({revision:record.revision+1});
}
