import {preview} from 'vite'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {scope,members} from '../server/domain.js'

// Render only synthetic role responses, with all non-local requests blocked.
export async function checkViews(db){
 const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH)
 const server=await preview({configFile:false,envDir:false,build:{outDir:'.vercel/payment-build'},preview:{host:'127.0.0.1',port:4398,strictPort:true,open:false,allowedHosts:['localhost','.localhost']}})
 let browser
 try{
  browser=await chromium.launch({headless:true})
  for(const me of members(db)){
   const role=me.role.toLowerCase(),origin='http://'+role+'.localhost:4398'
   const page=await browser.newPage({serviceWorkers:'block',reducedMotion:'reduce'})
   const errors=[]
   page.on('pageerror',error=>errors.push(error.message.slice(0,120)))
   await page.route('**/*',route=>{
     const url=new URL(route.request().url())
     if(url.origin!==origin||url.pathname.startsWith('/api/'))return route.abort()
     if(url.pathname.startsWith('/assets/BusinessAccess-')&&url.pathname.endsWith('.js')){
       const fixture={me,data:scope(db,me,{}),practice:true}
       return route.fulfill({contentType:'application/javascript',body:'const remote='+JSON.stringify(fixture)+';export default function Fixture({children}){return {...children,props:{...children.props,remote}}}'})
     }
     return route.continue()
   })
   for(const width of [390,1440]){
     await page.setViewportSize({width,height:900})
     await page.goto(origin+'/'+role+(role==='admin'?'/invoices':'/earnings'))
     const expected={admin:'Test transaction',partner:'₹7,000 eligible',developer:'₹10,000 pending',distributor:'₹3,000'}[role]
     await page.getByText(expected,{exact:false}).first().waitFor({state:'attached',timeout:6000}).catch(()=>{})
     const body=await page.locator('body').innerText()
     console.log(role,width,'checking',expected)
     assert.deepEqual(errors,[])
     assert(body.includes(expected))
     if(role==='distributor')assert(/Your pending\s*₹3,000/.test(body)&&/Partners pending\s*₹7,000/.test(body))
     if(role==='admin')assert(/Received\s*₹60,000/.test(body)&&/Outstanding\s*₹0/.test(body))
   }
   await page.close()
  }
 }finally{await browser?.close();await server.close()}
}
