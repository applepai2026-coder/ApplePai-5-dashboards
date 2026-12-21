// Explicit operator-only smoke test. Never run in CI or provision dashboard access.
import {createClient} from '@supabase/supabase-js'
import postgres from 'postgres'
import {randomUUID,randomBytes} from 'node:crypto'
import assert from 'node:assert/strict'
import {serviceAuth} from '../server/access.js'
import {images} from '../server/preview.js'
import {businessAsset} from '../server/businessAsset.js'
import {enabled} from '../server/checkout.js'
import {buildPractice} from './practiceData.js'
import {scope,members} from '../server/domain.js'

const env=process.env
assert(process.argv[2]==='--temporary'&&!env.CI&&!enabled())
assert.equal(env.VITE_SUPABASE_URL,'https://ztxacdiqmmihcjeawkwi.supabase.co')
assert(new URL(env.DATABASE_URL).username.endsWith('.ztxacdiqmmihcjeawkwi'))
const run=randomUUID()
const sql=postgres(env.DATABASE_URL,{prepare:false,ssl:'require',max:1,connect_timeout:12,onnotice:()=>{}})
const admin=serviceAuth()
const accounts=[]
const roles=['Admin','Distributor','Partner','Developer']
const cloud=images()
const assetId='verify-'+run
let uploading=false
let stage='start'
try{
 stage='temporary accounts'
 for(const role of roles){
   const email='verify-'+run+'-'+role.toLowerCase()+'@example.invalid'
   const password=randomBytes(24).toString('base64url')
   const result=await admin.createUser({email,password,email_confirm:true,app_metadata:{verification_run:run}})
   if(result.error)throw result.error
   accounts.push({id:result.data.user.id,role,password,email})
 }
 stage='concurrent authentication'
 const signed=await Promise.allSettled(accounts.map(async({email,password,id})=>{
   const client=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
   const {data,error}=await client.auth.signInWithPassword({email,password})
   if(error)throw error
   assert.equal(data.user.id,id)
   assert.equal((await client.auth.getUser()).data.user.id,id)
   await client.auth.signOut({scope:'local'})
 }))
 for(const result of signed)if(result.status==='rejected')throw result.reason
 console.log('Four isolated Auth sessions verified')
 stage='snapshot and temporary records'
 await sql.begin(async tx=>{
   const [point]=await tx`select applepai_ops.stage_recovery(max(day))>0 as restored from applepai_ops.recovery_points`
   assert(point.restored)
   await tx`create temp table launch_fixture(id uuid primary key, role text, records jsonb) on commit drop`
   const {db}=buildPractice({Distributor:'dist',Partner:'rep',Developer:'dev'})
   for(const {role,id} of accounts){
     const me=members(db).find(m=>m.role===role)
     await tx`insert into launch_fixture values(${id},${role},${tx.json(scope(db,me,{}))})`
   }
   const [counts]=await tx`select count(*)::int n,count(i.member_id)::int linked from launch_fixture f left join applepai_ops.identities i on i.user_id=f.id`
   assert.equal(counts.n,4);assert.equal(counts.linked,0)
 })
 console.log('Isolated fixture and staged restoration passed')
 stage='private media upload'
 const bytes=Buffer.from('ApplePai verification '+run)
 uploading=true
 const asset=await cloud.uploader.upload('data:text/plain;base64,'+bytes.toString('base64'),{public_id:assetId+'.txt',resource_type:'raw',type:'authenticated',asset_folder:'applepai/business/projects',overwrite:false,timeout:25000})
 const parsed=businessAsset(asset.secure_url,'edrhskoy')
 assert.equal(parsed?.id,assetId)
 stage='private download'
 const link=cloud.utils.private_download_url(assetId+'.txt','',{resource_type:'raw',type:'authenticated',attachment:true,expires_at:Math.floor(Date.now()/1000)+60})
 const result=await fetch(link,{signal:AbortSignal.timeout(20000)})
 assert(result.ok&&bytes.equals(Buffer.from(await result.arrayBuffer())))
 console.log('Private authenticated download matched uploaded bytes')
}catch(e){console.error('Verification failed',stage,e.code||e.name,e.status||e.http_code||'');process.exitCode=1}
finally{
 const cleanup=await Promise.allSettled(accounts.map(async({id,email})=>{
   const {data}=await admin.getUserById(id)
   assert(data.user?.app_metadata.verification_run===run&&data.user.email===email)
   const result=await admin.deleteUser(id)
   assert(!result.error)
 }))
 if(cleanup.some(r=>r.status==='rejected')){console.error('Check Auth cleanup for verification run',run);process.exitCode=1}
 else console.log('Temporary accounts deleted:',accounts.length)
 if(uploading){
   try{
     const removal=await cloud.uploader.destroy(assetId+'.txt',{resource_type:'raw',type:'authenticated',invalidate:true})
     assert(['ok','not found'].includes(removal.result))
     console.log('Test file removed')
   }catch{console.error('Check media cleanup',assetId);process.exitCode=1}
 }
 await sql.end()
}
