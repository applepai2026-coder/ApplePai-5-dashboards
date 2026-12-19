import postgres from 'postgres'
import {readFileSync} from 'node:fs'
import {images} from '../server/preview.js'

const u=new URL(process.env.DATABASE_URL)
if(u.username!=='postgres.ztxacdiqmmihcjeawkwi'||u.hostname!=='aws-0-eu-west-1.pooler.supabase.com')throw Error('Unexpected project')
const sql=postgres(u.href,{ssl:'require',max:1,prepare:false})
try{
  await sql.unsafe(readFileSync('supabase/migrations/202612200001_preview.sql','utf8'))
  console.log('Applied private preview schema')
  for(const name of ['salon','studio']){
    const asset=await images().uploader.upload('public/'+name+'.webp',{public_id:'applepai/public/'+name,asset_folder:'applepai/public',overwrite:false})
    await sql`insert into applepai_ops.site_images(name,url) values(${'/'+name+'.webp'},${asset.secure_url}) on conflict(name) do update set url=excluded.url`
    console.log(name,'linked')
  }
}catch(e){console.error('Setup failed',e.code||e.http_code||e.name);process.exitCode=1}
finally{await sql.end()}
