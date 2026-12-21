// `npm run build`: the game as one bundled, tree-shaken, minified script in dist/, with the page and the styles.
// dist/ runs from any static host, and from the file system (a classic script, no modules). It also gets
// dist/wormlab.html: the same game in one file, styles and script inside, to pass around and open anywhere.
import { build } from 'esbuild';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';

const out = 'dist';
const minify = !process.argv.includes('--debug');
/** @type {import('esbuild').BuildOptions} */
const common = { entryPoints: ['src/main.js'], bundle: true, format: 'iife', target: 'es2022', minify, treeShaking: true, logLevel: 'warning' };

await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

/* ---------- the page with its files ---------- */
const result = await build({ ...common, sourcemap: true, metafile: true, outfile: `${out}/app.js` });
const page = await readFile('index.html', 'utf8');
const entry = '<script type="module" src="src/main.js"></script>';
/** replaces one piece of the page, which must be there @param {string} html @param {string} from @param {string} to */
const swap = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`index.html has no ${from}`);
  return html.replace(from, () => to);
};
await writeFile(`${out}/index.html`, swap(page, entry, '<script src="app.js"></script>'));
await cp('css', `${out}/css`, { recursive: true });
const inputs = Object.keys(result.metafile.inputs);
const bytes = result.metafile.outputs[`${out}/app.js`].bytes;
console.log(`dist/app.js: ${(bytes / 1024).toFixed(1)} kB from ${inputs.length} modules`);

/* ---------- the same in one file ---------- */
// The colour plans become data: URLs (a plan's @import of another plan is put in its place), handed to the style
// picker through WORMLAB_PLANS; the main stylesheet and the script go inline.
/** a plan's stylesheet with the plans it imports put in @param {string} id @returns {Promise<string>} */
const plan = async (id) => {
  const css = await readFile(`css/styles/plan-${id}.css`, 'utf8');
  let text = css;
  for (const m of css.matchAll(/@import url\("plan-([a-z]+)\.css"\);?/g)) text = text.replace(m[0], await plan(m[1]));
  return text;
};
const ids = (await readdir('css/styles')).map((f) => /^plan-([a-z]+)\.css$/.exec(f)).filter(Boolean).map((m) => m[1]);
/** @type {Record<string, string>} */
const plans = {};
for (const id of ids) plans[id] = 'data:text/css;base64,' + Buffer.from(await plan(id)).toString('base64');
const single = await build({ ...common, write: false, define: { WORMLAB_PLANS: JSON.stringify(plans) } });
// a script inside the page must not close its own tag
const script = single.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1');
const style = (await readFile('css/style.css', 'utf8')).replace(/<\/(style)/gi, '<\\/$1');
let one = swap(page, '<link rel="stylesheet" href="css/style.css">', `<style>\n${style}</style>`);
one = swap(one, '<link rel="stylesheet" href="css/styles/plan-b.css" id="style-plan">', `<link rel="stylesheet" href="${plans.b}" id="style-plan">`);
one = swap(one, entry, `<script>\n${script}</script>`);
await writeFile(`${out}/wormlab.html`, one);
console.log(`dist/wormlab.html: ${(Buffer.byteLength(one) / 1024).toFixed(1)} kB, one file`);
