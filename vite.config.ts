import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: { assetsInlineLimit: 0 }, // the API's security policy does not allow inlined fonts
  server: { host: '127.0.0.1', port: 5173, strictPort: true, proxy: { '/api': process.env.API ?? 'http://127.0.0.1:4000' } }
});
