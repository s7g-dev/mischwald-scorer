import { defineConfig } from 'vitest/config';
import basicSsl from '@vitejs/plugin-basic-ssl';

import { cloudflare } from "@cloudflare/vite-plugin";

// Cross-origin isolation lets onnxruntime use several threads. A production host must send the same headers.
const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' };

export default defineConfig({
  plugins: [basicSsl(), cloudflare()],
  server: { host: true, headers },
  preview: { headers },
  build: {
    chunkSizeWarningLimit: 15000, // opencv.js is ~10 MB
    // onnxruntime starts its thread workers from its own file; bundled with the app they would run main.ts and hang.
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'ort', test: /onnxruntime-web/ }] } } },
  },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
