// CPU preview of enemy models and poses: no browser, no GL slot. node tests/enemies_soft.mjs <what> <out.png> [args]
import esbuild from 'esbuild'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import fs from 'fs';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), out = path.join('/tmp', `enemies_soft_${process.pid}.mjs`);
await esbuild.build({ entryPoints: [path.join(root, 'tests/enemies_soft_main.mjs')], bundle: true, outfile: out, format: 'esm', platform: 'node', nodePaths: [path.join(root, 'node_modules')], logLevel: 'warning', plugins: [{ name: 'a', setup(b) { b.onResolve({ filter: /^@core\// }, (a) => ({ path: path.join(root, 'src/core', a.path.slice(6)) })); b.onResolve({ filter: /^@enemies\// }, (a) => ({ path: path.join(root, 'src/enemies', a.path.slice(9)) })); } }] });
try { await (await import(pathToFileURL(out).href)).main(process.argv.slice(2)); } finally { fs.unlinkSync(out); }
