import * as THREE from 'three';
import { inv, smooth, lerp, ease, noise1, breathe, look, hash } from '../core/util.js';
import { blob } from '../core/materials.js';
import { createClassroom, peg, R } from '../kit/classroom.js';
// S4 this really happened. 1956, in peg-wood and chalk, taken entirely seriously.
export default async function create(ctx) {
  const { M, L } = ctx, room = createClassroom(ctx), { scene } = room, cam = new THREE.PerspectiveCamera(36, ctx.aspect, .1, 40);
  const P = (o, x, z, ry, sit = 0) => { const p = peg(o); p.g.position.set(x, sit, z); p.g.rotation.y = ry; p.x = x; p.z = z; p.ry = ry; p.sit = sit; scene.add(p.g); p.sh = blob(.75, .75, { opacity: .6 }); p.sh.position.set(x, .006, z); p.sh.visible = !sit; scene.add(p.sh); return p };
  const chalkman = P({ suit: '#3a3d44', tie: '#121215', hair: '#94836f', style: 'part', glasses: true, height: 1.56, seed: 1, brows: -.4 }, 1.35, -2.72, .5);
  const piper = P({ suit: '#8d8470', tie: '#2a2320', hair: '#8f8a82', style: 'bald', moustache: true, pipe: true, pattern: 'check', height: 1.5, seed: 2, waistcoat: '#5a5344' }, 2.42, -1.72, 1.15);
  const young = P({ suit: '#23262c', tie: '#c9c4b4', hair: '#2f2822', style: 'quiff', height: 1.62, seed: 3, pattern: 'pin' }, 4.10, -1.66, -1.05);
  const sitA = P({ suit: '#5b5f66', tie: '#1a1a1e', hair: '#4a3320', style: 'part', height: 1.42, seed: 4, brows: .6 }, -.98, -.42, 2.62, .0);
  const sitB = P({ suit: '#2c2a28', tie: '#8a857a', hair: '#c9c3b6', style: 'part', glasses: true, height: 1.40, seed: 5, moustache: true }, .55, -.36, 3.5, .0);
  const winman = P({ suit: '#b9b19c', tie: '#33302a', hair: '#2a1c12', style: 'quiff', height: 1.54, seed: 6 }, -3.35, -1.1, 1.2);
  // chalk in hand, clipboard for the young one
  { const m = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: .9 }); const c = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .07, 10), m); c.position.set(0, -.30, .015); c.rotation.x = .5; chalkman.arms.R.el.add(c);
    const b = new THREE.Group(); const w = new THREE.Mesh(new THREE.BoxGeometry(.20, .28, .012), new THREE.MeshStandardMaterial({ color: 0xd0aa74, roughness: .6 })); w.castShadow = true; const pp = new THREE.Mesh(new THREE.PlaneGeometry(.175, .24), new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: .9 })); pp.position.z = .008; b.add(w, pp); b.position.set(-.02, -.26, .07); b.rotation.set(-1.1, 0, .1); young.arms.L.el.add(b) }
  scene.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.receiveShadow = true });
  const arm = (a, sx, sz, el, sy = 0) => { a.sh.rotation.set(sx, sy, sz); a.el.rotation.x = el };
  const idle = (p, t, i, turn = 0, nod = 0) => { p.g.rotation.y = p.ry + noise1(t * .22, 10 + i) * .05 + turn; p.g.rotation.z = noise1(t * .3, 20 + i) * .010; p.head.rotation.set(noise1(t * .35, 30 + i) * .035 + nod, noise1(t * .27, 40 + i) * .16, noise1(t * .25, 50 + i) * .03) };
  const cB = L.s4n2.start - .12, cC = L.s4n2.start + 4.55, cD = L.s4n3.start - .18, S = ctx.start, E = ctx.end, rev = M.boardReveal;
  const smoke = []; for (let i = 0; i < 5; i++) { const b = blob(.1, .1, { color: 0xffffff, opacity: 0, additive: true }); b.rotation.x = 0; b.renderOrder = 7; scene.add(b); smoke.push(b) } const tip = new THREE.Vector3();
  return { update(t) {
    room.tick(t); room.setLine(t >= cC); room.clock.userData.s.visible = t < cD; let post = { bw: 1, contrast: 1.13, exposure: 1.0, vignette: .42, grain: .055, scratch: .45, flicker: .035, bloom: .7, bloomThreshold: 1.15, saturation: 1, aperture: .5, focus: 5, maxBlur: 12 };
    // base poses, all functions of t
    [chalkman, piper, young, sitA, sitB, winman].forEach((p, i) => idle(p, t, i)); chalkman.g.position.x = chalkman.x; chalkman.sh.position.x = chalkman.x;
    const w = Math.sin(t * 5.2) * .5 + Math.sin(t * 8.1) * .3; arm(chalkman.arms.R, 0, -2.02 + w * .035, -.10, -.42 + w * .05); arm(chalkman.arms.L, .1, .12, -.25);
    arm(piper.arms.R, -.75, -.05, -1.75); arm(piper.arms.L, .15, .10, -.2); arm(young.arms.L, -.55, .05, -1.05); arm(young.arms.R, -.4 + noise1(t * .8, 5) * .06, -.05, -1.25); arm(sitA.arms.R, -.6, -.1, -.9); arm(sitA.arms.L, -.6, .1, -.9); arm(sitB.arms.R, -.5, -.1, -1.0); arm(sitB.arms.L, -.6, .1, -.8); arm(winman.arms.R, .25, -.16, -.5); arm(winman.arms.L, .25, .16, -.5);
    room.setSun([.80, -.41, -.25], 1, 1); room.setClock(10 * 3600 + 9 * 60 + (t - S) + 20);
    if (t < cB) {                                                                       // A. the room
      const k = inv(S, cB, t), e = k * k * (3 - 2 * k) * .55 + k * .45; look(cam, [lerp(2.05, 1.45, e), lerp(2.0, 1.74, e), lerp(5.3, 3.95, e)], [lerp(-.05, .12, e), lerp(1.36, 1.42, e), -2.6], 38); breathe(cam, t, .004, .35, 3);
      const a = t - S, g = Math.exp(-a * 2.6), f = Math.floor(a * 18), j = hash(f + 5) - .5, j2 = hash(f + 77) - .5; cam.rotation.x += g * (.020 * j + .03 * Math.exp(-a * 4) * Math.sin(a * 24)); cam.rotation.z += g * .006 * j2; cam.updateMatrixWorld();
      post = { ...post, focus: lerp(7.6, 6.4, e), aperture: .55, fade: smooth(S - .22, S + .75, t) * (1 - g * .35 * hash(f + 31)), flicker: .035 + .35 * g, scratch: .5 + .5 * g, exposure: 1 + .5 * g * hash(f + 13) };
    } else if (t < cC) {                                                                // B. two scientists and a machine
      chalkman.g.position.x = chalkman.sh.position.x = .85;
      const k = inv(cB, cC, t); look(cam, [lerp(2.15, 2.45, k), lerp(1.36, 1.40, k), lerp(1.45, 1.0, k)], [3.16, 1.30, -2.3], 32); breathe(cam, t, .003, .35, 9);
      const lean = smooth(cB + 1.5, cB + 2.6, t) - smooth(cB + 3.4, cB + 4.2, t); piper.g.rotation.x = lean * .085; piper.head.rotation.x += lean * .08; const q = smooth(cB + 2.9, cB + 3.5, t); young.head.rotation.y += q * .62; piper.head.rotation.y += -.5 * smooth(cB + 3.7, cB + 4.3, t); post = { ...post, focus: 3.1, aperture: .75, maxBlur: 13 };
    } else if (t < cD) {                                                                // C. the plan
      const k = smooth(rev - 1.15, rev + .08, t) * .98 + .02 * inv(cC, rev, t), k2 = inv(rev, cD, t); const bx = R.BX - R.BW / 2, ty = R.BY0 + R.BH - (965 / 4096 * R.BW) + .02, cx = bx + (1850 + 985) / 4096 * R.BW; look(cam, [lerp(cx - 1.95, cx - .10, k), lerp(1.98, 1.50, k), lerp(-1.45, .10 - .16 * k2, k ** 1.2)], [lerp(cx - 1.98, cx + .02, k), lerp(ty + .83, ty + .05, k), R.Z], 38); breathe(cam, t, .0025, .3, 14);
      const s = smooth(rev - .62, rev + .02, t); chalkman.g.position.x = lerp(cx + .25, cx + 1.42, s); chalkman.sh.position.x = chalkman.g.position.x; chalkman.g.position.z = -2.86; chalkman.g.rotation.y = lerp(2.5, -.42, smooth(rev - .55, rev + .25, t)); chalkman.g.rotation.z = -.06 * Math.sin(Math.PI * inv(rev - .62, rev + .1, t)); const st = smooth(rev - .5, rev + .1, t); arm(chalkman.arms.R, lerp(-2.0, -.25, st), lerp(-.2, -1.72, st), lerp(-.5, -.12, st)); chalkman.head.rotation.set(-.02, .10 + .1 * noise1(t * .4, 3), .03); post = { ...post, focus: 3.1, aperture: .5, maxBlur: 8 };
    } else {                                                                            // D. summers go by
      const a = t - cD, T = E - cD, k = a / T; look(cam, [lerp(-2.28, -2.40, k), lerp(1.62, 1.70, k), lerp(-.35, -.55, k)], [-3.62, 2.02, R.Z], 40); breathe(cam, t, .002, .3, 21);
      const ea = a - .22 * Math.sin(Math.min(1, a / .9) * Math.PI) / Math.PI, day = ea * 1.02 + .36; room.setClock(10 * 3600 + 700 + ea * 41000);       // the hands run; summers of light cross the wall
      const ph = day % 1, up = Math.sin(ph * Math.PI) ** .8; room.setSun([.8, -.30 - .42 * Math.sin(ph * Math.PI), lerp(-.26, -1.05, ph)], 1.0 * up, .06 + .94 * up, .14 + .50 * up);
      winman.g.position.set(-3.4, 0, 3.2); winman.sh.position.set(-3.4, .006, 3.2); post = { ...post, focus: 2.4, aperture: .5, maxBlur: 9 };
    }
    if (t < cD) { winman.g.position.set(winman.x, 0, winman.z); winman.sh.position.set(winman.x, .006, winman.z) } if (t < cC || t >= cD) { chalkman.g.position.z = chalkman.z } if (!(t >= cB && t < cC)) piper.g.rotation.x = 0; chalkman.sh.position.z = chalkman.g.position.z;
    piper.g.updateMatrixWorld(true); piper.pipeTip.getWorldPosition(tip); smoke.forEach((b, i) => { const p = ((t * .28 + i / 5) % 1 + 1) % 1; b.position.set(tip.x + .05 * Math.sin(p * 5 + i * 2) * p + .06 * p, tip.y + p * .42, tip.z + .03 * Math.sin(p * 4 + i)); const s = .35 + p * 2.1; b.scale.set(s, s, s); b.quaternion.copy(cam.quaternion); b.material.opacity = .16 * Math.sin(Math.PI * Math.min(1, p * 1.05)) * (1 - p) });
    return { scene, camera: cam, post } } };
}
