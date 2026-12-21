// Local-only layout exercise. No deployment settings, live sessions or external requests.
import {preview} from 'vite'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {buildPractice} from './practiceData.js'
import {scope,members} from '../server/domain.js'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const root=process.argv[2]||'dist'
const {db,prefs}=buildPractice({Distributor:'dist',Partner:'rep',Developer:'dev'})
const roles=['public','admin','distributor','partner','developer','crm-preview']
const server=await preview({build:{outDir:root},preview:{host:'127.0.0.1',port:4398,strictPort:true,open:false,allowedHosts:['localhost','.localhost']}})
let browser
const errors=[]
try{
 browser=await chromium.launch({headless:true})
 const run=async role=>{
   const host=role==='public'||role==='crm-preview'?'localhost':role+'.localhost'
   const origin='http://'+host+':4398'
   const context=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block'})
   const page=await context.newPage()
   page.setDefaultTimeout(30000)
   page.on('pageerror',e=>errors.push(role+' '+e.message.slice(0,120)))
   const me=members(db).find(u=>u.role.toLowerCase()===role)
   await context.route('**/*',route=>{
     const url=new URL(route.request().url())
     if(url.origin!==origin)return route.abort()
     if(url.pathname.startsWith('/api/'))return route.fulfill({json:{}})
     if(me&&url.pathname.startsWith('/assets/BusinessAccess-')&&url.pathname.endsWith('.js')){
       const fixture={me,data:scope(db,me,prefs),practice:true}
       return route.fulfill({contentType:'application/javascript',body:'const remote='+JSON.stringify(fixture)+';export default function Fixture({children}){return {...children,props:{...children.props,remote}}}'})
     }
     if(url.pathname.startsWith('/crm-preview/app/')&&!url.pathname.includes('.')&&!url.search){
       return route.fulfill({contentType:'text/html',body:readFileSync(root+'/crm-preview/app/index.html','utf8').replace('<head>',"<head><script>history.replaceState(null,'',location.pathname+'?gallery=1')</script>")})
     }
     return route.continue()
   })
   try{
     for(const [width,height] of [[390,844],[820,1180],[1440,900]]){
       await page.setViewportSize({width,height})
       for(const part of role==='crm-preview'?['admin','manager','staff','client']:['']){
         const path=role==='public'?'/':part?'/crm-preview/'+part:'/'+role
         await page.goto(origin+path,{waitUntil:'domcontentloaded'})
         const main=part?page.frameLocator('iframe[title$="salon CRM"]'):page
         await main.locator('body').getByText(part?'ApplePai':role==='public'?'Request a demo':/Projects/i,{exact:false}).first().waitFor({state:'attached'})
         await page.waitForTimeout(550)
         const info=await main.locator('body').evaluate(b=>({size:b.innerText.length,overflow:document.documentElement.scrollWidth-innerWidth}))
         console.log(role,part,width,info)
         assert(info.size>80&&info.overflow<=2)
         if(role==='public')assert.equal(await page.locator('video').count(),4)
       }
     }
   }finally{await context.close()}
 }
 for(const pair of [roles.slice(0,2),roles.slice(2,4),roles.slice(4)])await Promise.allSettled(pair.map(async role=>{
   try{await run(role)}catch(e){errors.push(role+' '+e.message.slice(0,180))}
 }))
 assert.deepEqual(errors,[])
}finally{await browser?.close();await server.close()}
