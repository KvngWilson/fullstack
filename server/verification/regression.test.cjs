const { test } = require('node:test');
const assert = require('node:assert/strict');
const { validateStep, sanitizePayloads, publicOnboarding } = require('../domain/vendor/policies/onboardingPayload');
const { processSuccessfulOrderPayment, withTransaction } = require('../domain/payment/services/payment.workflow');
const easyship = require('../infrastructure/shipping/easyshipClient');
test('payment onboarding rejects raw banking details', () => {
  assert.throws(()=>validateStep('payment',{accountNumber:'12345678'}));
  assert.throws(()=>validateStep('payment',{routingNumber:'12345678'}));
  assert.deepEqual(validateStep('payment',{}),{});
});
test('required steps cannot be completed with empty payload or false acceptance',()=>{
  assert.throws(()=>validateStep('profile',{}));
  assert.throws(()=>validateStep('training',{completedTraining:false,launchChecklistOwner:'Owner'}));
  assert.deepEqual(validateStep('training',{completedTraining:true,launchChecklistOwner:' Owner '}),{completedTraining:true,launchChecklistOwner:'Owner'});
});
test('legacy arbitrary fields and sensitive response fields are removed',()=>{
  assert.deepEqual(sanitizePayloads({payment:{accountNumber:'123'},profile:{storeName:'Store',raw:'x'},extra:{a:1}}),{profile:{storeName:'Store'}});
  const result=publicOnboarding({onboarding_token:'secret',payout_provider_reference:'secret',bank_account_last4:'1234',step_payloads:{payment:{routingNumber:'123'}}});
  assert.deepEqual(result,{step_payloads:{}});
});
test('settlement does not decrement already reserved stock and ignores duplicate success',async()=>{
  let calls=[]; const client={query:async(sql,args)=>{calls.push([sql,args]);return {rows:[{status:'pending',payment_status:'pending'}]};}};
  await processSuccessfulOrderPayment(client,7);
  assert.equal(calls.length,2); assert.match(calls[0][0],/FOR UPDATE/); assert.match(calls[1][0],/payment_status='succeeded'/); assert.ok(!calls.some(([sql])=>sql.includes('product_variants')));
  calls=[]; await processSuccessfulOrderPayment({query:async sql=>{calls.push(sql);return {rows:[{status:'paid',payment_status:'succeeded'}]};}},7);assert.equal(calls.length,1);
});
test('cancelled order payment requires reconciliation',async()=>{
  await assert.rejects(processSuccessfulOrderPayment({query:async()=>({rows:[{status:'cancelled',payment_status:'pending'}]})},7),/reconciliation/);
});
test('transaction rolls back and releases on failure',async()=>{
  const calls=[]; const client={query:async sql=>calls.push(sql),release:()=>calls.push('release')};
  await assert.rejects(withTransaction({connect:async()=>client},async()=>{throw Error('fail');}));assert.deepEqual(calls,['BEGIN','ROLLBACK','release']);
});
test('Easyship credentials are isolated per request',async()=>{
  const previous=global.fetch;const oldBase=process.env.EASYSHIP_API_BASE_URL;const oldPath=process.env.EASYSHIP_RATES_PATH;
  process.env.EASYSHIP_API_BASE_URL='https://example.invalid/api';process.env.EASYSHIP_RATES_PATH='rates';const headers=[];
  global.fetch=async(url,opts)=>{headers.push(opts.headers.Authorization);return {ok:true,json:async()=>({rates:[]})};};
  try { await Promise.all([easyship.rates_request({},'vendor-a'),easyship.rates_request({},'vendor-b')]);assert.deepEqual(headers,['Bearer vendor-a','Bearer vendor-b']); }
  finally {global.fetch=previous;if(oldBase===undefined)delete process.env.EASYSHIP_API_BASE_URL;else process.env.EASYSHIP_API_BASE_URL=oldBase;if(oldPath===undefined)delete process.env.EASYSHIP_RATES_PATH;else process.env.EASYSHIP_RATES_PATH=oldPath;}
});
