import postgres from 'postgres'
import {purge} from '../server/preview.js'

let pool
export async function cleanup(sql,token){
  const [ticket]=await sql`delete from applepai_preview.cleanup_jobs where token=${token} and expires>now() returning token`
  if(!ticket)return 403
  const [expired]=await sql`select month from applepai_preview.sessions
    where month<to_char((now() at time zone 'Asia/Kolkata')-interval '1 month','YYYY-MM')
    order by month limit 1`
  if(expired)await purge(sql,expired.month)
  return 204
}
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  const token=/^Bearer ([0-9a-f-]{36})$/.exec(req.headers.authorization||'')?.[1]
  if(req.method!=='POST'||!token){res.statusCode=403;return res.end()}
  try{
    pool??=postgres(process.env.DATABASE_URL,{ssl:'require',prepare:false,max:1,idle_timeout:5})
    res.statusCode=await pool.begin(sql=>cleanup(sql,token))
  }catch{res.statusCode=503}
  res.end()
}
