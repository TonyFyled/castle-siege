import * as THREE from 'three';
import { inv, smooth, noise1, track } from '../core/util.js';
import { createHall } from '../kit/hall.js';
// S1 cold open. One unbroken, confident dolly, until somebody heckles the documentary.
export default async function create(ctx) {
  const { M, L } = ctx, hall = createHall(ctx), cam = new THREE.PerspectiveCamera(44, ctx.aspect, .1, 260);
  const V0 = 1.15, STOP = .55, t1 = M.interrupt1 + .12, t2 = t1 + STOP, t3 = L.s1n3.start + .12, V1 = .55, UP = 1.7;
  const iS = k => k - k ** 3 + k ** 4 / 2, iR = k => k ** 3 - k ** 4 / 2;          // integrals of 1-smoothstep and smoothstep
  const T0 = ctx.start;
  function dist(t) {                                                              // travelled metres: speed integrated in closed form
    let d = V0 * (Math.min(t, t1) - T0); if (t > t1) d += V0 * STOP * iS(inv(t1, t2, t));
    if (t > t3) { d += V1 * UP * iR(inv(t3, t3 + UP, t)); if (t > t3 + UP) d += V1 * (t - t3 - UP) } return d }
  const Dstop = dist(t2);
  return { update(t) {
    const d = dist(t), k = Math.min(d / Dstop, 1.12), e = k * k * (3 - 2 * Math.min(k, 1));
    const y = 3.55 + (1.45 - 3.55) * Math.min(1, e), look = 6.4 + (3.1 - 6.4) * Math.min(1, e);
    cam.position.set(-.55 + .25 * k, y, -4 - d); cam.up.set(0, 1, 0); cam.lookAt(.15 - .1 * k, look, -4 - d - 24);
    const a = t - t1, nod = a > 0 ? Math.exp(-3.6 * a) * Math.sin(8.5 * a) * smooth(0, .3, a) : 0;    // the head sways once as the dolly is stopped
    const live = 1 - smooth(t1, t2, t) + smooth(t3, t3 + UP, t);                  // operator's float only while moving
    cam.rotation.x += -nod * .0045 + noise1(t * .4, 3) * .0006 * live; cam.rotation.y += noise1(t * .33, 5) * .0008 * live; cam.rotation.z += nod * .0012; cam.updateMatrixWorld();
    hall.update(t, cam);
    return { scene: hall.scene, camera: cam, post: { exposure: 1.0, bloom: .75, bloomThreshold: 1.1, vignette: .34, grain: .02, fade: smooth(T0, T0 + .8, t), aberration: .0012 } } } };
}
