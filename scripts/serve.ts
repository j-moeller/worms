// `npm run dev`: the game at http://localhost:8000, bundled from the TypeScript sources on every request (esbuild,
// incremental: a rebuild takes milliseconds, so a reload always shows the sources as they are). The page loads
// app.js, as in dist/. Any other src/<name>.js is that module (src/<name>.ts) bundled as an ES module, for the pages
// in concepts/ (they import ../src/graph.js). The rest is served from the files as they are.
import { context, type BuildContext, type BuildOptions } from 'esbuild';
import { createServer } from 'node:http';
import { access, readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { buildOptions } from './bundle.ts';

const root = resolve('.');
const port = Number(process.env.PORT) || 8000;
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

/** one incremental build per bundle, made on first use */
const contexts = new Map<string, Promise<BuildContext<BuildOptions & { write: false }>>>();
const bundler = (key: string, opts: BuildOptions) => {
  let ctx = contexts.get(key);
  if (!ctx) contexts.set(key, (ctx = context({ ...opts, write: false, sourcemap: 'inline', logLevel: 'silent' })));
  return ctx;
};
/** the bundle a path asks for, or null when it is a plain file */
const bundleFor = async (path: string) => {
  if (path === '/app.js') return bundler('app', buildOptions({ minify: false }));
  const m = /^\/src\/([\w/-]+)\.js$/.exec(path);
  if (!m) return null;
  const entry = join(root, 'src', m[1] + '.ts');
  try { await access(entry); } catch { return null; }
  return bundler(entry, { entryPoints: [entry], bundle: true, format: 'esm', target: 'es2022' });
};

createServer((req, res) => {
  void (async () => {
    const path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
    try {
      const ctx = await bundleFor(path);
      if (ctx) {
        const out = await ctx.rebuild();
        res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' });
        res.end(out.outputFiles[0].contents);
        return;
      }
    } catch (e) {
      // a build error shows in the console of the page and here
      const text = e instanceof Error ? e.message : String(e);
      console.error(text);
      res.writeHead(200, { 'content-type': TYPES['.js'], 'cache-control': 'no-store' });
      res.end(`console.error(${JSON.stringify('build failed:\n' + text)});`);
      return;
    }
    let file = join(root, path);
    if (!file.startsWith(root)) { res.writeHead(403).end(); return; }
    try {
      if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(await readFile(file));
    } catch {
      res.writeHead(404).end('not found');
    }
  })();
}).listen(port, () => console.log(`Wormlab: http://localhost:${port}/`));
