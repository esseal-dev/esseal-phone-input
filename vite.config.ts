import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import dts from 'vite-plugin-dts';

export default defineConfig({
  build: {
    lib: {
      entry: {
        index: resolve(__dirname, 'src/index.ts'),
        'core/index': resolve(__dirname, 'src/core/index.ts'),
        'flags/index': resolve(__dirname, 'src/flags/index.ts'),
        'flags/sprite': resolve(__dirname, 'src/flags/sprite.ts'),
        'flags/svg': resolve(__dirname, 'src/flags/svg.ts'),
        'adapters/libphonenumber': resolve(__dirname, 'src/adapters/libphonenumber.ts'),
        'adapters/libphonenumberFactory': resolve(
          __dirname,
          'src/adapters/libphonenumberFactory.ts'
        ),
        'react/index': resolve(__dirname, 'src/react/index.tsx'),
        'web-component/index': resolve(__dirname, 'src/web-component/index.ts'),
      },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) =>
        format === 'es' ? `${entryName}.js` : `${entryName}.cjs`,
      cssFileName: 'style',
    },
    rollupOptions: {
      external: [
        'libphonenumber-js',
        /^libphonenumber-js\/.*/,
        'react',
        'react-dom',
        'react/jsx-runtime',
      ],
    },
    sourcemap: true,
    emptyOutDir: true,
  },
  plugins: [
    dts({
      include: ['src'],
      rollupTypes: false,
      tsconfigPath: './tsconfig.json',
    }),
  ],
});
