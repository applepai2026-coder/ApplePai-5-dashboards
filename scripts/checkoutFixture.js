import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
export async function checkoutFixture(){
const pg=new PGlite()
await pg.exec('create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key)')
for(const name of ['202612180001_operations','202612240001_sales'])
 await pg.exec(readFileSync('supabase/migrations/'+name+'.sql','utf8'))
function adapter(tx){
 const sql=(parts,...values)=>{
   const args=[]
   const query=parts.reduce((acc,part,i)=>{
     const v=values[i-1]
     if(v?.fragment)return acc+v.fragment.replace('$1','$'+args.push(v.value))+part
     return acc+'$'+args.push(v)+part
   })
   if(query==='link=$1'||query==='order_id=$1')return {fragment:query,value:values[0]}
   return tx.query(query,args).then(r=>r.rows)
 }
 sql.json=JSON.stringify
 return sql
}
const database={begin:fn=>pg.transaction(tx=>fn(adapter(tx)))}
const sql=adapter(pg)
return {pg,database,sql}
}
