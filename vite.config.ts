import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 5180,
        strictPort: true,
        host: '0.0.0.0',
        proxy: {
          '/api': {
            target: 'http://localhost:5050',
            changeOrigin: true,
          },
        },
      },
      plugins: [react()],
      optimizeDeps: {
        include: ["pdfjs-dist/build/pdf", "pdfjs-dist/build/pdf.worker"]
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
