// The production owner simulator is separate from the business checkout.
const productionId='prj_uKCtd435qhyx7LWW2FIRHuRg2llN'
export function ownerSimulator(env=process.env) {
  return env.VERCEL_ENV==='production' && env.VERCEL_PROJECT_ID===productionId &&
    env.VITE_SUPABASE_URL==='https://ztxacdiqmmihcjeawkwi.supabase.co'
}
export function paymentMode(env=process.env) {
  if(env.VERCEL_PROJECT_ID===productionId || env.VITE_SUPABASE_URL==='https://ztxacdiqmmihcjeawkwi.supabase.co')return 'disabled'
  const mode=env.APPLEPAI_PAYMENT_MODE
  if(env.APPLEPAI_CHECKOUT_ENABLED!=='true'||!env.RAZORPAY_KEY_SECRET?.trim()||!env.RAZORPAY_WEBHOOK_SECRET?.trim())return 'disabled'
  // The isolated staging project needs a stable public URL for test webhooks.
  const staging=env.VERCEL_PROJECT_ID==='prj_IkJqRAuGaSk724DdIE6AkLAg9Rc6' &&
    env.APPLEPAI_TEST_PROJECT==='puyfjygtbjabibkrjody'
  if(mode==='live' && (env.APPLEPAI_TEST_PROJECT || env.VERCEL_PROJECT_ID==='prj_IkJqRAuGaSk724DdIE6AkLAg9Rc6' || env.VITE_SUPABASE_URL==='https://puyfjygtbjabibkrjody.supabase.co'))return 'disabled'
  if(mode==='live'&&env.VERCEL_ENV==='production'&&/^rzp_live_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID))return 'live'
  if(mode!=='test'||(env.VERCEL_ENV==='production'&&!staging)||!/^rzp_test_[a-zA-Z0-9]+$/.test(env.RAZORPAY_KEY_ID))return 'disabled'
  if(!env.VERCEL&&!env.VERCEL_ENV&&env.DATABASE_URL==='memory:checkout'&&!env.VITE_SUPABASE_URL)return 'test'
  const ref=env.APPLEPAI_TEST_PROJECT
  if(!/^[a-z]{20}$/.test(ref||'')||ref==='ztxacdiqmmihcjeawkwi'||env.VITE_SUPABASE_URL!=='https://'+ref+'.supabase.co')return 'disabled'
  try{
    const db=new URL(env.DATABASE_URL)
    if(['postgres:','postgresql:'].includes(db.protocol)&&
       ((db.username==='postgres.'+ref&&db.hostname.endsWith('.pooler.supabase.com'))||
        db.hostname==='db.'+ref+'.supabase.co'))return 'test'
  }catch{}
  return 'disabled'
}
