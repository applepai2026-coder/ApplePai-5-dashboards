import {randomBytes,randomUUID} from 'node:crypto'
import {createClient} from '@supabase/supabase-js'
import {check,members} from './domain.js'
import {loginAlias,mobile} from '../src/features/mobile.js'

export function managedMember(db,actor,id){
  const target=members(db).find(m=>m.id===id)
  check(actor.status==='Active'&&target?.status==='Active'&&id!==actor.id,403)
  const managesTeam=actor.role==='Distributor'&&target.role==='Partner'&&
    db.s.teams.some(t=>t.id===target.team&&t.distributor===actor.id)
  check(['Partner','Developer','Distributor'].includes(target.role)&&(actor.role==='Admin'||managesTeam),403)
  return target
}
export function serviceAuth(){
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY
  check(key,503)
  return createClient(process.env.VITE_SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false}}).auth.admin
}
export function uniqueMobile(db,target){
  const phone=mobile(target.phone)
  check(phone&&members(db).filter(m=>mobile(m.phone)===phone).length===1)
  return phone
}
export function temporaryPassword(){return 'Ap!7'+randomBytes(18).toString('base64url')}
export async function issuePassword(sql,db,target,password=temporaryPassword()){ 
  const phone=uniqueMobile(db,target)
  const admin=serviceAuth()
  const [binding]=await sql`select user_id from applepai_ops.identities where member_id=${target.id}`
  check(/^Ap!7[A-Za-z0-9_-]{24}$/.test(password))
  const email=loginAlias(phone)
  const app_metadata={applepai_member:target.id,change_required:true,password_version:randomUUID(),
    temporary_until:Date.now()+24*60*60*1000}
  const options={email,password,email_confirm:true,app_metadata}
  const result=binding?await admin.updateUserById(binding.user_id,options):await admin.createUser(options)
  check(!result.error&&result.data.user, result.error?.status===422?409:502)
  if(!binding)await sql`insert into applepai_ops.identities(user_id,member_id) values(${result.data.user.id},${target.id})`
  return password
}
export async function changePassword(user,password){
  check(typeof password==='string'&&password.trim().length>=12&&Buffer.byteLength(password)<=72&&
    !/^Ap!7[A-Za-z0-9_-]{24}$/.test(password))
  const {error}=await serviceAuth().updateUserById(user.id,{password,app_metadata:{
    ...user.app_metadata,change_required:false,temporary_until:null,password_version:randomUUID()
  }})
  check(!error)
}

export async function guardSensitiveAction(sql,sessionId,actor,operation,target){
  const [session]=await sql`select created_at>now()-interval '15 minutes' as recent
    from auth.sessions where id=${sessionId}`
  check(session?.recent,428)
  if(operation==='reset'){
    const [rate]=await sql`select count(*) filter(where subject=${target}) as resets,
      count(*) filter(where actor=${actor}) as issued from applepai_ops.access_events
      where action='Temporary password issued' and at>now()-interval '1 hour'`
    check(Number(rate.resets)<3&&Number(rate.issued)<20,429)
  }
}
