import {randomUUID} from 'node:crypto'
import {businessDate} from '../src/features/projectRules.js'
export async function notifyOwner(tx,sale,text,page='Home'){
 const item={id:randomUUID(),at:new Date().toISOString(),text,page}
 await tx`update applepai_ops.salon_owners set notifications=(${tx.json([item])}::jsonb || notifications) - 100 where sale=${sale}`
}
export async function developmentNotice(tx,project,text){
 if(!project)return
 const time=Date.now(),date=businessDate(),id=randomUUID()
 project.events=[{time,date,text},...(project.events||[])]
 await tx`update applepai_ops.records set body=${tx.json(project)} where kind='projects' and id=${project.id}`
 if(project.selfDevelopment)return
 const notice={id,developer:project.developer,date,text:project.name+' · '+text}
 await tx`insert into applepai_ops.records(kind,id,body,position) values('notices',${id},${tx.json(notice)},-1)`
}
export async function workflowEvents(sql,db,prior){
 const old=new Map(prior.map(r=>[r.kind+':'+r.id,r.body]))
 for(const p of db.a.payouts||[]){
  if(old.has('payouts:'+p.id)||!p.payee?.startsWith('owner:'))continue
  await notifyOwner(sql,p.payee.slice(6),(p.amount>0?'Referral payment':'Referral recovery')+' · ₹'+Math.abs(p.amount)+' · '+p.reference+' · View proof in Refer & Earn','Refer & Earn')
 }
 for(const sale of db.s.deals){
  if(!sale.ownerRequired)continue
  const was=old.get('deals:'+sale.id)
  if(sale.paidAt&&!was?.paidAt)await notifyOwner(sql,sale.id,'Payment confirmed. Your invoice is ready.','Purchase')
  if(!sale.paidAt&&was?.paidAt)await notifyOwner(sql,sale.id,'Payment under review. Contact ApplePai.','Purchase')
 }
 for(const p of db.d.projects){
  if(!p.sale)continue
  const prev=old.get('projects:'+p.id)
  if(p.status!==prev?.status)await notifyOwner(sql,p.sale,'Development · '+p.status,'Delivery')
  if(p.handover&&!prev?.handover)await notifyOwner(sql,p.sale,'Ready for setup. Your links and QR codes are available.','Delivery')
  for(const b of p.bugs||[]){
   const before=prev?.bugs?.find(x=>x.id===b.id)
   if(!b.ownerTicket||!before)continue
   if(b.closedAt&&!before.closedAt)await notifyOwner(sql,p.sale,'Fix approved · '+b.title,'Support')
   if(!b.fixedAt&&before.fixedAt)await notifyOwner(sql,p.sale,'Issue reopened · '+b.title,'Support')
  }
 }
}
