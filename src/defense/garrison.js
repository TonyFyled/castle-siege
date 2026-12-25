import * as THREE from 'three';
import { GeoBuilder, bevelBox, limb } from '@core/geo.js';
import { Crowd } from '@core/crowd.js';
import { HUMAN_SCALE } from '@core/config.js';
import { clamp, lerp, smoothstep } from '@core/utils.js';
import { createArmorMaterial } from '@enemies/armor.js';
// ============================================================================
// GARRISON — bowmen, gunners and masons in the castle's blue and gold. One crowd (one draw call) with role-specific gear on its own bones.
// Character right hand is at -X, left hand at +X, facing +Z.
// ============================================================================
const B = [['hips', -1, 0, 0.98, 0], ['spine', 0, 0, 0.1, 0], ['chest', 1, 0, 0.2, 0], ['head', 2, 0, 0.3, 0.01], ['armL', 2, 0.205, 0.2, 0], ['foreL', 4, 0, -0.29, 0], ['handL', 5, 0, -0.27, 0], ['armR', 2, -0.205, 0.2, 0], ['foreR', 7, 0, -0.29, 0], ['handR', 8, 0, -0.27, 0], ['legL', 0, 0.105, -0.04, 0], ['shinL', 10, 0, -0.44, 0], ['legR', 0, -0.105, -0.04, 0], ['shinR', 12, 0, -0.44, 0],
  ['hatA', 3, 0, 0.13, 0], ['hatB', 3, 0, 0.13, 0], ['quiver', 2, -0.1, 0.05, -0.17], ['apron', 0, 0, 0, 0], ['bow', 6, 0, -0.07, 0], ['string', 18, 0, 0.17, 0], ['arrow', 18, 0, 0.17, 0], ['hammer', 9, 0, -0.07, 0], ['rod', 9, 0, -0.07, 0]];
export const skeleton = B.map(([name, parent, x, y, z]) => ({ name, parent, pos: [x, y, z] }));
const REST = {}; B.forEach(([n, p, x, y, z]) => { const q = p < 0 ? [0, 0, 0] : REST[B[p][0]].p; REST[n] = { i: B.findIndex((b) => b[0] === n), p: [q[0] + x, q[1] + y, q[2] + z] }; });
const FAR = 6000;

function build() {
  const b = new GeoBuilder(), I = (n) => REST[n].i, at = (n, x = 0, y = 0, z = 0) => [REST[n].p[0] + x, REST[n].p[1] + y, REST[n].p[2] + z];
  const joint = (a, c, y, w) => (v) => { const t = clamp((v.y - (y - w)) / (2 * w)); return [I(a), I(c), t]; };   // a above, c below
  const CLOTH = 0xffffff, DARK = 0x9a9a9a, GOLD = 0xc98f35, LEATHER = 0x4a2f1b, SKIN = 0xc98f6d, WOOL = 0x57483a;
  // torso: padded gambeson with belt, skirt split into four panels, gold hem
  b.add(limb(0.52, [[0, 0.165, 0.125], [0.18, 0.16, 0.118], [0.45, 0.185, 0.135], [0.78, 0.205, 0.14], [0.94, 0.15, 0.115], [1, 0.07, 0.07]], 12), { pos: at('hips', 0, 0.0, 0), color: CLOTH, mat: 0, skin: (v) => { const y = v.y - 0.98; return y < 0.12 ? [I('spine'), I('hips'), clamp(y / 0.12)] : [I('chest'), I('spine'), clamp((y - 0.12) / 0.2)]; } });
  for (let i = 0; i < 3; i++) b.add(new THREE.TorusGeometry(0.187 + i * 0.006, 0.012, 4, 14).scale(1, 0.74, 1), { pos: at('chest', 0, -0.02 + i * 0.085, 0), rot: [Math.PI / 2, 0, 0], color: DARK, mat: 0, bone: I('chest') });
  b.add(limb(0.055, [[0, 0.178, 0.138], [1, 0.176, 0.136]], 12), { pos: at('hips', 0, 0.03, 0), color: LEATHER, mat: 2, bone: I('hips') }); b.add(bevelBox(0.07, 0.07, 0.03, 0.01), { pos: at('hips', 0, 0.06, 0.138), color: 0xd9a441, mat: 8, bone: I('hips') });
  b.add(limb(0.36, [[0, 0.235, 0.195], [0.06, 0.232, 0.192], [0.6, 0.19, 0.15], [1, 0.168, 0.128]], 12, false), { pos: at('hips', 0, -0.31, 0), color: CLOTH, mat: 0, skin: (v) => { const t = clamp((1.0 - v.y) / 0.32) * 0.55; return [v.x > 0 ? I('legL') : I('legR'), I('hips'), t * smoothstep(0, 0.08, Math.abs(v.x))]; } });
  b.add(limb(0.035, [[0, 0.24, 0.2], [1, 0.236, 0.196]], 12, false), { pos: at('hips', 0, -0.31, 0), color: GOLD, mat: 0, chunk: 4, skin: (v) => [v.x > 0 ? I('legL') : I('legR'), I('hips'), 0.55 * smoothstep(0, 0.08, Math.abs(v.x))] });
  for (const [L, S, sx] of [['legL', 'shinL', 1], ['legR', 'shinR', -1]]) {
    b.add(limb(0.9, [[0, 0.058, 0.062], [0.12, 0.062, 0.068], [0.34, 0.075, 0.082], [0.5, 0.066, 0.07], [0.75, 0.088, 0.092], [1, 0.098, 0.1]], 8), { pos: at(L, 0, -0.9, 0), color: WOOL, mat: 0, chunk: 4, skin: joint(L, S, at(S)[1], 0.07) });
    b.add(limb(0.3, [[0, 0.062, 0.07], [0.5, 0.082, 0.09], [0.92, 0.09, 0.094], [1, 0.096, 0.1]], 8), { pos: at(S, 0, -0.42, 0), color: 0x3a2618, mat: 2, bone: I(S) }); b.add(bevelBox(0.105, 0.085, 0.27, 0.03), { pos: at(S, sx * 0.008, -0.458, 0.05), color: 0x33211a, mat: 2, bone: I(S) });
  }
  for (const [A, F, Hd, sx] of [['armL', 'foreL', 'handL', 1], ['armR', 'foreR', 'handR', -1]]) {
    b.add(limb(0.57, [[0, 0.036], [0.2, 0.043], [0.46, 0.05], [0.56, 0.052], [0.85, 0.066], [1, 0.055]], 8), { pos: at(A, 0, -0.55, 0), color: CLOTH, mat: 0, skin: joint(A, F, at(F)[1], 0.06) });
    b.add(new THREE.SphereGeometry(0.082, 10, 7).scale(1, 0.95, 1), { pos: at(A, sx * -0.004, -0.01, 0), color: CLOTH, mat: 0, bone: I(A) }); b.add(limb(0.17, [[0, 0.046], [0.5, 0.054], [1, 0.058]], 8), { pos: at(F, 0, -0.235, 0), color: LEATHER, mat: 2, bone: I(F) });
    b.add(bevelBox(0.07, 0.1, 0.075, 0.022), { pos: at(Hd, 0, -0.045, 0), color: 0x6b4a30, mat: 2, bone: I(Hd) }); b.add(bevelBox(0.055, 0.05, 0.06, 0.018), { pos: at(Hd, 0, -0.1, 0.015), color: 0x6b4a30, mat: 2, bone: I(Hd) });
  }
  // head and mail coif
  b.add(new THREE.SphereGeometry(0.1, 12, 9).scale(0.88, 1.18, 0.98), { pos: at('head', 0, 0.09, 0.012), color: SKIN, mat: 3, bone: I('head') }); b.add(bevelBox(0.026, 0.045, 0.036, 0.01), { pos: at('head', 0, 0.085, 0.113), color: SKIN, mat: 3, bone: I('head') }); b.add(bevelBox(0.1, 0.05, 0.05, 0.02), { pos: at('head', 0, 0.018, 0.075), color: 0x5a3b22, mat: 7, bone: I('head') });
  b.add(limb(0.17, [[0, 0.16, 0.13], [0.35, 0.1, 0.098], [0.8, 0.106, 0.112], [1, 0.108, 0.115]], 10, false), { pos: at('head', 0, -0.105, -0.018), color: 0x8a8d92, mat: 1, chunk: 1, bone: I('head') });
  // kettle hat | mason's felt cap
  b.add(limb(0.17, [[0, 0.122, 0.128], [0.4, 0.118, 0.124], [0.75, 0.085, 0.09], [1, 0.012]], 14, false), { pos: at('hatA', 0, -0.01, 0), color: 0xaeb2b8, mat: 1, bone: I('hatA') }); b.add(limb(0.045, [[0, 0.215, 0.225], [0.12, 0.22, 0.23], [1, 0.12, 0.126]], 16, false), { pos: at('hatA', 0, -0.045, 0), color: 0xa3a7ad, mat: 1, bone: I('hatA') }); b.add(bevelBox(0.018, 0.17, 0.25, 0.006), { pos: at('hatA', 0, 0.08, 0), color: 0xcaa24a, mat: 8, bone: I('hatA') });
  b.add(limb(0.16, [[0, 0.112, 0.12], [0.25, 0.128, 0.136], [0.3, 0.11, 0.12], [0.7, 0.1, 0.11], [1, 0.03, 0.035]], 12), { pos: at('hatB', 0, -0.045, -0.005), rot: [-0.12, 0, 0], color: 0x8d7a58, mat: 0, chunk: 4, bone: I('hatB') });
  // quiver, leather apron, long bow with moving string, arrow, mason's hammer, rammer
  b.add(limb(0.5, [[0, 0.05], [1, 0.066]], 8), { pos: at('quiver', 0.1, -0.26, 0), rot: [0.1, 0, 0.42], color: 0x53351f, mat: 2, bone: I('quiver') }); for (let i = 0; i < 5; i++) b.add(new THREE.BoxGeometry(0.03, 0.13, 0.008), { pos: at('quiver', -0.115 + (i % 3) * 0.028, 0.25 + (i % 2) * 0.03, -0.055 + i * 0.022), rot: [0.1, i * 0.7, 0.42], color: i % 2 ? 0xd8d0bd : 0x9c2f26, mat: 0, chunk: 4, bone: I('quiver') });
  b.add(limb(0.62, [[0, 0.2, 0.03], [0.55, 0.17, 0.028], [0.7, 0.12, 0.026], [1, 0.1, 0.022]], 8), { pos: at('apron', 0, -0.3, 0.155), rot: [0.07, 0, 0], color: 0x7a5533, mat: 2, bone: I('apron') });
  const BW = [[-0.86, 0.17], [-0.62, 0.045], [-0.3, -0.045], [0, -0.02], [0.3, -0.045], [0.62, 0.045], [0.86, 0.17]]; b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(BW.map(([x, y]) => new THREE.Vector3(x, y, 0))), 18, 0.018, 5), { pos: at('bow'), color: 0x8a5a2c, mat: 4, bone: I('bow') }); b.add(limb(0.14, [[0, 0.026], [1, 0.026]], 6), { pos: at('bow', 0.07, -0.02, 0), rot: [0, 0, Math.PI / 2], color: 0x3a2416, mat: 2, bone: I('bow') });
  for (const s of [-1, 1]) b.add(new THREE.BoxGeometry(0.86, 0.008, 0.008), { pos: at('bow', s * 0.43, 0.17, 0), color: 0xe5dcc4, mat: 0, chunk: 4, skin: (v) => (Math.abs(v.x - REST.bow.p[0]) > 0.4 ? [I('bow'), I('bow'), 1] : [I('string'), I('string'), 1]) });
  b.add(limb(0.8, [[0, 0.011], [1, 0.011]], 5), { pos: at('arrow', 0, -0.8, 0), color: 0xc3a372, mat: 4, bone: I('arrow') }); b.add(limb(0.09, [[0, 0.001], [0.7, 0.02], [1, 0.01]], 4), { pos: at('arrow', 0, -0.88, 0), color: 0xb5b8bd, mat: 1, bone: I('arrow') }); for (let i = 0; i < 3; i++) b.add(new THREE.BoxGeometry(0.05, 0.15, 0.004), { pos: at('arrow', 0, -0.09, 0), rot: [0, i * 1.047, 0], color: i ? 0xe2dccb : 0x9c2f26, mat: 0, chunk: 4, bone: I('arrow') });
  b.add(limb(0.52, [[0, 0.017], [1, 0.02]], 6), { pos: at('hammer', 0, 0, -0.1), rot: [Math.PI / 2, 0, 0], color: 0x9a7446, mat: 4, bone: I('hammer') }); b.add(bevelBox(0.1, 0.24, 0.1, 0.018), { pos: at('hammer', 0, 0, 0.4), color: 0x7d8086, mat: 1, bone: I('hammer') });
  b.add(limb(2.3, [[0, 0.022], [1, 0.022]], 6), { pos: at('rod', 0, 0, -0.75), rot: [Math.PI / 2, 0, 0], color: 0x96703f, mat: 4, bone: I('rod') }); b.add(limb(0.24, [[0, 0.1], [0.5, 0.115], [1, 0.1]], 9), { pos: at('rod', 0, 0, 1.45), rot: [Math.PI / 2, 0, 0], color: 0xb09a78, mat: 7, bone: I('rod') });
  return b.build();
}
const ROLES = { archer: { hide: ['hatB', 'apron', 'hammer', 'rod'], tint: [0.095, 0.15, 0.38] }, gunner: { hide: ['hatB', 'quiver', 'bow', 'hammer'], tint: [0.1, 0.14, 0.32] }, mason: { hide: ['hatA', 'quiver', 'bow', 'rod'], tint: [0.15, 0.095, 0.052] } };

export function createGarrison(game, capacity = 48) {
  const crowd = new Crowd({ name: 'garrison', geometry: build(), skeleton, capacity, makeMaterial: (l) => createArmorMaterial(l, { name: 'garrison' }) }); game.scene.add(crowd.mesh);
  const b = crowd.bone, P = crowd.pose, set = (n, rx = 0, ry = 0, rz = 0) => { const o = b[n] * 6; P[o] = rx; P[o + 1] = ry; P[o + 2] = rz; }, off = (n, x, y, z) => { const o = b[n] * 6 + 3; P[o] = x; P[o + 1] = y; P[o + 2] = z; };
  const roles = new Array(capacity).fill(null);
  const hide = (i) => { for (const n of ROLES[roles[i]].hide) off(n, 0, -FAR, 0); if (roles[i] !== 'archer') { off('string', 0, 0, 0); off('arrow', 0, 0, 0); } };
  const mix3 = (n, A, C, t) => set(n, lerp(A[0], C[0], t), lerp(A[1], C[1], t), lerp(A[2], C[2], t));
  const HOLD = { armL: [-0.35, 0, 0.16], foreL: [-0.75, 0, 0], armR: [0.05, 0, -0.14], foreR: [-0.4, 0, 0] };
  const AIM = { armL: [0.02, 0, 1.52], foreL: [-0.03, 0, 0.04], armR: [-1.4, 0.95, 0], foreR: [-0.1, 0, 0.45] }, DRAWN = { armR: [-1.52, -1.08, 0], foreR: [0, 0, 2.35] }, REACH = { armR: [-2.9, 0.1, 0], foreR: [-1.5, 0, 0.2] };
  const G = {
    crowd,
    alloc(role, seed = Math.random()) { const i = crowd.alloc(); if (i < 0) return -1; roles[i] = role; const t = ROLES[role].tint, v = 0.85 + seed * 0.3; crowd.setTint(i, t[0] * v, t[1] * v, t[2] * v, seed); return i; },
    free(i) { if (i >= 0) { crowd.free(i); roles[i] = null; } },
    // u = shot cycle 0..1 (release at .86), ready = 0 idle .. 1 combat stance, pitch = aim elevation
    archer(i, x, y, z, yaw, u, ready, pitch, t) {
      crowd.clearPose(); crowd.setRoot(i, x, y, z, yaw, HUMAN_SCALE); const br = Math.sin(t * 1.9 + i) * 0.02, draw = smoothstep(0.42, 0.72, u) * (1 - smoothstep(0.86, 0.872, u)), nock = smoothstep(0.28, 0.42, u), reach = smoothstep(0.0, 0.1, u) * (1 - smoothstep(0.16, 0.34, u)), rel = smoothstep(0.86, 0.875, u) * (1 - smoothstep(0.93, 1, u));
      const r = smoothstep(0, 1, ready), glance = Math.sin(t * 0.43 + i * 2.1) * 0.55 * (1 - r);
      set('hips', 0, -0.62 * r, 0); set('spine', br - pitch * 0.25 * r, -0.32 * r, 0); set('chest', br, -0.5 * r, pitch * 0.55 * r); set('head', -0.05 - pitch * 0.3 * r, 1.3 * r + glance, 0);
      set('legL', -0.2 * r, 0.25 * r, 0.1); set('legR', 0.2 * r, 0, -0.1); set('shinL', 0.12 * r); set('shinR', 0.12 * r);
      mix3('armL', HOLD.armL, AIM.armL, r); mix3('foreL', HOLD.foreL, AIM.foreL, r); P[b.armL * 6 + 2] += (pitch * 0.25 - 0.32 * (1 - nock)) * r;
      const a = DRAWN, c = AIM, q = REACH; for (const n of ['armR', 'foreR']) for (let k = 0; k < 3; k++) { let v = lerp(c[n][k], a[n][k], Math.max(draw, rel * 0.8)); v = lerp(v, q[n][k], reach); P[b[n] * 6 + k] = lerp(HOLD[n][k], v, r); }
      off('string', 0, draw * 0.66 * r + (rel > 0 ? Math.sin(u * 900) * 0.03 * rel : 0), 0); const has = r > 0.5 && u > 0.3 && u < 0.865; off('arrow', 0, has ? draw * 0.66 : -FAR, 0); hide(i); crowd.writePose(i);
    },
    // reload cycle: ram (u .1-.55), step back, ready; idle otherwise
    gunner(i, x, y, z, yaw, u, busy, t) {
      crowd.clearPose(); const ram = busy ? Math.sin(clamp((u - 0.12) / 0.4) * Math.PI * 4) * smoothstep(0.08, 0.14, u) * (1 - smoothstep(0.5, 0.56, u)) : 0, br = Math.sin(t * 1.7 + i) * 0.02; crowd.setRoot(i, x, y, z, yaw, HUMAN_SCALE);
      set('hips', 0, 0, 0); set('spine', 0.12 + ram * 0.16 + br); set('chest', 0.05 + ram * 0.08); set('head', -0.05, Math.sin(t * 0.5 + i) * 0.25 * (busy ? 0.2 : 1)); set('legL', -0.25 - ram * 0.1, 0, 0.08); set('shinL', 0.3); set('legR', 0.22, 0, -0.08); set('shinR', 0.15);
      set('armR', -0.75 - ram * 0.35, 0, -0.12); set('foreR', -0.85 + ram * 0.5); set('armL', -1.0 - ram * 0.35, -0.35, 0.05); set('foreL', -0.7 + ram * 0.4); set('rod', 0.05, 0, 0); hide(i); crowd.writePose(i);
    },
    // v = walking speed 0..1, ph = stride phase, work = 0..1 hammering blend, h = hammer cycle 0..1 (strike at .62)
    mason(i, x, y, z, yaw, v, ph, work, h, t) {
      crowd.clearPose(); const s = Math.sin(ph), c = Math.cos(ph), up = smoothstep(0.0, 0.42, h) * (1 - smoothstep(0.5, 0.62, h)), hit = smoothstep(0.55, 0.63, h) * (1 - smoothstep(0.66, 0.95, h)); crowd.setRoot(i, x, y + Math.abs(c) * 0.035 * v, z, yaw, HUMAN_SCALE);
      set('hips', 0, s * 0.08 * v, 0); set('spine', 0.06 + 0.1 * v + work * (0.12 + 0.22 * hit - 0.18 * up)); set('chest', 0.02, -s * 0.12 * v - work * 0.25 * up + work * 0.2 * hit); set('head', -0.04 + work * 0.1, (1 - work) * (1 - v) * Math.sin(t * 0.6 + i) * 0.4);
      set('legL', -s * 0.62 * v - 0.18 * work, 0, 0.06); set('legR', s * 0.62 * v + 0.2 * work, 0, -0.06); set('shinL', Math.max(0, c) * 0.85 * v + 0.12); set('shinR', Math.max(0, -c) * 0.85 * v + 0.12);
      const wr = 1 - work; set('armL', s * 0.5 * v * wr - work * 0.95, -0.3 * work, 0.1); set('foreL', -0.35 - 0.5 * work); set('armR', -s * 0.35 * v * wr - work * (1.0 + 1.55 * up - 0.1 * hit) - 0.25 * wr, 0, -0.12); set('foreR', -0.75 * wr - work * (0.35 + 0.85 * up - 0.2 * hit)); set('hammer', wr * 0.5 - work * 0.35 * up + work * 0.45 * hit); hide(i); crowd.writePose(i);
    },
    fx(i, hit, fade) { crowd.setFx(i, hit, 0, 0, fade); },
    reset() { crowd.freeAll(); roles.fill(null); crowd.commit(); },
  };
  return G;
}
