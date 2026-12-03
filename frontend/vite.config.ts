import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Dev proxy: /api -> backend at http://localhost:3001 (avoids CORS in dev).
// In production, set VITE_API_URL to the backend URL; the app defaults to ""
// so the Vite proxy (or same-origin serving) is used.
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
});
