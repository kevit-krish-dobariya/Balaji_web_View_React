import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves this repo (Balaji_web_View_React) as a project page
// under /Balaji_web_View_React/, so every asset/route path needs that prefix
// baked in at build time. It must match the repo name exactly.
export default defineConfig({
  base: '/Balaji_web_View_React/',
  plugins: [react()],
  server: {
    port: 4400,
  },
})
