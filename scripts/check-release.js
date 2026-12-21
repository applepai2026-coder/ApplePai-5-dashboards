import {paymentMode} from '../server/paymentMode.js'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=process.argv[2]||'dist'
const read=file=>readFileSync(join(root,file),'utf8')
const worker=read('sw.js')
const entry=worker.match(/\/\/ Release (assets\/[^\s]+\.js)/)?.[1]
assert(entry&&read('index.html').includes(entry),'Missing release identifier')
assert(worker.includes('apply-update')&&read('offline.html').includes('<html'),'PWA fallback missing')
assert(read('crm-preview/app/index.html').includes('salon-preview'),'CRM build missing')
if(process.env.APPLEPAI_CHECKOUT_ENABLED==='true')assert.notEqual(paymentMode(),'disabled','Unsafe or incomplete checkout configuration')
const secrets=['RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','DATABASE_URL','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','CLOUDINARY_URL','APPLEPAI_VAULT_KEY']
  .map(k=>process.env[k]).filter(v=>v?.length>=16)
if(process.env.VERCEL_ENV==='production'){
  for(const name of ['DATABASE_URL','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','CLOUDINARY_URL','APPLEPAI_VAULT_KEY'])
    assert(process.env[name]?.trim(),'Missing production setting '+name)
  assert(process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY,'Missing server-side auth key')
  assert.equal(Buffer.from(process.env.APPLEPAI_VAULT_KEY,'base64').length,32,'Vault requires a 32-byte key')
}
for(const file of readdirSync(root,{recursive:true})){
  assert(!/(^|[\\/])\.env|\.map$|\.pem$|\.sql$/i.test(file),'Unexpected private artifact in build')
  if(!/\.(html|js|json|css|webmanifest)$/i.test(file))continue
  const content=read(file)
  if(secrets.some(secret=>content.includes(secret)))throw Error('Server configuration found in browser output')
}
console.log('Release assets and configuration passed')
