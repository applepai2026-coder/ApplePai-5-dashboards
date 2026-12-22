import {designs} from '../src/features/siteDesigns.js'

export function siteBriefs(){
 return {
  name:'salon-design-briefs',
  generateBundle(){
   const source='https://github.com/applepai2026-coder/ApplePai-5-dashboards/blob/'+(process.env.VERCEL_GIT_COMMIT_SHA||'main')+'/crm-preview/src/'
   for(const d of designs){
    const files=['public-ui/pages/HomePage.tsx','public-ui/components/DesignHero.tsx','public-ui/components/SalonSlides.tsx','adl/site-designs.css','adl/client.css','adl/atelier.css']
    this.emitFile({type:'asset',fileName:'designs/'+d.code+'.html',source:`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>ApplePai · ${d.name} · ${d.code}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f4f4fc;color:#16152c;font:16px/1.5 system-ui}
main{margin:auto;max-width:1020px;display:grid;grid-template-columns:1fr minmax(0,390px);align-items:center;padding:32px;gap:40px}
h1{font:600 clamp(36px,5vw,64px)/1.05 system-ui;letter-spacing:-.055em;margin:.4em 0}
b,a{color:#5538bb}a{display:block;overflow-wrap:anywhere;padding:4px 0}iframe{width:100%;height:min(84dvh,844px);border:5px solid #242138;border-radius:28px;box-shadow:0 18px 46px #22204424}
@media(max-width:750px){main{display:flex;flex-direction:column;padding:14px;gap:16px}iframe{order:-1;max-width:390px;height:72dvh}}
</style><main><section>
<b>ApplePai / Public site / ${d.code}</b><h1>${d.name}</h1>
<strong>${d.fee?'₹'+d.fee.toLocaleString('en-IN')+' one-time design fee':'Included with CRM'}</strong>
<p>${d.brief}</p>
<h2>Implementation brief for Codex</h2>
<p>Apply design ${d.code} to the salon’s public site using the linked components and styles. Set the design in the project configuration instead of requiring a query parameter. Use the salon’s brand, content and photos. Preserve all routes, features, accessibility, booking logic, authentication and integrations. Exclude demo accounts, sample data and preview storage. Check mobile and desktop layouts.</p>
${files.map(f=>'<a href="'+source+f+'">'+f+'</a>').join('')}
</section><iframe title="Interactive salon preview" src="/crm-preview/app/?gallery=1&amp;design=${d.code}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe></main></html>`})
   }
  }
 }
}
