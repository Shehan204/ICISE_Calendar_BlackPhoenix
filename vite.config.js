import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The app is served at /ByBlackPhoenix/ (e.g. https://<your-tunnel>/ByBlackPhoenix/).
// `npm run dev` proxies the API to the admin port of a running `npm start`.
export default defineConfig({
  base: '/ByBlackPhoenix/',
  plugins: [react()],
  server: {
    proxy: { '/ByBlackPhoenix/api': { target: 'http://localhost:8081', changeOrigin: true } },
  },
})
