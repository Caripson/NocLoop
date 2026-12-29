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
      rollupOptions: {
        input: entries.map((x) => resolve(x, 'index.html')),
        output: {
          // The HTML and link previews share these same example images.
          // Only the files referenced by the bundled site are ever emitted.
          assetFileNames: ({ names }) =>
            names.some((name) => /^(patrol|incident|recovery)-(en|sv)(-light)?\.webp$/.test(name))
              ? 'screens/[name][extname]'
              : 'assets/[name]-[hash][extname]',
        },
      },
    },
  }
})
