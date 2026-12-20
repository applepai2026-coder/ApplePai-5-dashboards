import postgres from 'postgres'
import {checkout,verifySignature,enabled} from '../server/checkout.js'
import {check} from '../server/domain.js'
export const config={api:{bodyParser:false}}
let pool
export default async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 const send=(status,data)=>{res.statusCode=status;res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
 try{
  check(req.method==='POST',405)
  const chunks=[]
  let size=0
  for await(const chunk of req){size+=chunk.length;check(size<131072,413);chunks.push(chunk)}
  const raw=Buffer.concat(chunks)
  const sig=req.headers['x-razorpay-signature']
  if(sig)check(enabled(),503)
  if(sig)verifySignature(raw,sig,process.env.RAZORPAY_WEBHOOK_SECRET)
  let body=JSON.parse(raw.toString())
  check(enabled()||(body.op==='status'&&body.link),503)
  if(sig){
    if(!['payment.captured','order.paid'].includes(body.event))return send(200,{ignored:true})
    const payment=body.payload?.payment?.entity
    if(!payment?.order_id)return send(200,{ignored:true})
    body={op:'hook',order:payment.order_id,payment:payment.id}
  }else check(['status','order','verify'].includes(body.op),400)
  pool??=postgres(process.env.DATABASE_URL,{prepare:false,ssl:'require',max:2,idle_timeout:10})
  const result=await pool.begin(tx=>checkout(tx,body))
  send(200,sig?{received:true}:result)
 }catch(e){
  const code=e.status||500
  send(code,{error:code===409?'This invoice needs review. Contact ApplePai before paying.':code===503?'Online checkout is not available yet.':'Unable to confirm payment. Check the status before retrying.'})
 }
}
