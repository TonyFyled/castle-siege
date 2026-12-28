import * as THREE from 'three';
import { PLATEAU_Y, WALL } from '@core/config.js';
import { createSurfaceMaterial } from '@core/surface.js';
import { TAU, clamp, smoothstep } from '@core/utils.js';
// ============================================================================
// EARTHQUAKE — a warning tremor, eight seconds of heaving ground, two aftershocks. Walls and towers lose masonry, everybody loses their feet, and three
// fissures open across the lanes: rough ground that slows whoever marches over it. The loose stone makes repairs cheaper for as long as the dust hangs.
// ============================================================================
const SHOCK0 = 1.4, SHOCK1 = 9, MAX = 3, AFTER = [19, 33], FLOOR = 0.14;      // FLOOR: below King difficulty the quake alone brings nothing down

export function createQuake(game) {
  const V = new THREE.Vector3(), near = [], open = { value: 0 }; let mesh = null, auras = [], jolt = 0;
  const W = game.world;
  // ---- a fissure: a jagged trench drawn as a dark ribbon, with slabs of turf and rock thrown up along both lips -------------------
  function build(spots, rng) {
    const P = [], N = [], C = [], A = [], I = []; const v = (x, y, z, nx, ny, nz, r, g, b, k) => { P.push(x, y, z); N.push(nx, ny, nz); C.push(r, g, b); A.push(k); return P.length / 3 - 1; };
    for (const s of spots) {
      const n = 15, L = s.len, c = Math.cos(s.yaw), q = Math.sin(s.yaw), mid = []; let off = 0; for (let i = 0; i <= n; i++) { const u = i / n; off += (rng() - 0.5) * 1.5; off *= 0.86; mid.push([(u - 0.5) * L, off, (0.10 + 0.85 * Math.sin(u * Math.PI) ** 0.7) * (0.7 + 0.6 * rng())]); }
      const at = (a, b) => { const x = s.x + a * c - b * q, z = s.z + a * q + b * c; return [x, W.heightAt(x, z), z]; };
      let pl = -1, pr = -1, pm = -1; for (const [a, b, w] of mid) { const l = at(a, b - w), r = at(a, b + w), m = at(a, b), i0 = v(l[0], l[1] + 0.05, l[2], 0, 1, 0, 0.05, 0.036, 0.024, 0), i1 = v(m[0], m[1] + 0.035, m[2], 0, 1, 0, 0.004, 0.003, 0.0025, 0), i2 = v(r[0], r[1] + 0.05, r[2], 0, 1, 0, 0.05, 0.036, 0.024, 0); if (pl >= 0) I.push(pl, i0, pm, pm, i0, i1, pm, i1, pr, pr, i1, i2); pl = i0; pm = i1; pr = i2; }
      for (let i = 0; i < 44; i++) {
        const u = rng(), j = Math.min(n - 1, (u * n) | 0), m0 = mid[j], m1 = mid[j + 1], f = u * n - j, side = rng() < 0.5 ? -1 : 1, a = m0[0] + (m1[0] - m0[0]) * f, w = m0[2] + (m1[2] - m0[2]) * f, sz = (0.18 + 0.62 * rng() * rng()) * (0.4 + Math.sin(u * Math.PI)), b = m0[1] + (m1[1] - m0[1]) * f + side * (w + sz * (0.15 + 0.5 * rng())), p = at(a, b), yaw = rng() * TAU, tilt = side * (0.35 + 0.6 * rng()), rock = rng() < 0.45, cc = rock ? [0.21, 0.185, 0.15] : [0.105, 0.075, 0.046], k = 0.75 + 0.5 * rng();
        const e = new THREE.Euler(tilt * q + (rng() - 0.5) * 0.3, yaw, -tilt * c + (rng() - 0.5) * 0.3), M = new THREE.Matrix4().makeRotationFromEuler(e), hx = sz * (0.6 + 0.5 * rng()), hy = sz * (0.22 + 0.2 * rng()), hz = sz * (0.45 + 0.4 * rng()), X = [];
        for (let o = 0; o < 8; o++) X.push(new THREE.Vector3((o & 1 ? hx : -hx) * (0.75 + 0.4 * rng()), (o & 2 ? hy : -hy) * (0.8 + 0.4 * rng()), (o & 4 ? hz : -hz) * (0.75 + 0.4 * rng())).applyMatrix4(M));
        for (const [q0, q1, q2, q3, top] of [[0, 4, 6, 2, 0], [1, 3, 7, 5, 0], [0, 1, 5, 4, 0], [2, 6, 7, 3, 1], [0, 2, 3, 1, 0], [4, 5, 7, 6, 0]]) { const F = [X[q0], X[q1], X[q2], X[q3]], nn = new THREE.Vector3().crossVectors(new THREE.Vector3().subVectors(F[2], F[0]), new THREE.Vector3().subVectors(F[3], F[1])).normalize(), turf = top && !rock, col = turf ? [0.095 * k, 0.098 * k, 0.034 * k] : cc.map((t) => t * k * (top ? 1.1 : 0.85)), id = F.map((t) => v(p[0] + t.x, p[1] + t.y + sz * 0.10, p[2] + t.z, nn.x, nn.y, nn.z, ...col, 1 + p[1])); I.push(id[0], id[1], id[2], id[0], id[2], id[3]); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aLift', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); g.computeBoundingSphere(); return g;
  }
  const material = createSurfaceMaterial({ name: 'fissure', base: { color: 0xffffff, roughness: 0.96, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, layers: [{ uniforms: { uOpen: open }, vertexPars: 'attribute float aLift; uniform float uOpen;', vertexPosition: '{ if(aLift>.5){ float g=aLift-1.; transformed.y=mix(g-1.1,transformed.y,uOpen); } else transformed.y-=(1.-uOpen)*.4; }', fragment: 'vec4 n=texture2D(uNoiseTex,s.P.xz*.42),m=texture2D(uNoiseTex,s.P.xz*1.9+s.P.y); s.albedo*=(.62+.8*n.r)*(.7+.6*m.b); s.normal=perturbNormal(s.normal,s.P,(n.b+m.r*.4)*.09);' }] });

  const LANES = [[-24, 78, 0.5], [4, 86, 0.1], [30, 74, -0.55], [-6, 60, 0.25], [18, 98, -0.2]];
  function fissures(e) {
    const pick = [...LANES].sort(() => e.rng() - 0.5).slice(0, MAX).map(([x, z, y]) => ({ x: x + (e.rng() - 0.5) * 8, z: z + (e.rng() - 0.5) * 8, yaw: y + (e.rng() - 0.5) * 0.4, len: 13 + 5 * e.rng() })); clearGround();
    mesh = new THREE.Mesh(build(pick, e.rng), material); mesh.name = 'fissures'; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; game.scene.add(mesh); open.value = 0;
    for (const s of pick) { const p = new THREE.Vector3(s.x, W.heightAt(s.x, s.z), s.z); auras.push(game.auras.add({ id: `event:quake:${auras.length}`, team: 'attacker', center: p, radius: s.len * 0.42, group: 'fissure', effects: { speed: 0.55 } })); game.fx.spawn('dustBig', p, { scale: 1.5 }); game.fx.debris('stone', p, 16, { speed: 6, spread: 3, size: 0.32, life: 6 }); game.fx.decal('crack', p, { radius: s.len * 0.5, duration: 200 }); }
    e.data.fissures = pick; e.note = 'Three fissures across the lanes: raiders cross them at half pace.';
  }
  function clearGround() { for (const a of auras) a.stop(); auras = []; if (mesh) { game.scene.remove(mesh); mesh.geometry.dispose(); mesh = null; } }
  // masonry comes down: damage in proportion to the wall, dust and blocks from the parapet, bruises for whoever stands below, friend or foe
  function crumble(e, t, share, legend) {
    if (!t || !t.alive || t.breached) return 0; const least = legend ? 0 : t.maxHp * FLOOR, amount = Math.min(t.maxHp * share, t.hp - least); if (amount <= 0) return 0; const d = t.def, x = d ? d.x : t.position.x, z = d ? d.z : t.position.z;
    game.damage.applyDamage(t, amount, null, { type: 'blunt', point: V.set(x, PLATEAU_Y + 6, z).clone() });
    for (let i = 0; i < 3; i++) { const u = d ? (e.rng() - 0.5) * d.length * 0.8 : 0, px = x + (d ? Math.cos(d.yaw) * u : (e.rng() - 0.5) * 3), pz = z + (d ? -Math.sin(d.yaw) * u : (e.rng() - 0.5) * 3); V.set(px, t.kind === 'tower' ? t.position.y + (t.height || 8) * 0.8 : PLATEAU_Y + WALL.height, pz); game.fx.debris('stone', V, 7, { speed: 3.4, spread: 1.4, size: 0.42, life: 7 }); game.fx.spawn('stoneBurst', V, { scale: 0.9 }); V.y = PLATEAU_Y + 0.4; game.fx.spawn('dust', V, { scale: 1.6 }); }
    V.set(x, PLATEAU_Y, z); game.damage.applyArea(V, 5, 22, null, { team: 'attacker', type: 'blunt', falloff: 0.5 }); game.damage.applyArea(V, 5, 12 * e.power, null, { team: 'defender', type: 'blunt', structures: 0 }); return amount;
  }
  function stagger(sec) { for (const q of game.enemies.getActiveEnemies()) if (q.alive) game.enemies.applyStatus(q, 'stun', { duration: q.big ? sec * 0.6 : sec }); for (const d of game.defenders.list) game.defenders.applyStatus(d, 'stun', { duration: sec * 0.6 }); }

  const quake = {
    begin(e) {
      const D = e.data; D.hits = []; D.lost = 0; D.rocked = false; D.shook = 0; W.env.weather.set('event:quake', { dust: 0.9, gust: 0.35 }, 5); D.loop = game.audio.loop('evQuake', null, { bus: 'ambience', volume: 0.25, fade: 0.6, wet: 0.1 });
      const walls = W.walls.filter((w) => !w.breached).sort(() => e.rng() - 0.5).slice(0, 3 + (e.power > 1.2 ? 1 : 0)), towers = game.defense.structures.filter((s) => s.kind === 'tower' && s.alive).sort(() => e.rng() - 0.5).slice(0, 2); const L = [...walls.map((t) => [t, 0.17]), ...towers.map((t) => [t, 0.13]), [W.gate, 0.08]];
      L.forEach((q, i) => D.hits.push({ t: SHOCK0 + 0.8 + ((SHOCK1 - SHOCK0 - 2) * i) / L.length, target: q[0], share: q[1] * e.power })); D.after = AFTER.slice();
    },
    step(e, h) {
      const D = e.data, t = e.age; const k = t < SHOCK0 ? 0.25 * (t / SHOCK0) : t < SHOCK1 ? Math.sin(((t - SHOCK0) / (SHOCK1 - SHOCK0)) * Math.PI) ** 0.5 : 0; jolt = Math.max(k, jolt * Math.exp(-h * 1.4));
      if ((D.shook -= h) <= 0 && jolt > 0.04) { D.shook = 0.16; game.cameraCtl.shake(0.10 + 0.24 * jolt); }
      if (!D.rocked && t > SHOCK0) { D.rocked = true; D.loop.setVolume(1, 0.5); game.audio.play('stoneCollapse', null, { volume: 0.9 }); stagger(1.9); fissures(e); }
      if (mesh && open.value < 1) open.value = smoothstep(0, 1, clamp((t - SHOCK0) / 3.6));
      while (D.hits.length && t > D.hits[0].t) { const q = D.hits.shift(); D.lost += crumble(e, q.target, q.share, e.power >= 1.3); if (D.hits.length === 2) stagger(0.9); }
      if (t > SHOCK1 && !D.calm) { D.calm = true; D.loop.setVolume(0.12, 2.5); W.env.weather.set('event:quake', { dust: 0.35 }, 9); }
      if (D.after.length && t > D.after[0]) { D.after.shift(); jolt = 0.6; game.audio.play('evThunder', null, { volume: 0.7, pitch: 0.7 }); stagger(0.7); const w = W.walls[(e.rng() * W.walls.length) | 0]; D.lost += crumble(e, w, 0.05 * e.power, false); }
    },
    stop(e, hard) { e.data.loop?.stop(hard ? 0.05 : 4); if (!hard) { W.env.weather.clear('event:quake', 14); e.outcome = `The walls lost ${Math.round(e.data.lost || 0)} strength. The fissures stay until dawn.`; if (game.state.phase === 'dawn' || game.state.phase === 'day') clearGround(); } else clearGround(); },
  };
  return { handlers: { quake }, dawn: clearGround, reset() { clearGround(); jolt = 0; open.value = 0; }, meshes: () => (mesh ? [mesh] : []) };
}
