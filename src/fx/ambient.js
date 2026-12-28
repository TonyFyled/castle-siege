import * as THREE from 'three';
import { SHARED } from '@core/shared.js';
import { WORLD } from '@core/config.js';
import { EV } from '@core/events.js';
import { K } from './particles.js';
import { rnd, srnd } from './common.js';
// Always-on atmosphere: flames for every world fire, chimney-like smoke and embers around them at night, dust motes and drifting seed by day, river mist.
export function createAmbient(game, sys, fxs) {
  const { ps, flames } = sys, { blocks } = fxs, q = ps.q; const fires = [], camp = []; let acc = 0, mAcc = 0, mistAcc = 0, leafAcc = 0; const v = new THREE.Vector3(), foc = new THREE.Vector3();
  const permanent = new Set();
  function build() {
    const w = game.world; for (const f of w.fires || []) { if (!f.position) continue; const h = flames.create(f.position, { scale: f.scale || 1, kind: f.kind || 'torch' }); permanent.add(h); fires.push({ p: f.position, kind: f.kind || 'torch', s: f.scale || 1, h, x: f.position.x, y: f.position.y, z: f.position.z }); }
    for (const c of w.campPoints || []) { const p = c.position || c; if (p.x === undefined) continue; const y = p.y || w.heightAt(p.x, p.z); v.set(p.x, y + 0.15, p.z); const h = flames.create(v, { scale: c.scale || 1.3, kind: 'campfire', day: 0.55 }); permanent.add(h); camp.push({ p: v.clone(), kind: 'campfire', s: c.scale || 1.3, h }); }
  }
  function emitFire(f, night) {
    const s = f.s; if (f.kind === 'window') return; const big = f.kind !== 'torch'; const p = f.p;
    if (Math.random() < (big ? 0.6 : 0.3) * (0.35 + 0.65 * night)) blocks.embers(p, 1, { r: 0.12 * s, up: 1.5, life: 1.6, size: 0.024, gain: 3.6 });
    if (big && Math.random() < 0.5) { q.kind = K.WISP; q.x = p.x + srnd(0.1); q.y = p.y + 0.9 * s; q.z = p.z + srnd(0.1); q.r = q.g = q.b = 0.12; q.a = f.kind === 'campfire' ? 0.42 : 0.24; q.vy = rnd(1, 1.8); q.drag = 0.3; q.grav = 0.1; q.life = rnd(3, 5.5); q.s0 = 0.25 * s; q.s1 = rnd(1.3, 2.2) * s; q.wind = 1; q.turb = 0.6; q.fadeIn = 0.2; q.rotV = srnd(0.4); q.r2 = 0.7; q.g2 = 0.24; q.b2 = 0.05; ps.emit(); }
  }
  return {
    permanent, build,
    update(dt) {
      if (dt <= 0) return; const w = game.world, night = SHARED.uNight.value, C = game.camera.position, part = game.quality?.particles ?? 1; foc.copy(game.cameraCtl?.target || C);
      for (const f of fires) { const p = f.p; if (p.x !== f.x || p.y !== f.y || p.z !== f.z) { f.x = p.x; f.y = p.y; f.z = p.z; f.h.setPosition(p); } }
      acc += dt * (fires.length + camp.length) * 1.6 * part; let n = Math.min(8, acc | 0); acc -= acc | 0; while (n-- > 0) { const i = (Math.random() * (fires.length + camp.length)) | 0, f = i < fires.length ? fires[i] : camp[i - fires.length]; if (!f) break; const d = Math.hypot(C.x - f.p.x, C.y - f.p.y, C.z - f.p.z); if (d < 130 || (f.kind === 'campfire' && d < 260)) emitFire(f, night); }
      const day = 1 - night, span = Math.min(34, 8 + C.distanceTo(foc) * 0.4);
      const dry = 1 - Math.min(1, SHARED.uRain.value * 1.6 + SHARED.uSnow.value * 1.6), still = 1 - Math.min(1, SHARED.uSnow.value * 1.6); mAcc += dt * (18 * day + 3) * part * dry; n = Math.min(6, mAcc | 0); mAcc -= mAcc | 0; while (n-- > 0) { v.set(srnd(span), 0, srnd(span)).add(foc); const h = w.heightAt(v.x, v.z); q.kind = K.MOTE; q.x = v.x; q.y = h + rnd(0.6, 9); q.z = v.z; const g = rnd(0.7, 1.5); q.r = 0.95 * g; q.g = 0.8 * g; q.b = 0.55 * g; q.a = rnd(0.25, 0.6); q.vx = srnd(0.3); q.vy = srnd(0.15); q.vz = srnd(0.3); q.drag = 0; q.life = rnd(4, 8); q.s0 = q.s1 = rnd(0.012, 0.03); q.wind = 0.35; q.turb = 0.35; q.fadeIn = 0.3; ps.emit(); }
      leafAcc += dt * 1.7 * part * still * (0.4 + 0.6 * day); if (leafAcc > 1) { leafAcc = 0; v.set(srnd(span * 1.5), 0, srnd(span * 1.5)).add(foc); const h = w.heightAt(v.x, v.z); q.kind = K.FLAKE; q.x = v.x; q.y = h + rnd(4, 12); q.z = v.z; const g = rnd(0.7, 1.2); q.r = 0.34 * g; q.g = 0.2 * g; q.b = 0.05 * g; q.a = 0.95; q.vy = -0.7; q.drag = 0; q.life = rnd(6, 10); q.s0 = q.s1 = rnd(0.05, 0.1); q.wind = 1; q.turb = 0.9; q.fadeIn = 0.05; q.rotV = srnd(2); q.floor = 2; ps.emit(); }
      mistAcc += dt * (2.2 + 2.6 * night) * part; if (mistAcc > 1) { mistAcc = 0; const R = WORLD.river, i = 1 + ((Math.random() * (R.length - 3)) | 0), t = Math.random(), x = R[i][0] + (R[i + 1][0] - R[i][0]) * t + srnd(9), z = R[i][1] + (R[i + 1][1] - R[i][1]) * t + srnd(9); q.kind = K.MIST; q.x = x; q.y = WORLD.waterLevel + 1.1; q.z = z; q.r = 0.62; q.g = 0.66; q.b = 0.7; q.a = rnd(0.07, 0.15); q.vx = srnd(0.4); q.vz = srnd(0.4); q.drag = 0.1; q.life = rnd(9, 15); q.s0 = rnd(4, 6); q.s1 = rnd(9, 14); q.wind = 0.35; q.fadeIn = 0.35; q.rotV = srnd(0.06); q.hard = 1.3; ps.emit(); }
    },
    postInit() { game.bus.on(EV.RESET, () => { acc = mAcc = 0; }); },
  };
}
