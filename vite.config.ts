import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';
import { VitePWA } from 'vite-plugin-pwa';
import { cloudflare } from '@cloudflare/vite-plugin';

// Cross-origin isolation lets onnxruntime use several threads. A production host must send the same headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

// onnxruntime starts its thread workers from its own file; bundled with the app or the detection worker they would run that code and hang.
const output = { codeSplitting: { groups: [{ name: 'ort', test: /onnxruntime-web/ }] } };

export default defineConfig({
  plugins: [
    basicSsl(),
    cloudflare(),
    VitePWA({
      registerType: 'prompt', // a reload loses the forest, so the user decides when to update
      injectRegister: false, // src/pwa.ts registers after startup
      includeManifestIcons: false, // the glob below already has them
      manifest: {
        name: 'Mischwald Scorer',
        short_name: 'Mischwald',
        description: 'Zählt die Punkte eurer Mischwald-Partie mit der Handykamera.',
        lang: 'de',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        theme_color: '#17211a',
        background_color: '#17211a',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // everything the app loads: a file type missing here does not work offline
        globPatterns: ['**/*.{html,js,css,wasm,onnx,json,svg,png}'],
        globIgnores: ['wrangler.json'], // not served, and one 404 fails the whole install
        maximumFileSizeToCacheInBytes: 20_000_000, // the opencv chunk is 15.6 MB
      },
    }),
  ],
  server: { host: true, headers },
  preview: { headers },
  build: {
    chunkSizeWarningLimit: 15000, // opencv.js is ~10 MB
    rolldownOptions: { output },
  },
  worker: { format: 'es', rolldownOptions: { output } },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
