// `npm run build`: the game as one bundled, tree-shaken, minified script in dist/, with the page and the minified styles.
// dist/ runs from any static host, and from the file system (a classic script, no modules). It also gets
// dist/wormlab.html: the same game in one file, styles and script inside, to pass around and open anywhere.
//   --debug     not minified
//   --analyze   what the bundle is made of, module by module
// Types and lint are not checked here: `npm run check` runs them first.
import { analyzeMetafile, build, transform } from 'esbuild';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { buildOptions } from './bundle.ts';

const out = 'dist';
const minify = !process.argv.includes('--debug');
const common = buildOptions({ minify });
/** CSS, minified unless --debug (on its own: an @import stays an @import) */
const small = async (text: string): Promise<string> => (minify ? (await transform(text, { loader: 'css', minify: true, logLevel: 'warning' })).code : text);
const css = async (path: string): Promise<string> => small(await readFile(path, 'utf8'));

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

/* ---------- the page with its files ---------- */
const result = await build({ ...common, sourcemap: true, metafile: true, outfile: `${out}/app.js` });
const page = await readFile('index.html', 'utf8');
const entry = '<script src="app.js"></script>';
/** replaces one piece of the page, which must be there */
const swap = (html: string, from: string, to: string): string => {
  if (!html.includes(from)) throw new Error(`index.html has no ${from}`);
  return html.replace(from, () => to);
};
// the page is the same as in development: it loads app.js
if (!page.includes(entry)) throw new Error(`index.html has no ${entry}`);
await writeFile(`${out}/index.html`, page);
for (const f of await readdir('css', { recursive: true })) {
  if (!f.endsWith('.css')) continue;
  await mkdir(dirname(join(out, 'css', f)), { recursive: true });
  await writeFile(join(out, 'css', f), await css(join('css', f)));
}
const inputs = Object.keys(result.metafile.inputs);
const bytes = result.metafile.outputs[`${out}/app.js`].bytes;
console.log(`dist/app.js: ${(bytes / 1024).toFixed(1)} kB from ${inputs.length} modules`);
if (process.argv.includes('--analyze')) console.log(await analyzeMetafile(result.metafile));

/* ---------- the same in one file ---------- */
// The colour plans become data: URLs (a plan's @import of another plan is put in its place), handed to the style
// picker through WORMLAB_PLANS; the main stylesheet and the script go inline.
/** a plan's stylesheet with the plans it imports put in */
const plan = async (id: string): Promise<string> => {
  const own = await readFile(`css/styles/plan-${id}.css`, 'utf8');
  let text = own;
  for (const m of own.matchAll(/@import url\("plan-([a-z]+)\.css"\);?/g)) text = text.replace(m[0], await plan(m[1]));
  return text;
};
const ids = (await readdir('css/styles')).flatMap((f) => /^plan-([a-z]+)\.css$/.exec(f)?.[1] ?? []);
const plans: Record<string, string> = {};
for (const id of ids) plans[id] = 'data:text/css;base64,' + Buffer.from(await small(await plan(id))).toString('base64');
const single = await build({ ...common, write: false, define: { WORMLAB_PLANS: JSON.stringify(plans) } });
// a script inside the page must not close its own tag
const script = single.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1');
const style = (await css('css/style.css')).replace(/<\/(style)/gi, '<\\/$1');
let one = swap(page, '<link rel="stylesheet" href="css/style.css">', `<style>\n${style}</style>`);
one = swap(one, '<link rel="stylesheet" href="css/styles/plan-b.css" id="style-plan">', `<link rel="stylesheet" href="${plans.b}" id="style-plan">`);
one = swap(one, entry, `<script>\n${script}</script>`);
await writeFile(`${out}/wormlab.html`, one);
console.log(`dist/wormlab.html: ${(Buffer.byteLength(one) / 1024).toFixed(1)} kB, one file`);
