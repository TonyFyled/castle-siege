import * as THREE from 'three';
import { SHARED } from '@core/shared.js';
import { EV } from '@core/events.js';
import { bakeHeightField } from './common.js';
import { Particles, K } from './particles.js';
import { Ribbons } from './ribbons.js';
import { Flames } from './flames.js';
import { GroundFx, G } from './ground.js';
import { Shields } from './shields.js';
import { Debris } from './debris.js';
import { createEffects, createLights } from './effects.js';
import { createAmbient } from './ambient.js';
import { createWater } from './water.js';
import { createPost } from './post.js';
import { createCamera } from './camera.js';
import { createAudio } from './audio/index.js';

export async function createFx(game) {
  const ms = bakeHeightField(game.world); const R = game.renderer;
  const sys = { ps: new Particles(R), ribbons: new Ribbons(), flames: new Flames(), ground: new GroundFx(), shields: new Shields(), debris: new Debris(game), lights: createLights(game) };
  const { ps, ribbons, flames, ground, shields, debris, lights } = sys; const mk = (...o) => { const s = new THREE.Scene(); s.matrixWorldAutoUpdate = false; for (const m of o) { m.matrixAutoUpdate = false; s.add(m); } return s; };
  ps.setCap(game.quality.particles);
  const E = createEffects(game, sys), ambient = createAmbient(game, sys, E); const water = createWater(game); const all = [ps, ribbons, flames, ground, shields, debris]; debris.first = true;
  // render layers consumed by the post pipeline
  const layers = {
    ground: mk(ground.mesh), smoke: mk(ps.smoke), glow: mk(flames.mesh, ps.glow, shields.mesh, ribbons.mesh), heat: mk(ps.heat), groundInput: ground.input,
    prepare(camera, h) { camera.updateMatrixWorld(); ps.prepare(camera, h); ribbons.uniforms.uPix.value = ps.uniforms.uPix.value; },
    warmed() { for (const s of all) s.first = false; },
  };
  const warned = new Set(), warn = (what, n) => { if (!warned.has(what + n)) { warned.add(what + n); console.warn(`fx: unknown ${what} "${n}"`); } };
  const H = E.NOOP, EMPTY = Object.freeze({}), V = new THREE.Vector3(); const bad = (p) => !p || !isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z);
  const fx = {
    // building blocks for effects other systems define (see docs/expansion/CONTRACTS.md §6)
    kit: { K, G, q: ps.q, ps, ribbons, flames, shields, lights, ground, debris, ...E.blocks },
    define(name, fn) { E.S[name] = (p, o) => fn(p, o, fx.kit); }, defineAttach(name, fn) { E.A[name] = (ref, o) => fn(ref, o, fx.kit); }, has: (name) => !!(E.S[name] || E.A[name]),
    sys, layers, debugFx: E, heightBakeMs: ms, water,
    spawn(name, pos, opts) { const f = E.S[name]; if (!f) { warn('effect', name); return H; } if (bad(pos)) return H; return f(pos, opts || EMPTY) || H; },
    attach(kind, ref, opts) { const f = E.A[kind]; if (!f) { warn('attachment', kind); return H; } if (bad(ref)) return H; return E.handle(f(ref, Object.assign({}, opts))); },
    lightning(points, opts = EMPTY) { if (!points || points.length < 2 || points.some(bad)) return; ribbons.bolt(points, opts); const mid = points[points.length - 1]; if (opts.light !== false) lights.flash(mid, 0xa9ccff, 70, 24, 0.2); const env = game.world.env; if (env && 'lightning' in env) { env.lightning = Math.max(env.lightning, 0.35); envFlash = true; } },
    beam(from, to, opts = EMPTY) { ribbons.bolt(opts.path || [from, to], { kind: 2, width: 0.2, duration: 0.4, color: 0x9a7bff, gain: 2.5, branches: 0, ...opts }); },
    ring(pos, opts) { return fx.spawn('shockwave', pos, opts); },
    flash(pos, color = 0xffb066, intensity = 60, range = 25, duration = 0.3) { if (!bad(pos)) lights.flash(pos, color, intensity, range, duration); },
    decal(kind, pos, { radius = 2, duration = 30 } = EMPTY) { if (!['scorch', 'crater', 'frost', 'crack', 'oil'].includes(kind)) { warn('decal', kind); return H; } if (bad(pos)) return H; return E.blocks.groundAdd(G[kind], pos, radius, duration); },
    debris(kind, pos, count, opts) { if (bad(pos)) return; if (!debris.spawn(kind, pos, count, opts || EMPTY)) warn('debris', kind); },
    fire(pos, opts = EMPTY) { if (bad(pos)) return H; return flames.create(pos, { scale: 1, kind: 'brazier', ...opts }); },
    update(dt) {
      const env = game.world.env; if (envFlash && env) { env.lightning = Math.max(0, env.lightning - dt * 4.5); if (env.lightning === 0) envFlash = false; }
      E.setCam(game.camera.position); E.update(dt); ambient.update(dt); lights.update(dt); flames.update(); ground.update(); shields.update(); debris.update(dt); ribbons.update(dt); water.update?.(dt);
    },
    stats: () => ({ smoke: ps.live[0], glow: ps.live[1], heat: ps.live[2], emitters: E.emitters.length, flames: flames.high, flamesFree: flames.free.length, trails: ribbons.trails.length, bolts: ribbons.bolts.length, debris: debris.banks.map((b) => b.live.length), dropped: ps.dropped }),
    onQuality(q) { ps.setCap(q.particles); },
    postInit() { ambient.build(); ambient.postInit(); water.postInit?.(); wire(); },
    reset() { E.clear(); ribbons.clear(); flames.clear(ambient.permanent); ground.clear(); shields.clear(); debris.clear(); lights.clear(); ps.clear(); if (game.world.env && envFlash) game.world.env.lightning = 0; envFlash = false; },
  };
  let envFlash = false;
  function wire() {
    const b = game.bus;
    b.on(EV.WALL_BREACH, (d) => { const w = d.wall; if (!w?.def) return; const D = w.def, cx = Math.cos(D.yaw), cz = -Math.sin(D.yaw); for (let i = -1; i <= 1; i++) { V.set(D.x + cx * i * D.length * 0.3, w.position.y + 2.5, D.z + cz * i * D.length * 0.3); E.blocks.smokePuffs(V, 6, 1.9, { col: [0.4, 0.365, 0.31], a: 0.62, life: 5.5, up: 1.7, kind: 1, under: 0 }); } });
    b.on(EV.KEEP_DESTROYED, (d) => { const p = d.keep?.position || game.world.keep.position; for (let i = 0; i < 4; i++) { V.set(p.x + (i % 2 ? 6 : -6), p.y + 6 + i * 5, p.z + (i > 1 ? 6 : -6)); fx.spawn('smokeColumn', V, { duration: 60, scale: 1.6 }); } V.set(p.x, p.y + 14, p.z); fx.spawn('explosion', V, { scale: 2.6 }); V.y = p.y + 1; fx.spawn('dustBig', V, { scale: 2.6 }); });
  }
  let post = null; const cameraCtl = createCamera(game, () => post); post = createPost(game, layers); const audio = createAudio(game, cameraCtl);
  const pi = post.postInit; post.postInit = () => { pi(); }; const rs = post.onResize; let compiled = false; post.onResize = (...a) => { rs(...a); if (!compiled) { compiled = true; post.flushCompile(); } };
  return { fx, audio, cameraCtl, post };
}
