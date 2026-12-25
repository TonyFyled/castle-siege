import * as THREE from 'three';
import { mat4 } from '@world/build.js';
import { TAU } from '@core/utils.js';
import { grid } from './kit.js';
// ============================================================================
// GROUND CONTACT — frames that sit on the terrain and lean with it, plus draped heaps whose rim dives under the surface (no visible edge).
// ============================================================================
const UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1);
// matrix at (x, z): yaw ry, up vector blended towards the terrain normal by align, then sunk by sink metres
export function ground(world, x, z, ry = 0, { align = 0.85, sink = 0, s = 1 } = {}) {
  world.normalAt(x, z, N); N.lerp(UP, 1 - align).normalize(); Q.setFromUnitVectors(UP, N); P.set(x, world.heightAt(x, z) - sink, z);
  return new THREE.Matrix4().compose(P, Q, ONE).multiply(mat4(0, 0, 0, ry, 0, 0, s));
}
// heap of earth, ash or rubble bed draped on the terrain: radii a, b, height h
export function heap(m, world, x, z, a, b, h, ry = 0, { nu = 14, nv = 4, rough = 0.18, su, sv } = {}) {
  const c = Math.cos(ry), s = Math.sin(ry), rim = Array.from({ length: nu }, () => 1 - rough * m.rng()), bump = Array.from({ length: nu * (nv + 1) }, () => (m.rng() - 0.5) * rough);
  grid(m, nu, nv, (u, v, i, j) => { const k = i % nu, r = (1 - v) * rim[k], t = u * TAU, lx = Math.sin(t) * r * a, lz = Math.cos(t) * r * b, X = x + lx * c + lz * s, Z = z - lx * s + lz * c, q = 1 - r / rim[k]; return [X, world.heightAt(X, Z) - 0.07 + (h + 0.07) * Math.sin(Math.min(1, q * 1.15) * Math.PI / 2) * (1 + (v > 0 && v < 1 ? bump[k + j * nu] : 0)), Z]; }, { wrap: true, su: su ?? (a + b) * 2, sv: sv ?? (a + b) / 2 });
}
