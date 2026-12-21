// The game's bundle, as the build (scripts/build.ts) and the development server (scripts/serve.ts) make it: every
// module from src/main.ts on, in one classic script (an IIFE: it also runs from file://), modules and exports
// nothing uses left out (tree shaking).
import type { BuildOptions } from 'esbuild';

export const ENTRY = 'src/main.ts';

export const buildOptions = ({ minify }: { minify: boolean }): BuildOptions => ({
  entryPoints: [ENTRY],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  platform: 'browser',
  treeShaking: true,
  minify,
  legalComments: 'none',
  logLevel: 'warning',
});
