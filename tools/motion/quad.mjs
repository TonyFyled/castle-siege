// Four-legged recordings (horse and fox of the same CC0 library) as what the body does: trunk, neck and tail pitches and the path of four feet.
// Lengths in hip heights. Channels: see QC in src/core/quad.js
import fs from 'fs'; import path from 'path'; import * as T from 'three'; import { glb } from './glb.mjs';
const CLIPS = { horseWalk: ['horse', 'walk'], horseTrot: ['horse', 'trot'], horseRun: ['horse', 'run'], foxWalk: ['fox', 'walk'], foxTrot: ['fox', 'trot'], foxRun: ['fox', 'run'] };
const LEGS = [['front', 'l'], ['front', 'r'], ['back', 'l'], ['back', 'r']], q = (...a) => new T.Quaternion(...a), v = (...a) => new T.Vector3(...a);
function world(g, loc) { const W = [], f = (i) => { if (W[i]) return W[i]; const n = g.nodes[i], L = loc[i], P = n.p >= 0 ? f(n.p) : null, r = q(...L.r), t = v(...L.t); return (W[i] = P ? { r: P.r.clone().multiply(r), t: t.applyQuaternion(P.r).add(P.t) } : { r, t }); }; g.nodes.forEach((n, i) => f(i)); return W; }
function at(c, t) { const k = c.t, n = k.length, w = c.v.length / n; let i = 0; while (i < n - 1 && k[i + 1] <= t) i++; const j = Math.min(n - 1, i + 1), f = j > i ? Math.min(1, Math.max(0, (t - k[i]) / (k[j] - k[i]))) : 0, a = Array.from(c.v.slice(i * w, i * w + w)), b = Array.from(c.v.slice(j * w, j * w + w)); return w === 4 ? q(...a).slerp(q(...b), f).toArray() : a.map((x, m) => x + (b[m] - x) * f); }
export const QN = 32;
export async function quads(assets) {
  const out = []; for (const [name, [who, clip]] of Object.entries(CLIPS)) {
    const file = path.join(assets, who, 'animations', clip + '.glb'); if (!fs.existsSync(file)) throw new Error('missing ' + file); const g = await glb(file), A = g.anims[0], id = Object.fromEntries(g.nodes.map((n) => [n.name, n.i])), R = world(g, g.nodes), D = A.dur, n = Math.max(12, Math.round(D * 30)), H = R[id.hips].t.y, dt = D / n, fr = [];
    const chest = 'spine_4', neck = 'spine_5', foot = (a, s) => id[`${a}_leg_${a === 'front' ? 'foot' : 'toe'}_${s}`];
    for (let i = 0; i < n; i++) {
      const t = D * i / n, loc = g.nodes.map((m) => ({ t: m.t, r: m.r })); for (const c of A.ch) if (c.path === 'rotation') loc[c.node] = { ...loc[c.node], r: at(c, t) }; else if (c.path === 'translation') loc[c.node] = { ...loc[c.node], t: at(c, t) }; const W = world(g, loc);
      const e = (b) => { const x = new T.Euler().setFromQuaternion(W[id[b]].r.clone().multiply(R[id[b]].r.clone().invert()), 'YXZ'); return [x.x, x.y, x.z]; }, h = e('hips'), c = e(chest);
      const o = [(W[id.hips].t.y - R[id.hips].t.y) / H, (W[id[chest]].t.y - R[id[chest]].t.y) / H, h[0], c[0], e(neck)[0], e('head')[0], e('tail_1')[0], e('tail_3')[0], h[2], h[1], c[2], c[1]];
      for (const [a, s] of LEGS) { const f = foot(a, s), P = W[f].t, P0 = R[f].t, x = new T.Euler().setFromQuaternion(W[f].r.clone().multiply(R[f].r.clone().invert()), 'YXZ'); const can = id[a === 'front' ? `front_leg_lower_${s}` : `back_leg_ankle_${s}`], y = new T.Euler().setFromQuaternion(W[can].r.clone().multiply(R[can].r.clone().invert()), 'YXZ'); o.push((P.z - P0.z) / H, (P.y - P0.y) / H, x.x, 0, y.x); } fr.push(o);
    }
    // on the ground: low and carried backwards. Speed of the ground is the middle speed of those moments
    const sp = []; for (let l = 0; l < 4; l++) { const k = 12 + l * 5, lo = Math.min(...fr.map((f) => f[k + 1])), z = fr.map((f) => f[k]); for (let i = 0; i < n; i++) { const vz = (z[(i + 1) % n] - z[(i + n - 1) % n]) / (2 * dt); fr[i][k + 3] = fr[i][k + 1] < lo + 0.045 && vz < -0.12 ? 1 : 0; if (fr[i][k + 3]) sp.push(-vz); } for (let i = 0; i < n; i++) if (!fr[i][k + 3] && fr[(i + 1) % n][k + 3] && fr[(i + n - 1) % n][k + 3]) fr[i][k + 3] = 1; }
    sp.sort((a, b) => a - b); const V = sp[sp.length >> 1], up = [12, 17, 22, 27].map((k) => Math.min(...fr.map((f) => f[k + 1]))); for (const f of fr) [12, 17, 22, 27].forEach((k, l) => { f[k + 1] = Math.max(0, f[k + 1] - up[l]); });
    let s0 = 0; for (let i = 0; i < n; i++) if (fr[i][25] && !fr[(i + n - 1) % n][25]) { s0 = i; break; } fr.push(...fr.splice(0, s0)); // the left hind lands at 0
    out.push({ name, fr, m: { n, dur: +D.toFixed(3), loop: 1, nc: QN, v: +V.toFixed(3), S: +(V * D).toFixed(3) }, con: [12, 17, 22, 27].map((k) => fr.map((f) => f[k + 3]).join('')) });
  } return out;
}
