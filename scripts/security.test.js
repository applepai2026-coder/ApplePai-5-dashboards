import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import {PGlite} from '@electric-sql/pglite'
import {accessStep,accessChanges,sessionState,recordAccess,accessHistory,accountInfo} from '../server/security.js'
import {temporaryPassword} from '../server/access.js'

const me={id:'admin',role:'Admin',status:'Active',phone:'9000000000'}
test('Admin requires verified TOTP, including during recovery of enrolled accounts',()=>{
  assert.equal(accessStep(me,{aal:'aal1'},{},false),'enroll')
  assert.equal(accessStep(me,{aal:'aal1'},{},true),'verify')
  assert.equal(accessStep(me,{aal:'aal2'},{},true),'ready')
  assert.equal(accessStep(me,{aal:'aal2'},{},false),'enroll')
  const pending={change_required:true,temporary_until:Date.now()+60000}
  assert.equal(accessStep(me,{aal:'aal1'},pending,true),'verify')
  assert.equal(accessStep(me,{aal:'aal2'},pending,true),'password')
  assert.throws(()=>accessStep(me,{},{change_required:true},false),{status:410})
})
test('temporary onboarding expires and existing role logins remain supported',()=>{
  for(const role of ['Partner','Developer','Distributor','Admin']){
    const meta={change_required:true,temporary_until:5000}
    assert.equal(accessStep({role},{},meta,false,4999),'password')
    assert.throws(()=>accessStep({role},{},meta,false,5000),{status:410})
    if(role!=='Admin')assert.equal(accessStep({role},{},{},false),'ready')
  }
  assert.notEqual(temporaryPassword(),temporaryPassword())
})
test('status, role and team transitions invalidate sessions and cannot remove or rename logins',()=>{
  const base={a:{users:[me]},s:{partners:[{id:'p',phone:'9000000001',team:'t',status:'Active'}]}}
  for(const change of [{status:'Suspended'},{status:'Revoked'},{team:'another'}]){
    const next=structuredClone(base)
    Object.assign(next.s.partners[0],change)
    assert.equal(accessChanges(base,next,me)[0][2],true)
    assert.equal(accessChanges(next,base,me)[0][2],true)
  }
  const next=structuredClone(base)
  next.s.partners[0].phone='9000000011'
  assert.throws(()=>accessChanges(base,next,me))
  next.s.partners=[]
  assert.throws(()=>accessChanges(base,next,me))
  assert.throws(()=>accessChanges(base,{...base,a:{users:[{...me,status:'Inactive'}]}},me))
})
test('private access history, identity binding, old-session denial and new-session recovery',async()=>{
  const pg=new PGlite()
  const sql=async (parts,...values)=>(await pg.query(parts.reduce((a,b,i)=>a+'$'+i+b),values)).rows
  try{
    await pg.exec(`create role anon;create role authenticated;create schema auth;
      create table auth.users(id uuid primary key,raw_app_meta_data jsonb);
      create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default clock_timestamp());
      create table auth.mfa_factors(user_id uuid,status text,factor_type text);`)
    for(const migration of ['202612180001_operations','202612220001_access','202612220001_access'])
      await pg.exec(readFileSync('supabase/migrations/'+migration+'.sql','utf8'))
    const [security]=await sql`select relrowsecurity as rls,has_table_privilege('authenticated',oid,'SELECT') as can_read from pg_class where relname='access_events'`
    assert.deepEqual(security,{rls:true,can_read:false})
    const user={id:randomUUID(),app_metadata:{password_version:'a'}}
    const claims={session_id:randomUUID(),app_metadata:user.app_metadata,aal:'aal1'}
    assert.equal((await accountInfo(sql,me,me)).status,'Awaiting first password')
    await sql`insert into auth.users values(${user.id},${JSON.stringify(user.app_metadata)})`
    await sql`insert into applepai_ops.identities values(${user.id},'admin')`
    await sql`insert into auth.sessions(id,user_id) values(${claims.session_id},${user.id})`
    assert.equal(await sessionState(sql,user,claims,me),'enroll')
    await sql`insert into auth.mfa_factors values(${user.id},'verified','totp')`
    assert.equal(await sessionState(sql,user,claims,me),'verify')
    claims.aal='aal2'
    assert.equal(await sessionState(sql,user,claims,me),'ready')
    await assert.rejects(sessionState(sql,{...user,id:randomUUID()},claims,me),{status:401})
    for(let i=0;i<2;i++)await recordAccess(sql,'admin','admin','Signed in',false,claims.session_id)
    assert.equal((await accountInfo(sql,me,me)).events.length,1)
    await recordAccess(sql,'admin','admin','Signed out all devices',true)
    await assert.rejects(sessionState(sql,user,claims,me),{status:401})
    assert.equal((await accountInfo(sql,me,me)).sessions,0)
    await assert.rejects(accessHistory(sql,{...me,role:'Developer'}),{status:403})
    await assert.rejects(accessHistory(sql,me,'invalid'))
    const recent=await accessHistory(sql,me)
    assert.equal(recent.events[0].ends_sessions,true)
    assert.equal('session_id' in recent.events[0],false)
    assert.ok((await accessHistory(sql,me,recent.events[0].cursor)).events.every(e=>BigInt(e.cursor)<BigInt(recent.events[0].cursor)))
    claims.session_id=randomUUID()
    await sql`insert into auth.sessions(id,user_id) values(${claims.session_id},${user.id})`
    assert.equal(await sessionState(sql,user,claims,me),'ready')
    await assert.rejects(sessionState(sql,user,{...claims,app_metadata:{}},me),{status:401})
  }finally{await pg.close()}
})

test('a team transfer cannot redirect prior sales commissions',()=>{
  const base={a:{users:[me]},s:{partners:[],teams:[{id:'t',distributor:'owner'}],deals:[],payments:[]}}
  const next=structuredClone(base)
  next.s.teams[0].distributor='other'
  assert.deepEqual(accessChanges(base,next,me),[])
  base.s.payments.push({team:'t'})
  assert.throws(()=>accessChanges(base,next,me),{status:409})
})
