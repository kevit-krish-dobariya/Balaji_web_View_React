import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves this repo under /Balaji_web_View/ (a project page,
// not a custom domain or user/org page), so every asset/route path needs
// that prefix baked in at build time — same reason the Angular version
// was built with --base-href=/Balaji_web_View/.
export default defineConfig({
  base: '/Balaji_web_View/',
  plugins: [react()],
  server: {
    port: 4400,
  },
})
