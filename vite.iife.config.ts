import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(__dirname, 'src/index.ts'),
      name: 'EssealPhoneInput',
      formats: ['iife'],
      fileName: () => 'esseal-phone-input.iife.js',
      cssFileName: 'style',
    },
    sourcemap: true,
    emptyOutDir: false,
  },
});
