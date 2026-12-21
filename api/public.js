import postgres from 'postgres'
import {createHash,randomUUID} from 'node:crypto'
import {z} from 'zod'
import {check} from '../server/domain.js'
import {images,mediaPath} from '../server/preview.js'
import {seed} from '../crm-preview/src/demo/seed.js'

let pool,keys
const hash=s=>createHash('sha256').update(s).digest('hex')
const text=z.string().trim().min(1).max(120)
const enquiry=z.object({
  topic:z.enum(['Product demo','Pricing quote','General enquiry']), name:text,salon:text,locality:text,
  branches:z.number().int().min(1).max(9999),time:text,message:z.string().max(1000),
  email:z.string().email().max(254),consent:z.literal(true),
  phone:text.refine(v=>/^([+]91|91|0)?[6-9][0-9]{9}$/.test(v.replace(/[ ()-]/g,'')))
})
function validate(v,depth=0){
  check(depth<32)
  if(typeof v==='string')check(v.length<16000&&!/data\s*:[^,]{0,128},|blob:https?:|[A-Za-z0-9+/]{512}/i.test(v))
  if(v&&typeof v==='object')for(const [k,x] of Object.entries(v)){
    check(k.length<120&&!['__proto__','constructor','prototype','password','token','secret'].includes(k))
    validate(x,depth+1)
  }
}
async function limit(sql,req,op){
  const ip=req.headers['x-vercel-forwarded-for']||req.socket?.remoteAddress||'local'
  const bucket=hash(ip+':'+op+':'+Math.floor(Date.now()/3600000))
  const [{hits}]=await sql`insert into applepai_preview.limits values(${bucket},now()+interval '1 hour',1)
    on conflict(bucket) do update set hits=applepai_preview.limits.hits+1 returning hits`
  check(hits<=({enquiry:10,upload:30,open:180,save:600,reset:20})[op],429)
  if(hits===1)await sql`delete from applepai_preview.limits where expires<now()`
}
export async function operate(sql,body,req){
  const {op}=body
  if(op==='images')return Object.fromEntries((await sql`select * from applepai_ops.site_images`).map(r=>[r.name,r.url]))
  check(['enquiry','open','save','reset','upload'].includes(op))
  await limit(sql,req,op)
  if(op==='enquiry'){
    const result=enquiry.safeParse(body.values)
    check(result.success)
    validate(result.data)
    const request=body.requestId
    check(!request||z.string().uuid().safeParse(request).success)
    const id='AP-'+(request?hash(request+JSON.stringify(result.data)).slice(0,24):randomUUID().slice(0,12)).toUpperCase()
    await sql`select pg_advisory_xact_lock(hashtext(${id}))`
    if((await sql`select 1 from applepai_ops.records where kind='enquiries' and id=${id}`).length)return {id}
    result.data.phone=result.data.phone.replace(/[ ()-]/g,'').slice(-10)
    const row={...result.data,id,status:'New',created:new Date().toISOString()}
    await sql`select set_config('applepai.audience','admin',true)`
    await sql`update applepai_ops.workspace set revision=revision+1 where singleton`
    await sql`insert into applepai_ops.records(kind,id,body,position) values('enquiries',${id},${sql.json(row)},-1)`
    return {id}
  }
  check(typeof body.key==='string'&&/^[a-f0-9]{64}$/.test(body.key))
  const visitor=hash(body.key)
  const month=new Date(Date.now()+19800000).toISOString().slice(0,7)
  await sql`select pg_advisory_xact_lock_shared(hashtext(${month}))`
  if(op==='open'){
    await sql`insert into applepai_preview.sessions(month,visitor) values(${month},${visitor}) on conflict do nothing`
    const [row]=await sql`select generation,revision,state from applepai_preview.sessions where month=${month} and visitor=${visitor}`
    return row
  }
  const [row]=await sql`select generation,revision from applepai_preview.sessions where month=${month} and visitor=${visitor} for update`
  check(row&&row.generation===body.generation&&row.revision===body.revision,409)
  if(op==='reset'){
    const [fresh]=await sql`update applepai_preview.sessions set generation=gen_random_uuid(),state='{}',revision=0
      where month=${month} and visitor=${visitor} returning generation,revision,state`
    return fresh
  }
  if(op==='upload'){
    check(typeof body.file==='string'&&body.file.length<4050000&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(body.file))
    const digest=hash(visitor+row.generation+body.file)
    const id=[digest.slice(0,8),digest.slice(8,12),'4'+digest.slice(13,16),'8'+digest.slice(17,20),digest.slice(20,32)].join('-')
    const [prior]=await sql`select url from applepai_preview.media where id=${id} and visitor=${visitor}`
    if(prior)return {secureUrl:prior.url,publicId:mediaPath(month,id),assetId:id}
    const asset=await images().uploader.upload(body.file,{public_id:mediaPath(month,id),asset_folder:'applepai/crm-preview/'+month,
      timeout:20000,overwrite:false,allowed_formats:['jpg','jpeg','png','webp'],transformation:[{width:1920,height:1920,crop:'limit'}]})
    check(asset.public_id===mediaPath(month,id)&&asset.secure_url?.startsWith('https://res.cloudinary.com/edrhskoy/'),502)
    await sql`insert into applepai_preview.media values(${id},${month},${visitor},${asset.secure_url})`
    return {secureUrl:asset.secure_url,publicId:asset.public_id,assetId:asset.asset_id}
  }
  keys??=Object.keys(seed())
  const state=body.state
  check(state&&Object.keys(state).length>0&&Object.keys(state).every(k=>keys.includes(k)&&Array.isArray(state[k])))
  check(row.revision||keys.every(k=>Array.isArray(state[k])))
  validate(state)
  const [saved]=await sql`update applepai_preview.sessions set state=state || ${sql.json(state)},revision=revision+1
    where month=${month} and visitor=${visitor} returning revision,octet_length(state::text) as bytes`
  check(saved.bytes<3700000,413)
  return {revision:saved.revision}
}
export default async function handler(req,res){
  res.setHeader('Content-Type','application/json')
  res.setHeader('Cache-Control','no-store')
  try{
    check(req.method==='POST'&&req.headers['content-type']?.startsWith('application/json'),400)
    check(!req.headers['sec-fetch-site']||req.headers['sec-fetch-site']==='same-origin',403)
    pool??=postgres(process.env.DATABASE_URL,{ssl:'require',prepare:false,max:3,idle_timeout:10})
    const result=await pool.begin(sql=>operate(sql,req.body,req))
    res.end(JSON.stringify(result))
  }catch(e){
    res.statusCode=[400,403,409,413,422,429,502,503].includes(e.status)?e.status:500
    res.end('{}')
  }
}
