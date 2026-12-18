import assert from 'node:assert/strict';
import test from 'node:test';
import {authorizeDriver} from '../lib/volt-access.ts';
const request=(id,email)=>new Request('https://example.test/motorista',{headers:{...(id?{'oai-authenticated-user-id':id}:{}),...(email?{'oai-authenticated-user-email':email}:{})}});
function bindings(){
  let pinnedId=null;
  return {
    VOLT_DRIVER_EMAIL:'owner@example.test',
    DB:{prepare(sql){return {bind(...args){return {
      async first(){assert.match(sql,/SELECT user_id/);return pinnedId?{user_id:pinnedId}:null},
      async run(){assert.match(sql,/INSERT OR IGNORE/);if(!pinnedId)pinnedId=args[1];return {success:true}}
    }}}}}
  };
}
test('unauthenticated or unauthorized visitors cannot reach driver or claim access',async()=>{
  const env=bindings();
  assert.deepEqual(await authorizeDriver(request(null,null),env),{ok:false,status:401});
  assert.deepEqual(await authorizeDriver(request('guest','someone@example.test'),env),{ok:false,status:403});
  assert.deepEqual(await authorizeDriver(request('owner','owner@example.test'),env),{ok:true,userId:'owner'});
});
test('driver access is pinned to stable authenticated ID',async()=>{
  const env=bindings();
  await authorizeDriver(request('owner','owner@example.test'),env);
  assert.deepEqual(await authorizeDriver(request('other','owner@example.test'),env),{ok:false,status:403});
  assert.deepEqual(await authorizeDriver(request('owner','someone@example.test'),env),{ok:false,status:403});
  assert.deepEqual(await authorizeDriver(request('owner','owner@example.test'),env),{ok:true,userId:'owner'});
});
test('missing config or storage fails closed',async()=>{
  assert.deepEqual(await authorizeDriver(request('owner','owner@example.test'),{}),{ok:false,status:503});
  assert.deepEqual(await authorizeDriver(request('owner','owner@example.test'),{VOLT_DRIVER_EMAIL:'owner@example.test',DB:{prepare(){throw Error('unavailable')}}}),{ok:false,status:503});
});
