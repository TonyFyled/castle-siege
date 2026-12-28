import * as THREE from 'three';
import { ORDER } from './classes.js';
// ============================================================================
// PORTRAITS — one still of every class for the barracks page, taken from the real models: a man is put high above the keep, lit by the sun of the hour,
// rendered alone (a layer of his own, the scene's own lights, so no new shader is compiled) and tone mapped here. One picture per call of step(), which names the class it took.
// ============================================================================
const W = 300, HT = 400, LAYER = 9, STANCE = { sword: [0.45, -0.5], spear: [0.25, -0.45], archer: [0.35, -0.75], crossbow: [0.7, -0.6], knight: [0.2, -0.45], engineer: [0.1, -0.5] };
export class Portraits {
  constructor(army) { this.army = army; this.game = army.game; this.pics = {}; this.key = ''; this.cam = null; this.todo = [...ORDER]; }
  // colours and gear show in the pictures: when they change, new ones are taken
  look() { const A = this.army, c = A.stage.cloth; return c.getHexString() + ORDER.map((k) => A.gear[k].arms + A.gear[k].guard).join(''); }
  step() {
    if (!this.army.stage.R) return null; const k = this.look(); if (k !== this.key) { this.key = k; this.todo = [...ORDER]; } if (!this.todo.length) return null; const cls = this.todo.shift(), url = this.take(cls); if (!url) return null; this.pics[cls] = url; return cls;
  }
  take(cls) {
    const { game, army } = this, S = army.stage, R = game.renderer, scene = game.scene, A = S.spawn(cls); if (!A) return null; const g = army.gear[cls], tier = Math.min(3, Math.floor((g.arms + g.guard) * 0.55 + 0.6)), at = { x: 0, y: 140, z: 30 };
    if (!this.cam) { this.cam = new THREE.PerspectiveCamera(20, W / HT, 0.5, 60); this.cam.layers.set(LAYER); this.rt = new THREE.WebGLRenderTarget(W, HT, { type: THREE.HalfFloatType, samples: 4 }); }
    S.dress(A, tier, { plume: cls === 'knight', cloak: cls === 'knight', banner: false }); A.x = at.x; A.y = at.y; A.z = at.z; A.yaw = STANCE[cls][1]; A.lift = 1; A.guard = STANCE[cls][0]; A.a.time = 1.3; const cam = this.cam; cam.position.set(at.x, at.y + 1.75, at.z + 7.6); cam.lookAt(at.x, at.y + 1.17, at.z); cam.updateMatrixWorld(); for (let i = 0; i < 14; i++) { A.dirty = true; S.draw(A, 0.07, cam.position); } const mesh = A.look.crowd.mesh; A.look.crowd.commit();
    const lights = []; scene.traverse((o) => { if (o.isLight && !o.layers.isEnabled(LAYER)) { o.layers.enable(LAYER); lights.push(o); } }); mesh.layers.enable(LAYER); const vis = mesh.visible; mesh.visible = true;
    const old = { rt: R.getRenderTarget(), bg: scene.background, auto: R.autoClear, sh: R.shadowMap.autoUpdate, a: R.getClearAlpha(), c: R.getClearColor(new THREE.Color()) }; scene.background = null; R.autoClear = true; R.shadowMap.autoUpdate = false; R.setClearColor(0x000000, 0); R.setRenderTarget(this.rt); R.render(scene, cam);
    const px = new Uint16Array(W * HT * 4); R.readRenderTargetPixels(this.rt, 0, 0, W, HT, px); R.setRenderTarget(old.rt); scene.background = old.bg; R.autoClear = old.auto; R.shadowMap.autoUpdate = old.sh; R.setClearColor(old.c, old.a); mesh.layers.disable(LAYER); mesh.visible = vis; for (const l of lights) l.layers.disable(LAYER); S.drop(A); for (const k in S.R) S.R[k].crowd.commit(); return this.develop(px);
  }
  // exposure from the brighter part of the figure, a soft shoulder, gamma
  develop(px) {
    const f = THREE.DataUtils.fromHalfFloat, n = W * HT, v = new Float32Array(n * 3), lum = []; let seen = 0; for (let i = 0; i < n; i++) { if (px[i * 4 + 3] === 0) continue; seen++; const r = f(px[i * 4]), g = f(px[i * 4 + 1]), b = f(px[i * 4 + 2]); v[i * 3] = r; v[i * 3 + 1] = g; v[i * 3 + 2] = b; if (i % 5 === 0) lum.push(r * 0.3 + g * 0.6 + b * 0.1); } if (seen < 400) return null; lum.sort((a, b) => a - b); const k = 0.62 / Math.max(1e-3, lum[Math.floor(lum.length * 0.86)]);
    const c = document.createElement('canvas'); c.width = W; c.height = HT; const x = c.getContext('2d'), I = x.createImageData(W, HT), d = I.data, tone = (t) => { t *= k; return Math.round(255 * Math.pow(Math.min(1, (t * (1 + t * 0.12)) / (1 + t * 0.62)), 1 / 2.2)); }; for (let y = 0; y < HT; y++) for (let q = 0; q < W; q++) { const i = y * W + q, o = ((HT - 1 - y) * W + q) * 4; d[o] = tone(v[i * 3]); d[o + 1] = tone(v[i * 3 + 1]); d[o + 2] = tone(v[i * 3 + 2]); d[o + 3] = Math.min(255, Math.round(f(px[i * 4 + 3]) * 255)); } x.putImageData(I, 0, 0); return c.toDataURL('image/png');
  }
}
