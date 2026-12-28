import * as THREE from 'three';
import { WX } from './weather.js';
// ============================================================================
// TRACKS — where boots, hooves and wheels have pressed the ground while it rains or snow lies. A small map (half a metre per texel over the field and the
// bailey) that the terrain shader reads: slush in the snow, churned mud in the rain. Falling snow fills it again. Costs nothing in fair weather.
// ============================================================================
const N = 512, SIZE = 256, X0 = -96, Z0 = -60, K = N / SIZE;
export function createTracks(game, weather) {
  const data = new Uint8Array(N * N), tex = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping; tex.generateMipmaps = false; tex.needsUpdate = true; WX.uTracks.value = tex;
  let walkT = 0, fadeT = 0, dirty = false, used = false;
  const press = (x, z, r, v) => { const cx = (x - X0) * K, cz = (z - Z0) * K, R = r * K, i0 = Math.max(1, Math.floor(cx - R)), i1 = Math.min(N - 2, Math.ceil(cx + R)), j0 = Math.max(1, Math.floor(cz - R)), j1 = Math.min(N - 2, Math.ceil(cz + R)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i - cx, j - cz) / R; if (d < 1) { const o = i + j * N; data[o] = Math.min(235, data[o] + v * (1 - d * d)); } } dirty = used = true; };
  const walk = (list) => { for (let i = 0; i < list.length; i++) { const e = list[i]; if (!e.alive || !e.velocity || !e.position) continue; const v = Math.hypot(e.velocity.x, e.velocity.z); if (v > 0.25) press(e.position.x, e.position.z, 0.45 + (e.radius || 0.4) * 0.75, 26 + 30 * Math.min(1, e.radius || 0.4)); } };
  return {
    press,
    update(dt) {
      const W = weather.now, on = W.pools > 0.05 || W.cover > 0.05; if (!on) { if (used) this.reset(); return; }
      if ((walkT -= dt) <= 0) { walkT = 0.22; walk(game.enemies?.getActiveEnemies?.() || []); walk(game.defenders?.list || []); }
      if ((fadeT -= dt) <= 0) { fadeT = 1.6; if (used) { const k = 1 + Math.round(5 * W.snow); for (let i = 0; i < data.length; i++) if (data[i]) data[i] = data[i] > k ? data[i] - k : 0; dirty = true; } }
      if (dirty) { dirty = false; tex.needsUpdate = true; }
    },
    reset() { if (used) { data.fill(0); tex.needsUpdate = true; } used = dirty = false; },
  };
}
