// Use disposable browser contexts and local production builds only.
import {preview} from 'vite'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const roles=['public','admin','partner','developer','distributor']
const releases=process.argv.slice(2)
assert(releases.length===2,'Pass current and previous build directories')
const changed=new Set()
let browser
async function serve(root){
  return preview({build:{outDir:root},preview:{host:'127.0.0.1',port:4397,strictPort:true,open:false,allowedHosts:['localhost','.localhost']},
    plugins:[{name:'local-update',configurePreviewServer(server){
      server.middlewares.use((req,res,next)=>{
        if(req.url==='/sw.js'&&changed.has(req.headers.host)){
          res.setHeader('Content-Type','text/javascript')
          res.end(worker+'\n// New build')
        }else next()
      })
    }}]})
}
let server=await serve(releases[0])
const base='http://localhost:4397'
const worker=await (await fetch(base+'/sw.js')).text()
async function open(role){
 const context=await browser.newContext()
 await context.route('**/*',route=>new URL(route.request().url()).hostname.endsWith('localhost')?route.continue():route.abort())
 const page=await context.newPage()
 page.setDefaultTimeout(20000)
 const host=(role==='public'?'':role+'.')+'localhost:4397'
 const url='http://'+host+(role==='public'?'/':'/'+role)
 await page.goto(url,{waitUntil:'domcontentloaded'})
 await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
 const manifest=await page.locator('link[rel=manifest]').getAttribute('href')
 assert.equal(manifest,'/apps/'+role+'/app.webmanifest')
 await page.waitForFunction(()=>document.body.innerText.length>60)
 return {context,page,host,url}
}
try{
 browser=await chromium.launch({headless:true})
 for(const role of roles){
   const {context,page,host,url}=await open(role)
   changed.add(host)
   await page.evaluate(async()=>{await (await navigator.serviceWorker.ready).update()})
   const panel=page.getByLabel('ApplePai update')
   await panel.waitFor()
   await Promise.all([page.waitForEvent('domcontentloaded'),panel.getByText('Reload').click()])
   await page.waitForFunction(()=>navigator.serviceWorker.controller!==null)
   const paths=await page.evaluate(async()=>Promise.all((await caches.keys()).filter(k=>k.startsWith('applepai-')).map(async k=>(await (await caches.open(k)).keys()).map(r=>new URL(r.url).pathname))))
   assert.deepEqual(paths.flat(),['/offline.html'])
   await context.setOffline(true)
   await page.goto(url+'?offline=1',{waitUntil:'domcontentloaded'})
   await page.getByText('Reconnect to load this page.').waitFor()
   await context.close()
   console.log(role,'manifest, update acceptance, cache and offline fallback passed')
 }
 await server.close()
 changed.clear()
 server=await serve(releases[1])
 for(const role of roles){
   const {context}=await open(role)
   await context.close()
   console.log('Previous build entry passed',role)
 }
}finally{await browser?.close();await server.close()}
