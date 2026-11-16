import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm'],
  outDir: 'dist',
  clean: true,
  // Bundle the shared package's TypeScript source into the server build.
  noExternal: ['@group22/shared'],
});
