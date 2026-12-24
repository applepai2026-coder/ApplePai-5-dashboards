import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {checkoutFixture} from './checkoutFixture.js'
import {assemble} from '../server/domain.js'
import {workspace} from '../api/owner.js'
import {sellerPortal} from '../server/ownerPortal.js'
import {domains} from '../server/brief.js'

const hosts={admin:'admin.example.org',manager:'team.example.org',staff:'staff.example.org',client:'example.org'}
test('PWA hostnames must be distinct and contain no path or credentials',()=>{
 assert.deepEqual(domains({...hosts,admin:'https://ADMIN.EXAMPLE.ORG/'}),hosts)
 for(const admin of [hosts.client,'example.org/path','test@site.org','http://bad.org',''])assert.throws(()=>domains({...hosts,admin}))
})
test('Assigned developer and Admin receive the owner brief, restrict access and reject stale edits',async t=>{
 const {sql,pg}=await checkoutFixture()
 t.after(()=>pg.close())
 for(const m of ['202612290001_salon_owners','202612300001_owner_workflow','202612300003_owner_test_checkout','202612310001_owner_delivery','202701010001_referrals'])
  await pg.exec(readFileSync('supabase/migrations/'+m+'.sql','utf8'))
 const user={id:'11111111-1111-1111-1111-111111111111',email:'owner@example.org'}
 await sql`insert into auth.users values(${user.id})`
 await sql`insert into applepai_ops.salon_owners(sale,seller,owner_id,email,approved_at,profile,plan)
 values('s','rep',${user.id},${user.email},now(),'{"phone":"9999999999"}','{"years":2,"branches":"Single branch","designCode":"SG1002","database":0}')`
 for(const [kind,body] of Object.entries({
  users:{id:'admin',role:'Admin',status:'Active'},deals:{id:'s',status:'Approved',lead:'l',partner:'rep',paidAt:'2026-12-12'},
  leads:{id:'l',name:'Example'},invoices:{id:'s'},projects:{id:'p',sale:'s',developer:'dev',name:'Salon',status:'New assignment'}
 }))await sql`insert into applepai_ops.records(kind,id,body,position) values(${kind},${body.id},${sql.json(body)},0)`
 const db=assemble(await sql`select * from applepai_ops.records`,{})
 const run=(action,id='dev',args={})=>sellerPortal(sql,{id,role:id==='admin'?'Admin':'Developer'},{id:'s',action,...args},db,[],async()=>{})
 assert.equal((await run('briefIndex')).items[0].phone,'9999999999')
 assert.equal((await run('briefIndex','other')).items.length,0)
 await assert.rejects(run('request','other',{text:'wrong'}))
 await run('request','dev',{text:'Please fill out your form'})
 await assert.rejects(run('prd'))
 const input={op:'requirements',brand:'Example',staff:'Owner',booking:'Daily',website:'Homepage',services:'Cut 600',locations:'Pune'}
 await assert.rejects(workspace(sql,{...input,staff:''},user))
 await workspace(sql,input,user)
 await assert.rejects(workspace(sql,input,user))
 const doc=await run('prd')
 assert.equal(doc.purchase.design.code,'SG1002')
 assert.equal(doc.ownerInput.fields.brand,'Example')
 assert.equal(doc.ownerInput.fields._build,undefined)
 assert.equal(doc.ready,false)
 await assert.rejects(run('prd','other'))
 await assert.rejects(run('configure','dev',{hosts,submittedAt:doc.submittedAt,icons:{}}))
 const previous=process.env.CLOUDINARY_URL
 process.env.CLOUDINARY_URL='cloudinary://fixture:mock@edrhskoy'
 t.after(()=>{if(previous)process.env.CLOUDINARY_URL=previous;else delete process.env.CLOUDINARY_URL})
 await pg.exec(`insert into applepai_ops.identities(user_id,member_id) values('11111111-1111-1111-1111-111111111111','dev')`)
 const icons={}
 for(const role of Object.keys(hosts)){
  const [row]=await sql`insert into applepai_ops.media(id,owner_id,folder,url) values(gen_random_uuid(),${user.id},'projects',${'https://res.cloudinary.com/edrhskoy/image/authenticated/v1/'+role+'.png'}) returning id`
  icons[role]=row.id
 }
 const args={hosts,icons,submittedAt:doc.submittedAt}
 const ready=await run('configure','dev',args)
 assert(ready.ready&&ready.apps.every(a=>a.icon.includes('signature=')))
 await assert.rejects(run('configure','dev',args))
 assert.equal((await run('prd','admin')).apps[0].domain,hosts.admin)
 db.d.projects[0].status='Completed'
 await assert.rejects(run('prd'))
})
