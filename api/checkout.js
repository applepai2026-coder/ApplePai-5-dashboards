import {ownerSimulator} from '../server/paymentMode.js'
import {simulate} from '../server/ownerTestCheckout.js'
import postgres from 'postgres'
import {signedEvent,processEvent} from '../server/paymentEvents.js'
import {checkout,enabled} from '../server/checkout.js'
import {check} from '../server/domain.js'
export const config={api:{bodyParser:false}}
let pool
export default function handler(req,res){return serveCheckout(req,res)}
export async function serveCheckout(req,res,database){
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
  if(ownerSimulator()){
    pool??=postgres(process.env.DATABASE_URL,{prepare:false,ssl:'require',max:2,idle_timeout:10})
    const result=await pool.begin(tx=>simulate(tx,raw,sig))
    return send(200,sig?{received:true}:result)
  }
  if(sig)check(enabled(),503)
  const body=sig?signedEvent(raw,sig,process.env.RAZORPAY_WEBHOOK_SECRET):JSON.parse(raw.toString())
  if(sig&&!body)return send(200,{ignored:true})
  if(!sig){
    check(enabled()||(body.op==='status'&&body.link),503)
    check(['status','order','verify'].includes(body.op),400)
  }
  if(!database)pool??=postgres(process.env.DATABASE_URL,{prepare:false,ssl:'require',max:2,idle_timeout:10})
  const result=await (database||pool).begin(tx=>sig?processEvent(tx,body):checkout(tx,body))
  send(200,sig?{received:true}:result)
 }catch(e){
  const code=e.status||500
  send(code,{error:code===409?'This invoice needs review. Contact ApplePai before paying.':code===503?'Online checkout is not available yet.':'Unable to confirm payment. Check the status before retrying.'})
 }
}
