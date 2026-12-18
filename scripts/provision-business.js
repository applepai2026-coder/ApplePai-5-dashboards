// One-time bootstrap for an empty ApplePai workspace. Run only from the local project.
import {writeFileSync,readFileSync,existsSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import postgres from 'postgres'
import {mobile} from '../src/features/mobile.js'
import {assemble,members} from '../server/domain.js'
import {temporaryPassword,issuePassword,uniqueMobile,serviceAuth} from '../server/access.js'

export function initialAccounts(env){
  const db=assemble([],{})
  const person=(role,id=randomUUID())=>{
    const key=role.toUpperCase()
    const phone=mobile(env['APPLEPAI_'+key+'_PHONE'])
    return {id,role,status:'Active',phone,
      name:env['APPLEPAI_'+key+'_NAME']||role,
      email:env['APPLEPAI_'+key+'_EMAIL']||id+'@contact.invalid'}
  }
  const distributor=person('Distributor')
  db.a.users=[person('Admin','admin'),distributor,person('Developer')]
  const team={id:randomUUID(),name:distributor.name+' · Sales',area:'',distributor:distributor.id}
  db.s.teams=[team]
  db.s.partners=[{...person('Partner'),team:team.id}]
  members(db).forEach(m=>uniqueMobile(db,m))
  return db
}

async function bootstrap(){
  const env=process.env
  const file='.env.initial-logins.csv'
  const db=initialAccounts(env)
  const records=members(db)
  if(process.argv.includes('--prepare-only')){
    const lines=['Role,Mobile,Temporary password']
    for(const m of records)lines.push([m.role,m.phone,temporaryPassword()].join(','))
    writeFileSync(file,lines.join('\n'),{mode:0o600,flag:'wx'})
    console.log('Prepared four temporary passwords locally. No accounts activated.')
    return
  }
  if(!existsSync(file))throw Error('Prepare the private login table first')
  const lines=readFileSync(file,'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(','))
  if(lines.length!==4||records.some((m,i)=>m.role!==lines[i][0]||m.phone!==lines[i][1]||!/^Ap!7[A-Za-z0-9_-]{24}$/.test(lines[i][2])))throw Error()
  const uri=new URL(env.DATABASE_URL)
  if(!['postgresql:','postgres:'].includes(uri.protocol)||uri.hostname!=='aws-0-eu-west-1.pooler.supabase.com'||
    !uri.username.endsWith('.ztxacdiqmmihcjeawkwi')||env.VITE_SUPABASE_URL!=='https://ztxacdiqmmihcjeawkwi.supabase.co')throw Error()
  const auth=serviceAuth()
  const sql=postgres(env.DATABASE_URL,{prepare:false,ssl:'require',max:1,connect_timeout:12})
  const created=[]
  let committed=false
  try{
    await sql.begin(async tx=>{
      const [workspace]=await tx`select revision from applepai_ops.workspace where singleton for update`
      if(Number(workspace.revision)!==0||(await tx`select 1 from applepai_ops.records limit 1`).length)throw Error()
      for(const [kind,rows] of Object.entries({users:db.a.users,partners:db.s.partners,teams:db.s.teams})){
        for(const [i,r] of rows.entries())await tx`insert into applepai_ops.records(kind,id,body,position) values(${kind},${r.id},${tx.json(r)},${i})`
      }
      for(const [i,target] of records.entries()){
        await issuePassword(tx,db,target,lines[i][2])
        const [binding]=await tx`select user_id from applepai_ops.identities where member_id=${target.id}`
        created.push(binding.user_id)

      }
      await tx`update applepai_ops.workspace set revision=1 where singleton`
      await tx`insert into applepai_ops.audit(revision,actor,action) values(1,${created[0]},'Initial account setup')`

    })
    committed=true

    console.log('Created four accounts. Private temporary login table saved in .env.initial-logins.csv.')
  }catch(e){
    if(!committed)for(const id of created){
      const [linked]=await sql`select 1 from applepai_ops.identities where user_id=${id}`
      if(!linked)await auth.deleteUser(id)
    }
    throw e
  }finally{await sql.end()}
}
if(process.argv.includes('--prepare-only')||process.argv.includes('--initialize-empty-workspace'))bootstrap().catch(()=>{
  console.error('Setup incomplete. Check project settings, four distinct mobile numbers and empty workspace status.')
  process.exitCode=1
})
