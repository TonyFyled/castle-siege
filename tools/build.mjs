// node tools/build.mjs [--own world|enemies|defense|economy|fx|all] [--out file] [--minify]
// Subsystem imports (@world/..., @enemies/...) resolve to src/<name> when owned, else to published/<name> (last published snapshot). Without a published/ folder everything comes from src/.
import esbuild from 'esbuild'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
export const SUBSYSTEMS = ['world', 'props', 'enemies', 'defense', 'economy', 'fx', 'army', 'heroes', 'factions', 'events', 'progress'];
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const require = createRequire(import.meta.url);
export async function build({ own = '', out, minify = false } = {}) {
  const owned = own === 'all' || !fs.existsSync(path.join(root, 'published')) ? SUBSYSTEMS : own.split(',').filter(Boolean);
  const T = require('three'); const names = Object.keys(T).filter((k) => /^[A-Za-z_$][\w$]*$/.test(k));
  const plugin = { name: 'cs', setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: 'three', namespace: 'shim' }));
    b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({ contents: 'const T = globalThis.__THREE__;\n' + names.map((n) => `export const ${n} = T.${n};`).join('\n'), loader: 'js' }));
    b.onResolve({ filter: /^@core\// }, (a) => ({ path: path.join(root, 'src/core', a.path.slice(6)) }));
    b.onResolve({ filter: /^@(world|props|enemies|defense|economy|fx|army|heroes|factions|events|progress)\// }, (a) => { const [, s, rest] = a.path.match(/^@(\w+)\/(.*)$/); return { path: path.join(root, owned.includes(s) ? 'src' : 'published', s, rest) }; });
  } };
  const r = await esbuild.build({ entryPoints: [path.join(root, 'src/main.js')], bundle: true, write: false, format: 'iife', target: 'es2022', minify, plugins: [plugin], nodePaths: [path.join(root, 'node_modules')], loader: { '.css': 'text', '.glsl': 'text' }, legalComments: 'none', logLevel: 'warning', charset: 'utf8' });
  const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
  const html = fs.readFileSync(path.join(root, 'src/shell.html'), 'utf8').split('/*__BUNDLE__*/').join(js);
  out = out || path.join(root, 'dist', `game${own ? '-' + own.replace(/,/g, '_') : ''}.html`); fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, html); return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const g = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? undefined : process.argv[i + 1]; }; const o = await build({ own: g('own'), out: g('out'), minify: process.argv.includes('--minify') }); console.log('built', o, (fs.statSync(o).size / 1024).toFixed(0) + ' KB'); }
