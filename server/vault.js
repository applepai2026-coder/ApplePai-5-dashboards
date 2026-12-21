import {randomBytes,createCipheriv,createDecipheriv} from 'node:crypto'
import {check} from './domain.js'

export function seal(value,id,key){
 const nonce=randomBytes(12),encoder=createCipheriv('aes-256-gcm',key,nonce)
 encoder.setAAD(Buffer.from(id))
 const ciphertext=Buffer.concat([encoder.update(value,'utf8'),encoder.final()])
 return Buffer.concat([nonce,encoder.getAuthTag(),ciphertext]).toString('base64')
}
export function reveal(payload,id,key){
 const bytes=Buffer.from(payload,'base64')
 const decoder=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12))
 decoder.setAuthTag(bytes.subarray(12,28))
 decoder.setAAD(Buffer.from(id))
 return Buffer.concat([decoder.update(bytes.subarray(28)),decoder.final()]).toString('utf8')
}
export async function vault(sql,me,body,log){
 const admin=me.role==='Admin'
 const [record]=await sql`select body from applepai_ops.records where kind='projects' and id=${body.id} for update`
 check(record&&(admin||me.role==='Developer'&&!record.body.selfDevelopment&&record.body.developer===me.id&&record.body.status==='Submitted'&&!record.body.handover),403)
 const key=Buffer.from(process.env.APPLEPAI_VAULT_KEY||'','base64')
 if(key.length!==32)return {disabled:true}
 const [row]=await sql`select *,changed::text as version from applepai_ops.project_vault where project=${body.id} for update`
 switch(body.action){
 case 'status':{
   const history=admin?await sql`select at,action from applepai_ops.audit where action in (
     ${'Project credentials submitted · '+body.id},${'Credential reset requested · '+body.id},
     ${'Admin opened credentials · '+body.id},${'Developer opened credentials · '+body.id}
   ) order by at desc limit 20`:[]
   return {exists:!!row,requested:!!row?.requested,changed:row?.changed,history}
 }
 case 'read':
   check(row,403)
   await log(me.role+' opened credentials · '+body.id)
   return {version:row.version,value:reveal(row.payload,body.id,key)}
 case 'request':
   check(!admin&&row&&!row.requested,409)
   await sql`update applepai_ops.project_vault set requested=true where project=${body.id}`
   await log('Credential reset requested · '+body.id)
   return {exists:true,requested:true}
 case 'write':
   check(row?body.version===row.version:body.version==null,409)
   check(typeof body.value==='string'&&body.value.trim()&&body.value.length<=6000)
   await sql`insert into applepai_ops.project_vault(project,payload,author)
   values(${body.id},${seal(body.value,body.id,key)},${me.userId})
   on conflict(project) do update set payload=excluded.payload,author=excluded.author,requested=false,changed=now()`
   await log('Project credentials submitted · '+body.id)
   return {exists:true}
 default:check(false,400)
 }
}
