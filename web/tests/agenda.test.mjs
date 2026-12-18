import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const source=fs.readFileSync(new URL('../public/app.js',import.meta.url),'utf8');
const ctx=vm.createContext({console,structuredClone,Date,Intl,setTimeout,clearTimeout,
  document:{body:{dataset:{mode:'passenger'}},getElementById:()=>({addEventListener(){}}),addEventListener(){}},
  window:{addEventListener(){}},
  localStorage:{getItem:()=>null},navigator:{},location:{protocol:'http:'}
});
vm.runInContext(source.slice(0,source.indexOf("root.innerHTML='<section class=")),ctx);
const evaluate=code=>vm.runInContext(code,ctx);
test('time uses São Paulo rather than device timezone',()=>{
  assert.equal(evaluate("dt('2030-01-07','09:00')"),Date.parse('2030-01-07T12:00:00Z'));
  assert.equal(evaluate("localDate(Date.parse('2030-01-07T02:00:00Z'))"),'2030-01-06');
});
test('minimum duration and return are respected; legacy intervals are preserved',()=>{
  assert.equal(evaluate("minDuration({type:'round',date:'2030-01-07',time:'09:00',returnDate:'2030-01-07',returnTime:'13:00'})"),241);
  assert.equal(evaluate("minDuration({type:'hourly',hours:'3'})"),180);
  assert.equal(evaluate("minDuration({type:'wait',wait:'60'})"),61);
  const trip={type:'round',date:'2030-01-07',time:'09:00',returnDate:'2030-01-07',returnTime:'13:00',duration:300};
  assert.equal(evaluate("activeInterval("+JSON.stringify({...trip,durationMode:'total'})+")[1]"),Date.parse('2030-01-07T17:30:00Z'));
  assert.equal(evaluate("activeInterval("+JSON.stringify(trip)+")[1]"),Date.parse('2030-01-07T21:30:00Z'));
});
test('daily agenda includes blocks and overnight bookings but pending requests do not hold time',()=>{
  evaluate(`db.bookings=[{id:'1',type:'one',origin:'A',destination:'B',name:'Teste',status:'confirmed',date:'2030-01-07',time:'23:00',duration:120},{id:'2',type:'one',status:'pending',date:'2030-01-08',time:'12:00'}];db.blocks=[{id:'1',date:'2030-01-08',time:'10:00',endDate:'2030-01-08',endTime:'11:00'}]`);
  assert.equal(evaluate("agendaEntries('2030-01-08').length"),3);
  assert.equal(evaluate("conflict(dt('2030-01-08','01:15'),dt('2030-01-08','01:20'))"),true);
  assert.equal(evaluate("conflict(dt('2030-01-08','01:30'),dt('2030-01-08','01:40'))"),false);
  assert.equal(evaluate("conflict(dt('2030-01-08','10:30'),dt('2030-01-08','11:30'))"),true);
  assert.equal(evaluate("conflict(dt('2030-01-08','12:00'),dt('2030-01-08','13:00'))"),false);
  assert.match(evaluate("agendaDate='2030-01-08';agendaView()"),/Compromissos do dia/);
  assert.match(evaluate("agendaView()"),/A → B/);
});
test('driver list accepts filters',()=>{
  evaluate("requestFilter='pending';requestSearch=''");
  assert.match(evaluate('adminRequests()'),/Aguardando motorista/);
  evaluate("requestFilter='confirmed';requestSearch='Teste'");
  assert.match(evaluate('adminRequests()'),/A → B/);
  evaluate("requestSearch='not-found'");
  assert.match(evaluate('adminRequests()'),/Nenhuma reserva encontrada/);
});
test('origin and destination are free-form, with no region selector',()=>{
  evaluate("draft=newDraft();draft.origin='Porto Alegre, RS';draft.destination='Florianópolis, SC'");
  assert.equal(evaluate("Object.hasOwn(draft,'region')"),false);
  assert.doesNotMatch(evaluate('tripForm()'),/name="region"|Região de atendimento/);
  assert.match(evaluate('tripForm()'),/Florianópolis, SC/);
  assert.doesNotMatch(evaluate("bookingDetails({...draft,id:'42',region:'Antiga região'})"),/Antiga região|>Região</);
});
