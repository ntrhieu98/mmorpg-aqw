import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    host: '127.0.0.1',
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/@esotericsoftware/spine')) return 'vendor-spine';
          if (id.includes('node_modules/pixi.js')) return 'vendor-pixi';
          if (id.includes('node_modules/@rive-app')) return 'vendor-rive';
          if (id.includes('node_modules/@colyseus')) return 'vendor-colyseus';
          if (id.includes('node_modules/react') || id.includes('node_modules/zustand')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
});
