import {check,members} from './domain.js'
import {mobile} from '../src/features/mobile.js'

export async function recordAccess(sql,actor,subject,action,end=false,session=null){
  await sql`insert into applepai_ops.access_events(actor,subject,action,ends_sessions,session_id)
    values(${actor},${subject},${action},${end},${session}) on conflict do nothing`
}

export function recordSignIn(sql,memberId,sessionId){
  check(typeof memberId==='string'&&typeof sessionId==='string',401)
  return recordAccess(sql,memberId,memberId,'Signed in',false,sessionId)
}

// Check the session as well as the verified JWT. A refreshed token must not
// restore an old session after a suspension, role change or password reset.
export async function sessionState(sql,user,claims,me){
  check(typeof claims.session_id==='string',401)
  const [row]=await sql`select u.raw_app_meta_data->>'password_version' as version,
      exists(select 1 from auth.mfa_factors f where f.user_id=u.id and f.status='verified' and f.factor_type='totp') as enrolled
    from auth.sessions s join auth.users u on u.id=s.user_id
    where s.id=${claims.session_id} and s.user_id=${user.id}
    and not exists(select 1 from applepai_ops.access_events e
      where e.subject=${me.id} and e.ends_sessions and e.at>=s.created_at)`
  check(row?.version && row.version===claims.app_metadata?.password_version,401)
  return accessStep(me,claims,user.app_metadata,row.enrolled)
}

export function accessStep(me,claims,metadata,enrolled,now=Date.now()){
  if(metadata.change_required)
    check(Number(metadata.temporary_until)>now,410)
  if(me.role==='Admin'&&enrolled&&claims.aal!=='aal2')return 'verify'
  if(metadata.change_required)return 'password'
  if(me.role==='Admin'&&!enrolled)return 'enroll'
  return 'ready'
}

export function accessChanges(before,after,actor){
  const changes=[]
  if(actor.role==='Admin'){
    const assigned=new Map(after.s.teams?.map(t=>[t.id,t.distributor]))
    const linked=new Set([...(before.s.deals||[]),...(before.s.payments||[])].map(r=>r.team))
    for(const t of before.s.teams||[]){
      if(linked.has(t.id))check(assigned.get(t.id)===t.distributor,409)
    }
  }
  const previous=new Map(members(before).map(m=>[m.id,m]))
  for(const m of members(after)){
    const old=previous.get(m.id)
    previous.delete(m.id)
    if(!old){
      check(mobile(m.phone)&&['Admin','Developer','Partner','Distributor'].includes(m.role))
      changes.push([m.id,'Account created · '+m.status,false])
      continue
    }
    check(!old.phone||mobile(old.phone)===mobile(m.phone))
    if(old.status!==m.status||old.role!==m.role||old.team!==m.team){
      check(actor.id!==m.id,403)
      if(m.status==='Active')check(mobile(m.phone))
      changes.push([m.id,old.role!==m.role?'Role changed to '+m.role:
        old.status!==m.status?'Access · '+m.status:'Team changed',true])
    }
  }
  check(!previous.size,403)
  return changes
}

export async function accountInfo(sql,target,actor){
  const [account]=await sql`select u.raw_app_meta_data->>'change_required' as pending,
      u.raw_app_meta_data->>'temporary_until' as expiry,
      (select count(*)::int from auth.sessions s where s.user_id=u.id and not exists(
        select 1 from applepai_ops.access_events e where e.subject=i.member_id and e.ends_sessions and e.at>=s.created_at
      )) as sessions
    from applepai_ops.identities i join auth.users u on u.id=i.user_id where i.member_id=${target.id}`
  const events=await sql`select action,at,case when actor=${actor.id} then 'You'
    when actor=subject then 'Account holder' when ${actor.role}='Admin' then actor else 'Manager' end as by
    from applepai_ops.access_events where subject=${target.id} order by at desc,id desc limit 12`
  const status=!account?'Awaiting first password':account.pending!=='true'?'Activated':
    !(Number(account.expiry)>Date.now())?'Temporary password expired':'Awaiting password change'
  return {status,sessions:account?.sessions||0,events}
}

export async function accessHistory(sql,actor,before=null){
  check(actor.role==='Admin'&&actor.status==='Active',403)
  check(before===null||typeof before==='string'&&/^[1-9][0-9]{0,18}$/.test(before)&&BigInt(before)<=9223372036854775807n)
  const events=await sql`select id::text as cursor,actor,subject,action,at,ends_sessions
    from applepai_ops.access_events
    where id<coalesce(${before}::bigint,9223372036854775807)
    order by id desc limit 51`
  return {events:events.slice(0,50),more:events.length>50}
}
