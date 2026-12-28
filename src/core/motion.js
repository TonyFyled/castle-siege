import DATA from './motion-data.js';
import { eul } from './rot.js';
// ============================================================================
// Keyed human motion (CC0 library, see tools/motion). Two kinds of clip:
//   body  61 numbers a frame that say what the body DOES: where pelvis, feet and hands go. The rigs solve them for any build, weapon and shield.
//   fk    rotation vectors of every bone, for bodies that fall, roll or get up.
// Lengths are those of a man of unit scale (hips .96 above the ground); hands are measured from the shoulder in the chest's frame.
// ============================================================================
export const CH = { hx: 0, hy: 1, hz: 2, hrx: 3, hry: 4, hrz: 5, sx: 6, sy: 7, sz: 8, cx: 9, cy: 10, cz: 11, lx: 12, ly: 13, lz: 14, leg: 15, LEG: 9, arm: 33, ARM: 14, N: 61 };
// per leg: ball of the foot x, height, z, foot pitch yaw roll, toe bend, knee yaw, contact        per arm: wrist x y z (from the shoulder), elbow pole x y z, collar bone lift and reach, hand Z axis x y z, hand Y axis x y z
export const FK_BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'cvL', 'uaL', 'faL', 'haL', 'cvR', 'uaR', 'faR', 'haR', 'thL', 'shL', 'ftL', 'toL', 'thR', 'shR', 'ftR', 'toR'];
const clips = {}; let blob = null;
const bytes = (s) => { const b = atob(s), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; };
// decoded on first use
export function motion(name) {
  let c = clips[name]; if (c) return c; const m = DATA.clips[name]; if (!m) throw new Error('no motion ' + name); if (!blob) blob = bytes(DATA.data); const nc = m.nc || (m.fk ? FK_BONES.length * 3 + 3 : CH.N), n = m.n, d = new Float32Array(n * nc), dv = new DataView(blob.buffer, m.at, nc * 4); let o = m.at + nc * 4;
  for (let k = 0; k < nc; k++) { const lo = dv.getInt16(k * 4, true) / 4000, r = dv.getUint16(k * 4 + 2, true) / 4000 / 255; for (let i = 0; i < n; i++) d[i * nc + k] = lo + blob[o++] * r; }
  return (clips[name] = { ...m, name, nc, d });
}
export const has = (name) => !!DATA.clips[name];
// clip at u = 0..1 (looped clips wrap) into out, or added to it with weight w
export function sample(c, u, out, w = 1, add = false) {
  const { d, n, nc } = c; let x; if (c.loop) { x = (u - Math.floor(u)) * n; } else x = (u < 0 ? 0 : u > 1 ? 1 : u) * (n - 1); const i = Math.min(n - 1, Math.floor(x)), f = x - i, a = i * nc, b = (i + 1 < n ? i + 1 : c.loop ? 0 : i) * nc;
  // Catmull-Rom would overshoot on contacts; the keys are dense enough for straight lines between them
  if (add) for (let k = 0; k < nc; k++) out[k] += (d[a + k] + (d[b + k] - d[a + k]) * f) * w; else for (let k = 0; k < nc; k++) out[k] = (d[a + k] + (d[b + k] - d[a + k]) * f) * w; return out;
}
// bones of an fk clip straight into a pose (Euler YXZ). legs: how much longer the legs are than a man's
const V = new Float64Array(66);
export function sampleBones(c, u, rig, pose, legs = 1) {
  sample(c, u, V); const B = rig.B; for (let k = 0; k < FK_BONES.length; k++) { const b = B[FK_BONES[k]]; if (b === undefined) continue; rotvec(V[k * 3], V[k * 3 + 1], V[k * 3 + 2], pose, b * 6); } const h = B.hips * 6; pose[h + 3] = V[63] * legs; pose[h + 4] = V[64] * legs; pose[h + 5] = V[65] * legs;
}
// rotation vector -> Euler YXZ
export function rotvec(x, y, z, p, o) {
  const a = Math.hypot(x, y, z), s = a > 1e-6 ? Math.sin(a / 2) / a : 0.5, w = Math.cos(a / 2); quatEuler(x * s, y * s, z * s, w, p, o);
}
export function quatEuler(x, y, z, w, p, o) { const m12 = 2 * (y * z - w * x), q = m12 < -1 ? -1 : m12 > 1 ? 1 : m12; p[o] = -Math.asin(q); p[o + 1] = Math.atan2(2 * (x * z + w * y), 1 - 2 * (x * x + y * y)); p[o + 2] = Math.atan2(2 * (x * y + w * z), 1 - 2 * (x * x + z * z)); }
// a body frame on a rig as it is (no weapon in mind)
const F = new Float64Array(9), T = new Float64Array(9);
export function solveBody(rig, pose, M, l = 1) {
  const L = rig.L, C = CH; rig.begin(pose); rig.follow = 0; rig.body(M[0] * l, M[1] * l, M[2] * l, M[3], M[4], M[5], M[6], M[7], M[8], M[9], M[10], M[11]); rig.look(M[12], M[13], M[14]);
  for (let s = 0; s < 2; s++) { const k = C.leg + s * C.LEG; footAt(rig, s, M[k] * l, M[k + 1] * l, M[k + 2] * l, M[k + 3], M[k + 4], M[k + 5], M[k + 6], M[k + 7]); }
  const ka = (L.ua + L.fa) / 0.54; for (let s = 0; s < 2; s++) { const k = C.arm + s * C.ARM, S0 = rig.S0[s]; rig.cv[s * 2] = M[k + 6]; rig.cv[s * 2 + 1] = M[k + 7]; rig.arm(s, S0[0] + M[k] * ka, S0[1] + M[k + 1] * ka, S0[2] + M[k + 2] * ka, M[k + 3], M[k + 4], M[k + 5]); rig.orient(s ? rig.B.haR : rig.B.haL, rig.Rf[s], M[k + 8], M[k + 9], M[k + 10], M[k + 11], M[k + 12], M[k + 13], rig.Rhand[s]); } rig.follow = 1;
}
// foot by its ball: x, height above the sole's rest, z; pitch (+ toes down), yaw, roll
const AK = new Float64Array(3);
export function ankleOf(rig, x, y, z, p, yaw, o = AK, roll = 0) { const L = rig.L, R = eul(F, p, yaw, roll), a = L.ball - L.ankle, b = L.toe; o[0] = x - R[1] * a - R[2] * b; o[1] = y + L.ball - R[4] * a - R[5] * b; o[2] = z - R[7] * a - R[8] * b; return o; }
export function footAt(rig, s, x, y, z, p, yaw, roll, toe, knee) { ankleOf(rig, x, y, z, p, yaw, AK, roll); rig.leg(s, AK[0], AK[1], AK[2], p, yaw, roll, toe, knee); }
export { DATA };
