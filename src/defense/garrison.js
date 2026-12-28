import * as THREE from 'three';
import { Crowd } from '@core/crowd.js';
import { HUMAN_SCALE } from '@core/config.js';
import { clamp } from '@core/utils.js';
import { memory, follow, lower, trunk, feet, swingArm, armOf, actAt, borrow, lo, O, resetO, Ease, ss } from '@core/body.js';
import { ARMOR_DEPTH_ALPHA } from '@enemies/armor.js';
import { Rig } from '@enemies/rig.js';
import { fall, fallTime } from '@enemies/anim.js';
import { buildYeoman } from '@army/models.js';
import { pose as soldier, twoHand } from '@army/clips.js';
import { makeMaterial, code } from '@army/livery.js';
// ============================================================================
// GARRISON — bowmen and gunners on the towers, masons, and the people of the castle. They share the body, skeleton and motion of the player's own soldiers
// (src/army), in the garrison's blue or in their own clothes. One crowd, one draw call; gear nobody carries is put away.
//   const i = G.alloc('archer'|'gunner'|'mason'|'folk', seed)      then one call per frame:
//   G.archer(…) G.gunner(…) G.mason(…) G.folk(i, x, y, z, yaw, act, t)  G.fallen(i, x, y, z, yaw, t, seconds since)      t is a running clock in seconds
// The steps come from the distance really travelled, so callers only say where a man is and what he is doing.
// ============================================================================
const { sin, cos, max, min, PI } = Math, FAR = -90, S = HUMAN_SCALE, LEGS = ['hips', 'thL', 'shL', 'ftL', 'toL', 'thR', 'shR', 'ftR', 'toR'];
const GEAR = ['shd', 'ham', 'rod', 'hH', 'hK', 'hF', 'mH', 'mM', 'qv', 'pk', 'apr', 'jk', 'cl1'];
const ROLES = {
  archer: { gear: ['shd', 'hK', 'mM', 'qv', 'jk'], tint: [0.095, 0.15, 0.38], livery: 0 }, gunner: { gear: ['rod', 'hK', 'jk'], tint: [0.1, 0.14, 0.32], livery: 0 },
  mason: { gear: ['ham', 'hF', 'apr', 'pk'], tint: [0.15, 0.095, 0.052], livery: 4 }, folk: { gear: [], tint: [0.2, 0.125, 0.065], livery: 5 },
};
const REST = [-0.33, -0.25, 0.19, 0.02, 1, 0.05], R = new Float64Array(6);

export function createGarrison(game, capacity = 48) {
  const M = buildYeoman(true), crowd = new Crowd({ name: 'garrison', geometry: M.geometry, skeleton: M.skeleton, capacity, depthAlpha: ARMOR_DEPTH_ALPHA, makeMaterial: makeMaterial('army', { mud: 0.4 }) }); game.scene.add(crowd.mesh);
  crowd.material.customProgramCacheKey = () => 'army_body'; crowd.mesh.customDepthMaterial.customProgramCacheKey = () => 'army_depth';
  const b = crowd.bone, P = crowd.pose, rig = new Rig(M.skeleton), B = rig.B, ease = new Ease(crowd.nb, capacity, LEGS.map((n) => b[n])), men = new Array(capacity).fill(null), _n = new THREE.Vector3();
  const anim = (seed) => ({ phase: seed, v: 0, move: 0, time: seed * 60, clip: null, ct: 0, guard: 0, wall: 0, brace: 0, kneel: 0, load: 0, keep: 0, lance: false, gx: 0, gz: 0, hx: 0, hz: -1, aim: 0, seed, cx: 0, cz: 0, rear: 0, tw: 0, vr: 0, dir: 0, turn: 0, mem: memory() });
  // what he wears. bits: 1 hat or hood, 2 apron, 4 hammer
  function wear(m, bits) {
    if (m.bits === bits) return; m.bits = bits; const own = new Set(ROLES[m.role].gear); if (m.role === 'folk') { if (bits & 1) { if (m.a.seed < 0.55) { own.add('hH'); own.add('mH'); } else own.add('hF'); } if (bits & 2) own.add('apr'); else if (m.a.seed * 7 % 1 > 0.45) own.add('jk'); if (bits & 4) own.add('ham'); }
    m.hide.length = 0; for (const g of GEAR) if (!own.has(g) && b[g] !== undefined) m.hide.push(b[g]);
  }
  // one evaluated frame: distance, rate, change of action, pose, easing. far men are posed every second or third frame
  function draw(i, x, y, z, yaw, t, key, make, { still = false, deck = false, dt = 0 } = {}) {
    const m = men[i]; if (!m) return; const a = m.a, d = dt || t - m.t; m.t = t; if (d > 0) m.tick += min(d, 0.1); const c = game.camera?.position, far = c ? (x - c.x) ** 2 + (y - c.y) ** 2 + (z - c.z) ** 2 : 0, rate = far > 21000 ? 3 : far > 6400 ? 2 : 1; m.n++; if (rate > 1 && (m.n + i) % rate && m.key === key) return;
    const h = m.tick; m.tick = 0; a.time += h; follow(a, x, z, yaw, h, S, 1, 6, still);
    if (deck || still) { a.gx *= 0.8; a.gz *= 0.8; } else if (game.world?.normalAt) { game.world.normalAt(x, z, _n); const sy = sin(yaw), cy = cos(yaw), gx = -_n.x / _n.y, gz = -_n.z / _n.y, q = min(1, h * 8); a.gx += (gx * cy - gz * sy - a.gx) * q; a.gz += (gx * sy + gz * cy - a.gz) * q; }
    let cut = false, all = false; if (key !== m.key || (a.clip && a.ct < m.ct - 0.2)) { if (m.key) { cut = true; all = still || m.still; if (!all) a.mem.cut = true; } if (a.clip) a.vr = Math.floor(Math.random() * 6); m.key = key; m.still = still; } m.ct = a.ct;
    const pitch = make(a) || 0; ease.run(i, P, h, cut, all ? 11 : 13, all); for (let k = 0; k < m.hide.length; k++) P[m.hide[k] * 6 + 4] = FAR; crowd.setRoot(i, x, y, z, yaw, S, pitch, 0); crowd.writePose(i);
  }
  const swing = (s, m, br, y = -0.335) => { const g = s ? -1 : 1, T = rig.S0[s]; swingArm(rig, s, m, 0.255 * g - T[0], y + br * 0.5 - T[1], 0.07 - T[2], 0.75 * g, -0.7, -0.6); };
  const apron = () => { if (B.apr === undefined) return; const l = P[B.thL * 6], r = P[B.thR * 6], f = min(0, l, r); rig.set(B.apr, f * 0.22 - 0.02 - O.RX * 0.5, 0, 0); rig.set(B.ap2, f * 0.62, 0, 0.06 * (l - r)); };
  const start = () => { rig.begin(P); resetO(); if (B.arw !== undefined) rig.off(B.arw, 0, -60, 0); }, w = rig.L.hipX * 1.05;
  // standing or walking body with a designed bend of the trunk; the arms follow after this
  const body = (a, sp = 0, cy = 0, cr = 0, act = null) => { lower(rig, a, 1, w, O); trunk(rig, O, act, a.move, sp, cy, cr, sin(a.time * 1.7) * 0.012); feet(rig, a, 1); a.tw = lo.tw; };
  const hand = (s, x, y, z, ex = 0.75, ey = -0.8, ez = -0.2) => { const g = s ? -1 : 1; rig.arm(s, x * g, y, z, ex * g, ey, ez); const f = rig.Rf[s]; rig.orient(s ? B.haR : B.haL, f, f[2], f[5], f[8], f[1], f[4], f[7]); };
  // ---- the rammer: at rest upright beside the boot, at work driven down the barrel with both hands and the whole body
  function rammer(a, st) {
    start(); if (st < 0) { const br = sin(a.time * 1.7) * 0.012, m = a.move; body(a, 0.02); rig.look(0.02, (1 - m) * (sin(a.time * 0.37 + a.seed * 9) * 0.55 + sin(a.time * 0.83) * 0.1), 0); rig.arm(1, REST[0] + 0.08 * m, REST[1] + 0.22 * m + br * 0.4, REST[2] + 0.02 * m, -0.8, -0.55, -0.45); rig.grip(1, REST[3], REST[4], REST[5] - 0.6 * m); swing(0, m, br); return; }
    O.fight = 1; O.hy = -0.05 - 0.05 * st; O.hz = -0.07 + 0.20 * st; O.ry = -0.30 + 0.22 * st; body(a, 0.12 + 0.22 * st, -0.50 + 0.52 * st); rig.look(0.16, 0.05, 0); R[0] = -0.27 + 0.08 * st; R[1] = -0.19 + 0.05 * st; R[2] = -0.06 + 0.40 * st;
    const y = Math.atan2(rig.Rc[2], rig.Rc[8]), dx = -sin(y), dz = cos(y); R[3] = dx; R[4] = 0.02 + O.RX + 0.12 + 0.22 * st; R[5] = dz; twoHand(rig, R, 0.46, -0.7, -0.8, -0.2);
  }
  // ---- townspeople
  const ACT = {
    stand(a) { body(a, 0.02); const m = a.move, i = 1 - m; rig.look(0.03, i * (sin(a.time * 0.5) * 0.45 + sin(a.time * 0.83) * 0.12) + lo.hd[1], lo.hd[2] * 0.7); swing(0, m, 0); swing(1, m, 0); },
    look(a) { const t = a.time, k = Math.tanh(2.2 * sin(t * 0.95)); O.ry = 0.10 * k; body(a, 0.08, 0.30 * k); rig.look(0.02, 1.0 * k, 0); const q = 0.012 * sin(t * 9); hand(0, 0.055, -0.10 + q, 0.27); hand(1, 0.045, -0.115 - q, 0.29); },
    cough(a) { const t = a.time, on = ss(-0.1, 0.35, sin(t * 0.9)), k = on * max(0, sin(t * 6.5)) ** 1.5; O.hy = -0.02 - 0.03 * k; body(a, 0.22 + 0.10 * on + 0.20 * k, 0.05, 0.03); rig.look(0.34 + 0.22 * k, 0.08, 0.04); hand(1, 0.03, 0.16 + 0.03 * k, 0.24 - 0.02 * k, 0.7, -0.9, 0); hand(0, 0.07, -0.13, 0.20, 0.9, -0.5, -0.2); },
    // bends down, takes something up with each hand in turn and puts it into the crook of the other arm
    gather(a) { const t = a.time * 1.9, k = 0.5 - 0.5 * cos(t), s = Math.floor(t / (2 * PI)) & 1; O.hy = -0.22 - 0.16 * k; O.hz = -0.10 - 0.07 * k; O.rx = 0.18; O.fight = 0.5; const th = 0.62 + 0.56 * k; body(a, th, (s ? 1 : -1) * 0.16 * k); rig.look(0.55 + 0.15 * k, 0, 0); const n = th + O.RX, r = 0.42 + 0.11 * k, T = rig.S0[0]; hand(s, 0.13, T[1] - cos(n - 0.25 * k) * r, T[2] + sin(n - 0.25 * k) * r, 0.8, 0.1, -0.5); hand(1 - s, 0.12, -0.02, 0.27, 0.9, -0.4, -0.2); },
    cheer(a) { const u = (a.time * 0.62) % 1, c = actAt('cheer', u, 0.5, a.seed * 3); borrow(O, c, rig, 1, 0); body(a, 0, 0, 0, c); rig.look(-0.12, lo.hd[1], 0); armOf(rig, 0, c); armOf(rig, 1, c); },
    // on the bench of a wagon, reins in both hands
    ride(a) { const t = a.time, jog = 0.012 * sin(t * 7.3) + 0.008 * sin(t * 11.9); rig.body(0, jog, 0, -0.10, 0.03 * sin(t * 0.7), 0.02 * sin(t * 2.3), 0.12 + jog * 3, 0, -0.02 * sin(t * 2.3), 0.14 + jog * 2, 0.04 * sin(t * 0.6), 0); rig.look(0.04, 0.45 * Math.tanh(1.6 * sin(t * 0.4)), 0); for (let s = 0; s < 2; s++) { const g = s ? -1 : 1; rig.leg(s, 0.13 * g, 0.50 + (s ? 0.03 : 0), 0.52 - (s ? 0.10 : 0), -0.15, 0.18 * g); hand(s, 0.09, -0.15 + jog + 0.02 * sin(t * 1.4 + s), 0.31, 0.85, -0.7, -0.2); } },
    // on the ground, one knee drawn up, arms round it
    sit(a) { const t = a.time, br = 0.02 * sin(t * 1.5), nod = 0.10 * (0.5 + 0.5 * sin(t * 0.45)); rig.body(0, -0.80, -0.05, -0.20, 0, 0, 0.42 + br, 0.06, 0.03, 0.34 + br, 0.04, 0.02); rig.look(0.42 + nod, 0.12 * sin(t * 0.33), 0.05); rig.leg(0, 0.17, 0.115, 0.66, -0.35, 0.28, 0, 0, 0.35); rig.leg(1, -0.13, 0.09, 0.36, 0, -0.12, 0, 0, -0.10); hand(1, 0.03, -0.10, 0.34, 0.9, -0.5, 0); hand(0, 0.07, -0.13, 0.32, 0.9, -0.6, 0); },
  };
  const G = {
    crowd,
    alloc(role, seed = Math.random()) { const i = crowd.alloc(); if (i < 0) return -1; const q = ROLES[role], v = 0.85 + seed * 0.3; ease.clear(i); men[i] = { role, a: anim(seed), hide: [], bits: -1, key: '', ct: 0, t: 0, tick: 0, n: 0, still: false }; wear(men[i], 1); crowd.setTint(i, q.tint[0] * v, q.tint[1] * v, q.tint[2] * v, code(q.livery, 1, seed)); return i; },
    free(i) { if (i >= 0) { crowd.free(i); men[i] = null; } },
    // own dye for somebody's clothes
    dye(i, t) { const m = men[i]; if (m) crowd.setTint(i, t[0], t[1], t[2], code(ROLES[m.role].livery, 1, m.a.seed)); }, wear(i, bits) { if (men[i]) wear(men[i], bits); },
    // u = shot cycle 0..1 (release at .86), ready = 0 idle .. 1 combat stance, pitch = aim elevation. The bow stays up between two shots
    archer(i, x, y, z, yaw, u, ready, pitch, t, deck = true) { const m = men[i]; if (!m) return; const a = m.a, on = ready > 0.04; a.clip = on ? 'shoot' : null; a.ct = u < 0.86 ? (u * 0.74) / 0.86 : 0.74 + ((u - 0.86) * 0.26) / 0.14; a.keep = on ? ss(0.04, 0.9, ready) : 0; a.guard = 0; a.aim = pitch; draw(i, x, y, z, yaw, t, on ? 'shoot' : 'bow', (q) => { soldier(rig, P, q, 'bow'); }, { deck }); },
    // reload cycle: ram (u .08-.56), step back, ready; idle otherwise
    gunner(i, x, y, z, yaw, u, busy, t) { const m = men[i]; if (!m) return; const on = busy && u > 0.08 && u < 0.56, q = on ? 0.5 - 0.5 * cos(((u - 0.08) / 0.48) * 4 * PI) : -1; m.a.clip = null; draw(i, x, y, z, yaw, t, on ? 'ram' : 'rod', (a) => rammer(a, on ? q * q * (3 - 2 * q) : -1), { deck: true }); },
    // work = 0..1 hammering blend, h = hammer cycle 0..1 (strike at .62)
    mason(i, x, y, z, yaw, work, h, t) { const m = men[i]; if (!m) return; const a = m.a, on = work > 0.5; a.clip = on ? 'hammer' : null; a.ct = h < 0.62 ? (h * 0.55) / 0.62 : 0.55 + ((h - 0.62) * 0.45) / 0.38; a.guard = work; draw(i, x, y, z, yaw, t, on ? 'hammer' : 'tool', (q) => { soldier(rig, P, q, 'tool'); }); },
    folk(i, x, y, z, yaw, act, t) {
      const m = men[i]; if (!m) return; const a = m.a, bow = m.role === 'archer', tool = (m.bits & 4) > 0, work = act === 'work', go = act === 'walk' || act === 'stand', still = act === 'ride' || act === 'sit'; a.keep = 0; a.guard = work ? 1 : 0; a.clip = null; if (work) { a.clip = 'hammer'; a.ct = (t * 0.78) % 1; } const key = work ? 'hammer' : go ? (bow ? 'bow' : tool ? 'tool' : 'stand') : act;
      draw(i, x, y, z, yaw, t, key, (q) => { if (work || (go && tool && !bow)) soldier(rig, P, q, 'tool'); else if (go && bow) soldier(rig, P, q, 'bow'); else { start(); (ACT[act] || ACT.stand)(q); apron(); } }, { still });
    },
    // struck down (sec seconds ago), or thrown from a tower that comes down under him
    fallen(i, x, y, z, yaw, t, sec, kind = 'back', dur = 0) { const m = men[i]; if (!m) return; dur = dur || fallTime(kind, m.a.seed); m.a.clip = null; draw(i, x, y, z, yaw, t, 'fall', (a) => { const q = clamp(sec / dur); fall(rig, P, kind, q, 1, a.seed); return -Math.atan(a.gz) * ss(0.35, 0.75, q); }, { still: true }); },
    grip(i, out) { crowd.socket(i, b.shd, out); return out; },
    fx(i, hit, fade) { crowd.setFx(i, hit, 0, 0, fade); },
    reset() { crowd.freeAll(); men.fill(null); crowd.commit(); },
  };
  return G;
}
