import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS === 'true' ? '/the-prime-society-media/' : '/',
  build: {
    target: 'esnext',
    rollupOptions: {
      input: {
        main: 'index.html',
        tvOutput: 'tv-output-template.html'
      }
    }
  }
});
