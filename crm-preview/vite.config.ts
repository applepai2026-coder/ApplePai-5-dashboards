import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'

// This build is a static guest of the public site. Never import the salon
// server plugin, its environment or its root-scoped service worker.
export default defineConfig({
  base: '/crm-preview/app/',
  envDir: false,
  envPrefix: 'CRM_PREVIEW_PUBLIC_',
  publicDir: false,
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    outDir: '../public/crm-preview/app',
    emptyOutDir: true,
  },
})
