import { defineConfig } from 'vite'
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
    react(), tailwindcss(),
    { name: 'crm-frame', configureServer: mountCRM, configurePreviewServer: mountCRM },
  ],
})
