import {snapshotPage} from '../server/snapshot.js'
import {practiceAction} from '../server/practice.js'
import {claimExpense} from '../server/finance.js'
import {businessAsset} from '../server/businessAsset.js'
import {projectAction,handover,bugAction} from '../server/projects.js'
import {workflowEvents} from '../server/ownerUpdates.js'
import {sellerPortal,provisionOwners} from '../server/ownerPortal.js'
import {shareLink,enabled} from '../server/checkout.js'
import {vault} from '../server/vault.js'
import {applyChanges,checkProjectRevision} from '../server/changes.js'
import {summary,purge} from '../server/preview.js'
import postgres from 'postgres'
import {createClient} from '@supabase/supabase-js'
import {v2 as cloudinary} from 'cloudinary'
import {randomUUID} from 'node:crypto'
import {assemble,scope,merge,check} from '../server/domain.js'

import {guardSensitiveAction,managedMember,issuePassword,changePassword} from '../server/access.js'
import {loginAlias} from '../src/features/mobile.js'
import {sessionState,recordAccess,recordSignIn,accountInfo,accessHistory,accessChanges} from '../server/security.js'
import {readRecords,readWorkspace,sync} from '../server/records.js'
import {writeKey,receipt,acknowledge} from '../server/receipts.js'
let pool
const env=process.env
const folders={Admin:'expenses payouts projects',Partner:'visits quotes expenses',Developer:'projects expenses',Distributor:'expenses'}
function validate(value){
  if(typeof value==='string')check(value.length<=16000&&!/data:[^,]{0,128},|blob:https?:|[A-Za-z0-9+/]{512}/i.test(value))
  if(value&&typeof value==='object')for(const [key,item] of Object.entries(value)){
    check(!['__proto__','constructor','prototype','password','secret','token'].includes(key))
    validate(item)
  }
}
function mediaIds(value,set=new Set()){
  if(value&&typeof value==='object'){
    if(value.mediaId)set.add(value.mediaId)
    for(const item of Object.values(value))mediaIds(item,set)
  }
  return set
}
export default async function business(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const send=(status,value)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value))}
  try{
    check(req.method==='POST',405)
    const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    check(token,401)
    check(/^postgres(ql)?:\/\//.test(env.DATABASE_URL)&&env.VITE_SUPABASE_URL&&env.VITE_SUPABASE_PUBLISHABLE_KEY,503)
    const auth=createClient(env.VITE_SUPABASE_URL,env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}})
    const {data:{user},error}=await auth.auth.getUser(token)
    check(!error&&user?.email_confirmed_at&&user.email&&!user.is_anonymous,401)
    const body=req.body
    check(body&&typeof body==='object',400)
    pool??=postgres(env.DATABASE_URL,{prepare:false,ssl:'require',max:2,idle_timeout:10})
    const reading=body.op==='load'&&!body.start
    const shared=['operations','load','download','previewUsage','accountInfo','accessHistory'].includes(body.op)
    const mode=shared?'isolation level repeatable read '+(body.op==='load'&&body.start?'read write':'read only'):'read write'
    const result=await pool.begin(mode,async sql=>{
      // Writes with cross-record invariants serialize. File uploads only
      // serialize retries of the same upload, never unrelated payments.
      const exclusive=!shared&&body.op!=='upload'
      const [{revision}]=await sql`select revision from applepai_ops.workspace where singleton ${exclusive?sql`for update`:sql``}`
      const [identity]=await sql`select r.kind,r.body from applepai_ops.identities i
        join applepai_ops.records r on r.id=i.member_id and r.kind in ('users','partners')
        where i.user_id=${user.id}`
      const me=identity?.kind==='partners'?{...identity.body,role:'Partner'}:identity?.body
      check(me?.status==='Active'&&me.role===body.role&&user.email===loginAlias(me.phone),403)
      // getUser above verifies the token. Compare its issuance version with current Auth metadata.
      const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url'))
      check(user.app_metadata.applepai_member===me.id&&user.app_metadata.password_version&&
        claims.app_metadata?.password_version===user.app_metadata.password_version,401)
      const step=await sessionState(sql,user,claims,me)
      if(step!=='ready'&&body.op==='load')return step==='password'?{changeRequired:true}:{mfa:step}
      check(step==='ready'||(step==='password'&&body.op==='changePassword'),403)
      let version=Number(revision)
      if(reading&&!body.inspectId&&body.revision===version&&!body.offset)return {unchanged:true}
      const expense=body.op==='expense'
      const bug=body.op==='bug'
      const workflow=body.op==='project'||expense||bug
      if(workflow){validate(body);check(bug?['Admin','Developer'].includes(me.role):expense?me.role!=='Admin':['Admin','Distributor','Partner'].includes(me.role),403)}
      const key=writeKey(user.id,body)
      if(key&&body.op==='upload')
        await sql`select pg_advisory_xact_lock(hashtextextended(${user.id+key.id},0))`
      const replay=await receipt(sql,key)
      if(replay&&body.op==='upload')return {mediaId:replay.media_id}
      if(body.op==='operations'){
        check(me.role==='Admin',403)
        const [backup]=await sql`select max(captured) as latest,count(*)::int as points from applepai_ops.recovery_points`
        const jobs=await sql`select j.jobname as name,j.active,last.status,last.start_time as checked
          from cron.job j left join lateral (select status,start_time from cron.job_run_details
          where jobid=j.jobid order by runid desc limit 1) last on true
          where j.jobname in ('applepai-monitor','applepai-business-backup','applepai-business-dispatch','applepai-preview-cleanup') order by j.jobname`
        return {backup,jobs}
      }
      const practice=body.practice===true
      if(practice && !['load','project','bug','save'].includes(body.op))check(false,403)
      const canPractice=(practice||['save','project','expense','load','bug'].includes(body.op))&&['Developer','Partner','Distributor'].includes(me.role) &&
        !!(await sql`select 1 from applepai_ops.practice where name='dashboard-tests' and members->>${me.role}::text=${me.id}`).length
      if(practice)check(canPractice,403)
      if(body.op==='load'&&body.start){
        await recordSignIn(sql,me.id,claims.session_id)
      }
      if(practice){
        const [test]=await sql`select state from applepai_ops.practice where name='dashboard-tests'`
        const writing=body.op!=='load'&&!replay
        if(writing){
          validate(body)
          check(key,400)
          check(version===body.revision,409)
        }
        const data=practiceAction(test.state,me,writing?body:{op:'load'})
        if(writing){
          check(JSON.stringify(test.state).length<1500000)
          await sql`update applepai_ops.practice set state=${sql.json(test.state)},updated_at=now() where name='dashboard-tests'`
          await acknowledge(sql,key,version+1)
          await log('Test dashboard · '+body.op)
        }
        return {revision:version,me,data,practice:true,canPractice,checkoutEnabled:false}
      }
      const needsView=['load','save','inspect','download','project','expense','link','owner','bug'].includes(body.op)
      const prefs=needsView?(await sql`select preferences from applepai_ops.workspace where singleton`)[0].preferences:{}
      const full=(body.op==='save'||body.op==='owner'||workflow)&&!replay
      const directory=['accountInfo','endSessions','reset','inspect'].includes(body.op)||(body.op==='load'&&!!body.inspectId)
      const rows=full?await readWorkspace(sql)
        :directory?await sql`select * from applepai_ops.records where kind in ('users','partners','teams') order by position,id`
        :needsView?await readRecords(sql,me):[]
      let db=assemble(rows,prefs)
      const currentView=async actor=>scope(assemble(await readRecords(sql,actor),prefs),actor,prefs)
      if(replay)return {revision:version,me,canPractice,checkoutEnabled:enabled(),data:scope(db,me,prefs),replayed:true}
      async function log(action){
        version++
        await sql`update applepai_ops.workspace set revision=${version} where singleton`
        await sql`insert into applepai_ops.audit(revision,actor,action) values(${version},${user.id},${action})`
      }
      if(body.op==='owner')return sellerPortal(sql,me,body,structuredClone(db),rows,log)
      if(body.op==='link')return shareLink(sql,scope(db,me,prefs),me,body.id)
      if(body.op==='accessHistory')return accessHistory(sql,me,body.before)
      if(body.op==='vault'){
        if(['read','write'].includes(body.action))await guardSensitiveAction(sql,claims.session_id,me.id,'vault')
        return vault(sql,{...me,userId:user.id},body,log)
      }
      if(body.op==='vaultRequests'){
        check(me.role==='Admin',403)
        const entries=await sql`select project,changed,requested from applepai_ops.project_vault`
        return {entries,requests:entries.filter(e=>e.requested)}
      }
      if(body.op==='changePassword'){
        if(step==='ready')await guardSensitiveAction(sql,claims.session_id,me.id,'changePassword')
        await changePassword(user,body.password)
        await recordAccess(sql,me.id,me.id,'Password changed',true)
        await log('Password changed')
        return {changed:true}
      }
      if(['accountInfo','endSessions'].includes(body.op)){
        const target=body.target===me.id?me:managedMember(db,me,body.target)
        if(body.op==='accountInfo')return accountInfo(sql,target,me)
        await recordAccess(sql,me.id,target.id,'Signed out all devices',true)
        await log('Ended dashboard sessions for '+target.id)
        return {ended:true}
      }
      if(['previewUsage','purgePreview'].includes(body.op)){
        check(me.role==='Admin',403)
        let done=true
        if(body.op==='purgePreview'){
          done=await purge(sql,body.month)
          await log('CRM Preview cleanup '+body.month+(done?' complete':' batch'))
        }
        return {done,months:await summary(sql)}
      }
      if(['reset','inspect'].includes(body.op)){
        const target=managedMember(db,me,body.target)
        if(body.op==='reset'){
          check(body.revision===version,409)
          await guardSensitiveAction(sql,claims.session_id,me.id,'reset',target.id)
          const temporary=await issuePassword(sql,db,target)
          await recordAccess(sql,me.id,target.id,'Temporary password issued',true)
          await log('Reset password for '+target.id)
          return {temporary,revision:version}
        }
        await recordAccess(sql,me.id,target.id,'Opened read-only preview')
        await log('Viewed dashboard of '+target.id)
        return {inspection:{me:target,data:await currentView(target)}}
      }
      if(body.op==='load'&&body.inspectId){
        let inspection=null
        try{
          const target=managedMember(db,me,body.inspectId)
          inspection={me:target,data:await currentView(target)}
        }catch(e){if(e.status!==403)throw e}
        return {revision:version,me,checkoutEnabled:enabled(),data:await currentView(me),inspection}
      }
      const view=needsView?scope(db,me,prefs):null
      if(body.op==='upload'||body.op==='download'){
        check(env.CLOUDINARY_URL,503)
        const url=new URL(env.CLOUDINARY_URL)
        check(url.hostname==='edrhskoy',503)
        cloudinary.config({cloud_name:url.hostname,api_key:decodeURIComponent(url.username),api_secret:decodeURIComponent(url.password),secure:true})
        if(body.op==='download'){
          check(mediaIds(view).has(body.mediaId),403)
          const [row]=await sql`select url from applepai_ops.media where id=${body.mediaId}`
          check(row,404)
          const asset=businessAsset(row.url,url.hostname)
          check(asset,404)
          const {type,id,format}=asset
          return {url:cloudinary.utils.private_download_url(type==='raw'?id+'.'+format:id,type==='raw'?'':format,{resource_type:type,type:'authenticated',attachment:!(body.preview===true&&type==='image'&&me.role==='Developer'&&view.finance.transfers.some(t=>t.mediaId===body.mediaId)),expires_at:Math.floor(Date.now()/1000)+60})}
        }
        check(folders[me.role]?.split(' ').includes(body.folder),403)
        const {file,folder}=body
        check(typeof file==='string'&&file.length<4100000&&/^data:(image\/(png|jpeg|webp)|application\/pdf|text\/plain);base64,[A-Za-z0-9+/=]+$/.test(file))
        if(folder==='payouts')check(/^data:image\/(png|jpeg|webp);/.test(file))
        const id=randomUUID(), raw=file.startsWith('data:text/')
        let asset
        try{asset=await cloudinary.uploader.upload(file,{type:'authenticated',resource_type:raw?'raw':'image',asset_folder:'applepai/business/'+folder,public_id:(key?.digest||id)+(raw?'.txt':''),overwrite:false,timeout:20000})}
        catch{check(false,504)}
        await sql`insert into applepai_ops.media(id,owner_id,folder,url) values(${id},${user.id},${folder},${asset.secure_url})`
        await acknowledge(sql,key,version,id)
        return {mediaId:id}
      }
      if(bug){
        check(key,400)
        if(body.mediaId){
          const [attachment]=await sql`select id from applepai_ops.media where id=${body.mediaId} and owner_id=${user.id} and folder='projects'`
          check(attachment,403)
        }
        db=structuredClone(db)
        bugAction(db,me,body)
      }else if(expense){
        check(key,400)
        if(body.mediaId){
          const proof=await sql`select id from applepai_ops.media where id=${body.mediaId} and owner_id=${user.id} and folder='expenses'`
          check(proof.length,403)
          check(!db.a.expenses.some(e=>e.mediaId===body.mediaId),409)
        }
        claimExpense(db,view,me,body)
      }else if(workflow){
        checkProjectRevision(view,body,version)
        const next=structuredClone(db)
        if(body.action==='handover')handover(next,me,body)
        else {
          if(body.action==='reject'){
            const sale=db.s.deals.find(r=>r.lead===body.id&&r.status==='Approved')
            if(sale)check(!(await sql`select 1 from applepai_ops.checkout where sale=${sale.id} and order_id is not null`).length,409)
          }
          projectAction(next,me,body,prefs)
        }
        // Only the validated rejection command may void an untouched invoice.
        const before=body.action==='reject'?{...db,a:{...db.a,invoices:next.a.invoices},s:{...db.s,payments:next.s.payments}}:db
        db=merge(before,{id:me.id,role:'Admin'},prefs,next)
      }else if(body.op==='save'){
        // Older installed clients must never replace a newer snapshot.
        if(body.changes!==undefined){
          validate(body.changes)
          body.data=applyChanges(me.role,view,body.changes)
        }else check(body.revision===version,409)
        validate(body.data)
        const allowed=mediaIds(view)
        for(const id of mediaIds(body.data))if(!allowed.has(id)){
          const owned=await sql`select id from applepai_ops.media where id=${id} and owner_id=${user.id}`
          check(owned.length,403)
        }
        if(me.role==='Admin'){
          const old=new Set(db.a.payouts.map(p=>p.id))
          const proofs=new Set(db.a.payouts.map(p=>p.mediaId).filter(Boolean))
          const attached=new Map()
          for(const row of body.data.a.payouts){
            if(old.has(row.id)||row.amount<0)continue
            check(typeof row.mediaId==='string'&&!proofs.has(row.mediaId))
            const [proof]=await sql`select id from applepai_ops.media where id=${row.mediaId} and owner_id=${user.id} and folder='payouts'`
            check(proof,403)
            const shared=attached.get(row.mediaId)
            if(shared)check(db.s.payments.some(p=>!p.direct&&shared.reference===row.reference&&
              [p.id+'Distributor',p.id+'Partner'].includes(row.item)&&[p.id+'Distributor',p.id+'Partner'].includes(shared.item)))
            attached.set(row.mediaId,row)
          }
        }
        const previous=db
        if(me.role==='Admin'){
          const prior=new Map(db.d.projects.map(p=>[p.id,p.handover]))
          for(const p of body.data.d.projects)if(p.handover)check(prior.get(p.id),403)
        }
        try{db=merge(db,me,prefs,body.data)}catch(e){check(false,e.status||422)}
        if(me.role==='Admin'){
          await provisionOwners(sql,previous,db)
          const prior=new Set(previous.s.payments.map(r=>r.id))
          for(const p of db.s.payments)if(!prior.has(p.id))p.direct=true
          const ids=new Set(previous.a.receipts.map(r=>r.id))
          for(const r of db.a.receipts)if(!ids.has(r.id)&&r.amount>0){
            const open=await sql`select sale from applepai_ops.checkout where sale=${r.invoice} and order_id is not null and payment_id is null`
            check(!open.length,409)
          }
        }
        for(const [id,action,end] of accessChanges(previous,db,me))
          await recordAccess(sql,me.id,id,action,end)
      }else check(body.op==='load',400)
      if(body.op==='save'||workflow){
        await workflowEvents(sql,db,rows)
        const audience=await sync(sql,db,rows)
        await sql`select set_config('applepai.audience',${audience},true)`
        await acknowledge(sql,key,version+1)
        version++
        await sql`update applepai_ops.workspace set preferences=${sql.json(prefs)},revision=${version} where singleton`
        await sql`insert into applepai_ops.audit(revision,actor,action) values(${version},${user.id},${me.role+' '+body.op})`
      }
      return {revision:version,me,canPractice,checkoutEnabled:enabled(),data:scope(db,me,prefs)}
    })
    send(200,snapshotPage(result,body))
  }catch(e){
    if(!e.status||e.status>=500)console.error('ApplePai business request failed',{status:e.status||500,operation:['load','save','upload','vault','project','reset'].includes(req.body?.op)?req.body.op:'other'})
    const status=e.status|| (e.code==='23505'?409:500)
    send(status,{error:({428:'For this action, sign out and sign back in. Continue within 15 minutes.',429:'Password reset limit reached. Try again in an hour.',401:'Sign in again.',403:'No active access for this account and dashboard.',409:'This record changed or already exists. Review the latest version before retrying.',410:'Temporary password expired. Request a replacement from your account manager.',422:'Check the mobile number, assignment, payment eligibility and required fields.',502:'Supabase could not provision this account.',503:'Server configuration is incomplete.',504:'Upload interrupted. Please retry.'})[status]||'Could not complete the operation.'})
  }
}
