import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Use relative base so the PWA works identically on GitHub Pages (/Trip-App-by-DaValid/)
// as well as root deployments (Cloudflare Pages, Vercel, Netlify).
export default defineConfig({
  base: './',
  plugins: [react()],
});
