import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {paymentMode} from '../server/paymentMode.js'
import {signedEvent} from '../server/paymentEvents.js'

const ref='abcdefghijklmnopqrst'
const config={VERCEL_ENV:'preview',APPLEPAI_PAYMENT_MODE:'test',APPLEPAI_CHECKOUT_ENABLED:'true',
  RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'fixture',RAZORPAY_WEBHOOK_SECRET:'fixture',
  APPLEPAI_TEST_PROJECT:ref,VITE_SUPABASE_URL:'https://'+ref+'.supabase.co',
  DATABASE_URL:'postgres://postgres.'+ref+'@example.pooler.supabase.com/postgres'}
test('Mode, deployment, Auth and database must agree',()=>{
  assert.equal(paymentMode(config),'test')
  const live={...config,APPLEPAI_TEST_PROJECT:undefined,VERCEL_ENV:'production',RAZORPAY_KEY_ID:'rzp_live_fixture',APPLEPAI_PAYMENT_MODE:'live'}
  assert.equal(paymentMode(live),'live')
  const id='puyfjygtbjabibkrjody'
  const stage={...config,VERCEL_ENV:'production',VERCEL_PROJECT_ID:'prj_IkJqRAuGaSk724DdIE6AkLAg9Rc6',
    APPLEPAI_TEST_PROJECT:id,VITE_SUPABASE_URL:'https://'+id+'.supabase.co',DATABASE_URL:'postgres://postgres@db.'+id+'.supabase.co/postgres'}
  assert.equal(paymentMode(stage),'test')
  assert.equal(paymentMode({...stage,VERCEL_PROJECT_ID:'applepai2026.vercel.app'}),'disabled')
  assert.equal(paymentMode({...stage,RAZORPAY_KEY_ID:live.RAZORPAY_KEY_ID,APPLEPAI_PAYMENT_MODE:'live'}),'disabled')
  for(const change of [{VERCEL_ENV:'production'},{APPLEPAI_PAYMENT_MODE:'disabled'},{APPLEPAI_CHECKOUT_ENABLED:'false'},
    {RAZORPAY_KEY_ID:live.RAZORPAY_KEY_ID},{RAZORPAY_KEY_SECRET:''},{RAZORPAY_WEBHOOK_SECRET:''},
    {DATABASE_URL:'memory:checkout'},{DATABASE_URL:'postgres://postgres@localhost'},{VITE_SUPABASE_URL:''},
    {APPLEPAI_TEST_PROJECT:'ztxacdiqmmihcjeawkwi'}])assert.equal(paymentMode({...config,...change}),'disabled')
  assert.equal(paymentMode({...live,VERCEL_ENV:'preview'}),'disabled')
})
test('Only signed raw event payloads produce payment actions',()=>{
 const secret='unit-secret'
 const payload={payment:{entity:{id:'pay_A',order_id:'order_A'}},refund:{entity:{payment_id:'pay_A',id:'rfnd_1'}},dispute:{entity:{payment_id:'pay_A',id:'disp_1'}}}
 for(const event of ['payment.failed','payment.captured','order.paid','refund.created','refund.processed','payment.dispute.created']){
   const raw=Buffer.from(JSON.stringify({event,payload}))
   const sig=createHmac('sha256',secret).update(raw).digest('hex')
   assert.equal(signedEvent(raw,sig,secret).event,event)
   assert.throws(()=>signedEvent(Buffer.concat([raw,Buffer.from(' ')]),sig,secret),{status:403})
 }
})
