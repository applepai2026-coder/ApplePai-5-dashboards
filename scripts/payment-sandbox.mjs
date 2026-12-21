// Local checkout only. No production settings or database connections.
import {readFileSync,existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {randomUUID,randomBytes,createHmac} from 'node:crypto'
import {parseEnv} from 'node:util'
import assert from 'node:assert/strict'
import {checkoutFixture} from './checkoutFixture.js'
import {preview} from 'vite'
import {serveCheckout} from '../api/checkout.js'
import {paymentMode} from '../server/paymentMode.js'
import {shareLink} from '../server/checkout.js'

const dry=process.argv.includes('--check')
const file='.env.razorpay-test'
if(!dry&&!existsSync(file))throw Error('Create .env.razorpay-test following PAYMENTS.md first.')
const keys=dry?{RAZORPAY_KEY_ID:'rzp_test_fixture',RAZORPAY_KEY_SECRET:'fixture'}:parseEnv(readFileSync(file,'utf8'))
assert(!process.env.VERCEL&&!process.env.VERCEL_ENV,'Use a local terminal')
for(const k of Object.keys(process.env))if(k.startsWith('VITE_'))delete process.env[k]
Object.assign(process.env,{APPLEPAI_PAYMENT_MODE:'test',APPLEPAI_CHECKOUT_ENABLED:'true',DATABASE_URL:'memory:checkout',
 RAZORPAY_KEY_ID:keys.RAZORPAY_KEY_ID||'',RAZORPAY_KEY_SECRET:keys.RAZORPAY_KEY_SECRET||'',
 RAZORPAY_WEBHOOK_SECRET:randomBytes(32).toString('hex')})
assert.equal(paymentMode(),'test','Only Razorpay test keys are supported.')
const {pg,database,sql}=await checkoutFixture()
const url='http://localhost:4388'
const links=[]
for(const name of ['Sunrise','Orchid','Meadow']){
 const sale={id:randomUUID(),lead:randomUUID(),status:'Approved'}
 const lead={id:sale.lead,name:name+' Salon · Test',owner:'Demo owner',phone:''}
 for(const [kind,r] of [['deals',sale],['invoices',{id:sale.id,amount:60000}],['leads',lead]])
   await sql`insert into applepai_ops.records(kind,id,position,body) values(${kind},${r.id},0,${sql.json(r)})`
 links.push((await shareLink(sql,{s:{deals:[sale]}},{role:'Admin'},sale.id)).link)
}
const server=await preview({configFile:false,envDir:false,publicDir:false,build:{outDir:'.vercel/payment-build'},preview:{host:'localhost',port:4388,strictPort:true,cors:false},
 plugins:[{name:'local-test-checkout',configurePreviewServer(vite){
  vite.middlewares.use((req,res,next)=>{
   if(req.headers.host!=='localhost:4388'||req.headers.origin&&req.headers.origin!==url){res.writeHead(403);res.end();return}
   if(req.url==='/api/checkout')return serveCheckout(req,res,database)
   if(req.url.startsWith('/api/')||req.url==='/sw.js'){res.writeHead(404);res.end();return}
   next()
  })
 }}]})

if(dry){
 try{
   for(const link of links){
     const result=await fetch(url+'/api/checkout',{method:'POST',body:JSON.stringify({op:'status',link})})
     const data=await result.json()
     assert.equal(data.status,'ready')
     assert.equal(data.test,true)
     assert.equal(data.amount,60000)
   }
   console.log('Three isolated checkout pages ready. No gateway requests sent.')
   if(process.env.PLAYWRIGHT_PATH){
     const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH)
     const browser=await chromium.launch({headless:true})
     const original=globalThis.fetch
     let n=0
     globalThis.fetch=async(url,options)=>{
       if(!String(url).startsWith('https://api.razorpay.com/'))return original(url,options)
       if(options.method==='POST')return Response.json({id:'order_'+ ++n,amount:6000000,currency:'INR'})
       if(url.endsWith('/payments'))return Response.json({items:[]})
       return Response.json({id:'pay_'+n,order_id:'order_'+n,status:'captured',captured:true,amount:6000000,currency:'INR',amount_refunded:0})
     }
     try{
       for(const [i,width] of [390,820,1440].entries()){
         const page=await browser.newPage({viewport:{width,height:900}})
         const order='order_'+(i+1),payment='pay_'+(i+1)
         const result={razorpay_order_id:order,razorpay_payment_id:payment,razorpay_signature:createHmac('sha256','fixture').update(order+'|'+payment).digest('hex')}
         await page.addInitScript(value=>{window.Razorpay=class{constructor(options){this.open=()=>options.handler(value)}}},result)
         await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort())
         page.on('pageerror',error=>console.warn(error.message))
         await page.goto(url+'/pay#'+links[i])
         await page.getByRole('button',{name:/Test payment/}).click({timeout:20000})
         await page.getByText('Download test receipt').waitFor({timeout:10000})
         assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
         await page.reload()
         await page.getByText('Download test receipt').waitFor({timeout:10000})
         console.log(width,'px simulated checkout and receipt recovery passed')
         await page.close()
       }
     }finally{globalThis.fetch=original;await browser.close()}
   }
 }finally{await server.close();await pg.close()}
}else{
 console.log('Test mode only. Stop with Ctrl+C to discard the local database.')
 for(const link of links)console.log(url+'/pay#'+link)
}
