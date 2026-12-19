// Project-owner recovery only. Do not invoke from an API, CI job or shared terminal.
import {createInterface} from 'node:readline/promises'
import {stdin,stdout} from 'node:process'
import postgres from 'postgres'
import {issuePassword} from '../server/access.js'
import {recordAccess} from '../server/security.js'
import {check,assemble,members} from '../server/domain.js'
import {mobile} from '../src/features/mobile.js'

async function recover(){
  check(stdin.isTTY&&stdout.isTTY&&process.argv.length===2)
  const env=process.env
  const uri=new URL(env.DATABASE_URL)
  check(env.VITE_SUPABASE_URL==='https://ztxacdiqmmihcjeawkwi.supabase.co'&&
    uri.hostname==='aws-0-eu-west-1.pooler.supabase.com'&&uri.username.endsWith('.ztxacdiqmmihcjeawkwi'))
  const terminal=createInterface({input:stdin,output:stdout})
  const db=postgres(env.DATABASE_URL,{prepare:false,ssl:'require',max:1,connect_timeout:10})
  try{
    const phone=mobile(await terminal.question('Verified primary Admin mobile number: '))
    check(phone)
    check(await terminal.question('This resets the primary Admin password and ends dashboard sessions. MFA stays enabled. Type RECOVER to continue: ')==='RECOVER')
    const password=await db.begin(async sql=>{
      await sql`select revision from applepai_ops.workspace where singleton for update`
      const workspace=assemble(await sql`select * from applepai_ops.records where kind in ('users','partners')`,{})
      const target=members(workspace).find(u=>u.id==='admin')
      check(target?.role==='Admin'&&target.status==='Active'&&mobile(target.phone)===phone)
      const [binding]=await sql`select user_id from applepai_ops.identities where member_id='admin'`
      check(binding)
      await recordAccess(sql,'Project owner','admin','Primary Admin recovery',true)
      await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
      return issuePassword(sql,workspace,target)
    })
    stdout.write('Private temporary password (24 hours): '+password+'\n')
  }finally{terminal.close();await db.end()}
}
recover().catch(()=>{console.error('Recovery did not complete. Verify project, migration and active primary Admin identity.');process.exitCode=1})
