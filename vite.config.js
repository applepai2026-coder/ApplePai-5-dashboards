import { defineConfig, loadEnv } from 'vite'
import {siteBriefs} from './scripts/siteBriefs.js'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// The frame has its own history router. Serve its entry on deep links
// before Vite's catch-all can return the five-dashboard application.
function mountCRM(server) {
  server.middlewares.use((request, response, next) => {
    const path = request.url.split('?')[0]
    if (/^\/crm-preview\/app(?:\/[^.]*)?$/.test(path)) {
      request.url = '/crm-preview/app/index.html'
    }
    next()
  })
}

export default defineConfig({
  plugins: [
    siteBriefs(),
    {name:'version-offline-worker', apply:'build', async writeBundle({dir},bundle){
      const {appendFile}=await import('node:fs/promises')
      const entry=Object.values(bundle).find(file=>file.type==='chunk'&&file.isEntry)
      if(entry&&dir)await appendFile(dir+'/sw.js','\n// Release '+entry.fileName+'\n')
    }},
    {name:'business-api',configureServer(server){
      const env=loadEnv(server.config.mode,server.config.root,'')
      for(const key of ['VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY','DATABASE_URL','CLOUDINARY_URL','SUPABASE_SECRET_KEY','SUPABASE_SERVICE_ROLE_KEY','APPLEPAI_ADMIN_EMAIL','APPLEPAI_VAULT_KEY']) if(env[key])process.env[key]=env[key]
      server.middlewares.use('/api/checkout',async(req,res)=>{
        const handler=await server.ssrLoadModule('/api/checkout.js')
        await handler.default(req,res)
      })
      for(const route of ['business','public','owner'])server.middlewares.use('/api/'+route,async(req,res)=>{
        try{
          let body=''
          req.setEncoding('utf8')
          for await(const chunk of req){body+=chunk;if(body.length>4400000)throw Error()}
          req.body=JSON.parse(body)
          const handler=await server.ssrLoadModule('/api/'+route+'.js')
          if(route==='owner'){res.status=n=>{res.statusCode=n;return res};res.json=v=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(v))}}
          await handler.default(req,res)
        }catch{res.statusCode=400;res.end('{}')}
      })
    }},
    react(), tailwindcss(),
    { name: 'crm-frame', configureServer: mountCRM, configurePreviewServer: mountCRM },
  ],
})
