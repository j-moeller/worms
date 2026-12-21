// `npm run build`: the game as one bundled, tree-shaken, minified script in dist/, with the page and the styles.
// dist/ runs from any static host, and from the file system (a classic script, no modules).
import { build } from 'esbuild';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';

const out = 'dist';
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });
const result = await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  format: 'iife',
  target: 'es2022',
  minify: !process.argv.includes('--debug'),
  sourcemap: true,
  treeShaking: true,
  metafile: true,
  outfile: `${out}/app.js`,
  logLevel: 'warning',
});
const page = await readFile('index.html', 'utf8');
const entry = '<script type="module" src="src/main.js"></script>';
if (!page.includes(entry)) throw new Error(`index.html does not load ${entry}`);
await writeFile(`${out}/index.html`, page.replace(entry, '<script src="app.js"></script>'));
await cp('css', `${out}/css`, { recursive: true });
const inputs = Object.keys(result.metafile.inputs);
const bytes = result.metafile.outputs[`${out}/app.js`].bytes;
console.log(`dist/app.js: ${(bytes / 1024).toFixed(1)} kB from ${inputs.length} modules`);
