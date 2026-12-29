import { defineConfig } from 'vite'
import { resolve } from 'node:path'
export default defineConfig(({ mode }) => {
  const local = mode === 'localapp'
  const entries = local
    ? ['local']
    : [
        '',
        'en',
        'app',
        'demo',
        'theme',
        'translate',
        'guide',
        'en/guide',
        'about',
        'en/about',
        'sv',
        'sv/guide',
        'sv/about',
      ]
  return {
    base: './',
    envDir: false,
    publicDir: false,
    server: { host: '127.0.0.1', fs: { deny: ['**/.env', '**/.env.*', '**/*.key', '**/.git/**'] } },
    preview: { host: '127.0.0.1' },
    build: {
      outDir: local ? 'dist-local' : 'dist',
      target: 'es2022',
      assetsInlineLimit: 0,
      chunkSizeWarningLimit: 1300,
      rollupOptions: { input: entries.map((x) => resolve(x, 'index.html')) },
    },
  }
})
