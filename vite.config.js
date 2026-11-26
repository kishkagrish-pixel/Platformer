import { defineConfig } from 'vite';

export default defineConfig({
  // Относительные пути: сборку можно открыть с любого хостинга/подпапки.
  base: './',
  server: {
    host: true, // доступ с телефона по IP в локальной сети
    port: 5173,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1600, // Phaser сам по себе ~1.2 МБ
    rollupOptions: {
      output: {
        manualChunks: {
          phaser: ['phaser'],
        },
      },
    },
  },
});
