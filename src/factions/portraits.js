import * as THREE from 'three';
import { LOOK_BOOK } from './looks.js';
// ============================================================================
// STILLS — one picture of every unit for the codex, taken from the real bodies: the figure stands high above the keep in the light of the hour, is rendered alone on
// a layer of its own (so no new shader is compiled) and tone mapped here. One picture per step; the small target is given back as soon as nothing is left to do.
// ============================================================================
const W = 260, H = 320, LAYER = 10, AT = { x: 0, y: 150, z: 30 };
// height of the frame in body heights, turn, guard, wings
const POSE = { troll: { f: 1.12 }, warbeast: { f: 1.85, yaw: 0.75 }, hellhound: { f: 1.65, yaw: 0.8 }, winged: { f: 1.75, yaw: 0.35, air: 1, up: 0.1 }, logcrew: { f: 4.2, yaw: 0.8, up: -0.1 }, stonethrower: { f: 1.7, yaw: 0.75 }, heavyram: { f: 1.65, yaw: 0.75 }, wraith: { f: 1.15 }, bonegiant: { f: 1.14 }, overlord: { f: 1.5, up: 0.06, air: 0.85, yaw: -0.2 }, lichking: { f: 1.52, up: 0.12 }, necromancer: { f: 1.45, up: 0.08 }, warchief: { f: 1.32, up: 0.05 }, general: { f: 1.3, up: 0.05 } };
export class Stills {
  constructor(game) { this.game = game; this.pics = {}; this.todo = []; this.cam = this.rt = null; }
  want(types) { for (const t of types) if (!this.pics[t] && !this.todo.includes(t)) this.todo.push(t); }
  // takes the next picture whose body is already built; returns the type, or null
  step(defs) {
    const E = this.game.enemies, i = this.todo.findIndex((t) => { const k = (defs[t].looks || [t])[0]; return E.stage.roster[k]; }); if (i < 0) { if (!this.todo.length) this.drop(); return null; }
    const t = this.todo.splice(i, 1)[0], url = this.take(t, defs[t]); if (url) this.pics[t] = url; return url ? t : null;
  }
  drop() { if (this.rt) { this.rt.dispose(); this.rt = null; } }
  take(type, def) {
    const { game } = this, S = game.enemies.stage, R = game.renderer, scene = game.scene, look = (def.looks || [type])[0], A = S.spawn(look); if (!A) return null; const p = POSE[type] || {}, h = def.height * (p.f || 1.28), engine = LOOK_BOOK[look]?.style === 'engine';
    if (!this.cam) { this.cam = new THREE.PerspectiveCamera(20, W / H, 0.5, 90); this.cam.layers.set(LAYER); } if (!this.rt) this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
    const dye = (def.dyes || [[0.03, 0.03, 0.035]])[0]; A.look.crowd.setTint(A.slot, dye[0], dye[1], dye[2], 0.37); A.x = AT.x; A.y = AT.y; A.z = AT.z; A.yaw = p.yaw ?? -0.42; A.lift = engine ? 0 : 1; A.guard = p.guard ?? 0.3; A.fade = 0; A.a.time = 1.3; A.a.air = p.air || 0; A.a.wing = 1.2;
    const cam = this.cam, d = h / (2 * Math.tan((10 * Math.PI) / 180)); cam.position.set(AT.x, AT.y + def.height * 0.62, AT.z + d); cam.lookAt(AT.x, AT.y + def.height * (0.5 + (p.up || 0)), AT.z); cam.updateMatrixWorld();
    for (let i = 0; i < 14; i++) { A.dirty = true; A.a.air = p.air || 0; if (engine) { A.pitch = A.roll = 0; } S.draw(A, 0.07, cam.position); } const crowd = A.look.crowd, mesh = crowd.mesh; crowd.commit();
    const lights = []; scene.traverse((o) => { if (o.isLight && !o.layers.isEnabled(LAYER)) { o.layers.enable(LAYER); lights.push(o); } }); mesh.layers.enable(LAYER); const vis = mesh.visible, cull = mesh.frustumCulled; mesh.visible = true; mesh.frustumCulled = false;
    const old = { rt: R.getRenderTarget(), bg: scene.background, auto: R.autoClear, sh: R.shadowMap.autoUpdate, a: R.getClearAlpha(), c: R.getClearColor(new THREE.Color()) }; scene.background = null; R.autoClear = true; R.shadowMap.autoUpdate = false; R.setClearColor(0x000000, 0); R.setRenderTarget(this.rt); R.render(scene, cam);
    const px = new Uint16Array(W * H * 4); R.readRenderTargetPixels(this.rt, 0, 0, W, H, px);
    R.setRenderTarget(old.rt); scene.background = old.bg; R.autoClear = old.auto; R.shadowMap.autoUpdate = old.sh; R.setClearColor(old.c, old.a); mesh.layers.disable(LAYER); mesh.visible = vis; mesh.frustumCulled = cull; for (const l of lights) l.layers.disable(LAYER); S.drop(A); crowd.commit(); return this.develop(px);
  }
  // exposure from the brighter part of the figure, a soft shoulder, gamma; what glows keeps its colour
  develop(px) {
    const f = THREE.DataUtils.fromHalfFloat, n = W * H, v = new Float32Array(n * 3), lum = []; let seen = 0; for (let i = 0; i < n; i++) { if (px[i * 4 + 3] === 0) continue; seen++; for (let j = 0; j < 3; j++) v[i * 3 + j] = f(px[i * 4 + j]); if (i % 5 === 0) lum.push(v[i * 3] * 0.3 + v[i * 3 + 1] * 0.6 + v[i * 3 + 2] * 0.1); } if (seen < 300) return null; lum.sort((a, b) => a - b); const k = 0.8 / Math.max(1e-3, lum[Math.floor(lum.length * 0.9)]);
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), I = x.createImageData(W, H), o = I.data, curve = (t) => (t * (1 + t * 0.06)) / (1 + t * 0.86);
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) { const i = y * W + q, w = ((H - 1 - y) * W + q) * 4; const m = Math.max(v[i * 3], v[i * 3 + 1], v[i * 3 + 2], 1e-5) * k, u = (curve(m) / m) * k; for (let j = 0; j < 3; j++) o[w + j] = Math.round(255 * Math.pow(Math.min(1, v[i * 3 + j] * u), 1 / 2.2)); o[w + 3] = Math.min(255, Math.round(f(px[i * 4 + 3]) * 255)); } x.putImageData(I, 0, 0); return c.toDataURL('image/png');
  }
}
