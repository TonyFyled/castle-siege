// Headless test runner (SwiftShader, no GPU). Examples:
//   node tools/run.mjs --own world --cam 78,62,108,0,10,18 --shot shots/a.png
//   node tools/run.mjs --own enemies --eval "game.state.startGame(); game.enemies.spawnGroup('infantry',12,'center')" --ff 20 --cam 10,20,80,0,8,60 --shot shots/b.png
//   node tools/run.mjs --own defense --script tests/defense.mjs       // default export async ({page, ev, ff, cam, shot, night, log})
// Flags: --size 960x540  --quality low|medium|high  --night 0..1 (forces env)  --dpr 1  --file path (test an existing html instead of building)  --live (RAF loop on)
// Prints every console error/warning and page exception. Exit code 1 if there were errors.
import { build } from './build.mjs'; import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
let pw; for (const c of ['playwright', '/opt/node22/lib/node_modules/playwright', '/usr/lib/node_modules/playwright', '/usr/local/lib/node_modules/playwright']) { try { pw = createRequire(import.meta.url)(c); break; } catch { /* next */ } }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const A = process.argv.slice(2); const g = (k, d) => { const i = A.indexOf('--' + k); return i < 0 ? d : A[i + 1] === undefined || A[i + 1].startsWith('--') ? true : A[i + 1]; };
// --- semaphore: at most 3 GL browsers at once across all agents
const LK = '/tmp/castle-gl-locks'; fs.mkdirSync(LK, { recursive: true }); let lock; const alive = (p) => { try { process.kill(p, 0); return true; } catch { return false; } };
const t00 = Date.now(); while (!lock) { for (let i = 0; i < 3 && !lock; i++) { const f = `${LK}/${i}`; try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; } catch { try { if (!alive(+fs.readFileSync(f, 'utf8'))) fs.unlinkSync(f); } catch { /* raced */ } } } if (!lock) await new Promise((r) => setTimeout(r, 300)); }
const release = () => { try { if (lock && fs.readFileSync(lock, 'utf8') === String(process.pid)) fs.unlinkSync(lock); } catch { /* gone */ } }; process.on('exit', release); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { release(); process.exit(130); });
if (Date.now() - t00 > 3000) console.log(`(waited ${((Date.now() - t00) / 1000).toFixed(0)}s for a GL slot)`);
const own = g('own', ''), file = g('file') ? path.resolve(g('file')) : await build({ own, out: path.join(root, 'dist', `test-${own.replace(/,/g, '_') || 'pub'}-${process.pid}.html`) });
const [W, H] = g('size', '960x540').split('x').map(Number);
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: +g('dpr', 1) }); let errors = 0; const seen = new Map();
const rep = (t, s) => { const k = t + s.slice(0, 200); const n = (seen.get(k) || 0) + 1; seen.set(k, n); if (n === 1) console.log(`[${t}] ${s.slice(0, 3000)}`); };
page.on('console', (m) => { const t = m.type(); if (t === 'error') { errors++; rep('console.error', m.text()); } else if (t === 'warning') { if (!/GL Driver Message|swiftshader|GPU stall|Automatic fallback/i.test(m.text())) rep('warn', m.text()); } else if (t === 'log') console.log('[log]', m.text().slice(0, 2000)); });
page.on('pageerror', (e) => { errors++; rep('pageerror', e.stack || e.message); });
const serve = (r) => { const p = new URL(r.request().url()).pathname; const m = p.match(/three@[^/]+\/(.*)$/); return r.fulfill({ path: path.join(root, 'node_modules/three', m[1]), contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' } }); };
await page.route('https://cdn.jsdelivr.net/**', serve); await page.route('https://unpkg.com/**', serve);
const live = !!g('live'); const t0 = Date.now(); await page.goto(pathToFileURL(file).href + `?${live ? '' : 'manual=1&'}nocompile=1&quality=${g('quality', 'medium')}`);
try { await page.waitForFunction(() => (window.__game && window.__game.ready) || document.querySelector('#boot-label.err'), null, { timeout: +g('timeout', 240000) }); } catch { console.log('TIMEOUT waiting for boot: ' + await page.evaluate(() => document.getElementById('boot-label')?.textContent)); errors++; }
console.log(`boot ${(Date.now() - t0) / 1000}s`); await page.evaluate(() => document.getElementById('boot')?.remove());
const api = {
  page, log: console.log, ev: (js, arg) => page.evaluate(typeof js === 'function' ? js : `(async()=>{const game=window.__game;${js}})()`, arg),
  ff: async (s) => { let left = s; while (left > 0) { const n = Math.min(left, 5); await page.evaluate((n) => window.__game.debug.ff(n), n); left -= n; } },
  cam: (a) => page.evaluate((a) => { const G = window.__game; G.cameraCtl.free = true; G.camera.position.set(a[0], a[1], a[2]); G.camera.lookAt(a[3], a[4], a[5]); G.camera.updateMatrixWorld(); }, a),
  night: (n) => page.evaluate((n) => { const e = window.__game.world.env; e.target = n; e.night = n; window.__game.simulate(0.016); }, n),
  shot: async (f) => { const t = Date.now(); await page.evaluate(() => { window.__game.debug.frame(); return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); f = path.resolve(f); fs.mkdirSync(path.dirname(f), { recursive: true }); await page.screenshot({ path: f, timeout: 120000 }); const i = await page.evaluate(() => { const r = window.__game.renderer.info; return `${r.render.calls} calls, ${(r.render.triangles / 1000).toFixed(0)}k tris, ${r.programs.length} programs, ${r.memory.textures} tex`; }); console.log(`shot ${f} (${((Date.now() - t) / 1000).toFixed(1)}s; ${i})`); },
};
try {
  if (g('script')) { const m = await import(pathToFileURL(path.resolve(g('script'))).href); await m.default(api); }
  else { if (g('night') !== undefined) await api.night(+g('night')); if (g('eval')) { const r = await api.ev(g('eval')); if (r !== undefined) console.log('=>', JSON.stringify(r)); } if (g('ff')) await api.ff(+g('ff')); if (g('cam')) await api.cam(g('cam').split(',').map(Number)); if (g('after')) { const r = await api.ev(g('after')); if (r !== undefined) console.log('=>', JSON.stringify(r)); } if (g('shot')) await api.shot(g('shot')); }
} catch (e) { errors++; console.log('[test exception]', e.stack || e); }
await b.close(); if (!g('file')) fs.unlinkSync(file); console.log(errors ? `FAILED with ${errors} error(s)` : 'OK, no errors'); process.exit(errors ? 1 : 0);
