import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The components import types from ../shared, which sits outside this folder,
// so the dev server is allowed to read the repo root.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, fs: { allow: ['..'] } },
});
