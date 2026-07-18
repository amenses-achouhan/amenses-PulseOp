import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dts from 'vite-plugin-dts';
import * as path from 'path';
export default defineConfig(() => ({
  root: import.meta.dirname,
  cacheDir: '../../node_modules/.vite/libs/feature',
  plugins: [
    react(),
    dts({
      entryRoot: 'src',
      tsconfigPath: path.join(import.meta.dirname, 'tsconfig.lib.json'),
    }),
    dts({
      entryRoot: 'src',
      tsconfigPath: path.join(import.meta.dirname, 'tsconfig.lib.json'),
    }),
    dts({
      entryRoot: 'src',
      tsconfigPath: path.join(import.meta.dirname, 'tsconfig.lib.json'),
    }),
    dts({
      entryRoot: 'src',
      tsconfigPath: path.join(import.meta.dirname, 'tsconfig.lib.json'),
    }),
    dts({
      entryRoot: 'src',
      tsconfigPath: path.join(import.meta.dirname, 'tsconfig.lib.json'),
    }),
  ],
  // Uncomment this if you are using workers.
  // worker: {
  //  plugins: [],
  // },
  // Configuration for building your library.
  // See: https://vite.dev/guide/build.html#library-mode
  build: {
    emptyOutDir: true,
    transformMixedEsModules: true,
    entry: 'src/index.ts',
    name: '@org/feature',
    fileName: 'index',
    formats: ['es' as const],
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    entry: 'src/index.ts',
    name: '@org/feature',
    fileName: 'index',
    formats: ['es' as const],
    external: ["'react'", "'react-dom'", "'react/jsx-runtime'"],
    transformMixedEsModules: true,
    entry: 'src/index.ts',
    name: '@org/feature',
    fileName: 'index',
    formats: ['es' as const],
    external: ["'react'", "'react-dom'", "'react/jsx-runtime'"],
    transformMixedEsModules: true,
    entry: 'src/index.ts',
    name: '@org/feature',
    fileName: 'index',
    formats: ['es' as const],
    external: ["'react'", "'react-dom'", "'react/jsx-runtime'"],
    transformMixedEsModules: true,
    lib: {
      entry: 'src/index.ts',
      name: '@org/feature',
      fileName: 'index',
      formats: ['es' as const],
    },
    rolldownOptions: {
      external: ["'react'", "'react-dom'", "'react/jsx-runtime'"],
    },
    outDir: './dist',
    reportCompressedSize: true,
    commonjsOptions: { transformMixedEsModules: true },
  },
}));
