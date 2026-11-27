import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: { host: '0.0.0.0', proxy: { '/api': 'http://localhost:5000', '/files': 'http://localhost:5000', '/share': 'http://localhost:5000' } },
  build: { outDir: '../dist', emptyOutDir: true }
});
