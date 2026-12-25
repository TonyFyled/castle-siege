import * as THREE from 'three';
import { GATE, KEEP, PLATEAU_Y, WALL } from '@core/config.js';
// Ray picking against simple volumes: upright cylinders for structures and crews, oriented boxes for walls, gate and keep.
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _box = new THREE.Box3(), _r = new THREE.Ray(), _h = new THREE.Vector3(), _g = new THREE.Vector3();
function cylinder(ray, x, y, z, r, h) {
  const ox = ray.origin.x - x, oz = ray.origin.z - z, dx = ray.direction.x, dz = ray.direction.z, a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - r * r; let t0 = 0, t1 = 1e9;
  if (a < 1e-8) { if (c > 0) return Infinity; } else { const q = b * b - a * c; if (q < 0) return Infinity; const s = Math.sqrt(q); t0 = Math.max(0, (-b - s) / a); t1 = (-b + s) / a; }
  const dy = ray.direction.y; if (Math.abs(dy) > 1e-8) { const a0 = (y - ray.origin.y) / dy, a1 = (y + h - ray.origin.y) / dy; t0 = Math.max(t0, Math.min(a0, a1)); t1 = Math.min(t1, Math.max(a0, a1)); } else if (ray.origin.y < y || ray.origin.y > y + h) return Infinity;
  return t1 >= t0 && t1 > 0 ? t0 : Infinity;
}
function box(ray, x, y, z, yaw, hx, hy0, hy1, hz) {
  const c = Math.cos(yaw), s = Math.sin(yaw), ox = ray.origin.x - x, oz = ray.origin.z - z; _o.set(ox * c - oz * s, ray.origin.y - y, ox * s + oz * c); _d.set(ray.direction.x * c - ray.direction.z * s, ray.direction.y, ray.direction.x * s + ray.direction.z * c);
  _box.min.set(-hx, hy0, -hz); _box.max.set(hx, hy1, hz); _r.origin.copy(_o); _r.direction.copy(_d); return _r.intersectBox(_box, _h) ? _h.distanceTo(_o) : Infinity;
}
export function createPick(game, structures, crews) {
  return (rayOrCaster) => {
    const ray = rayOrCaster.ray || rayOrCaster; let best = null, bt = Infinity; const W = game.world, tr = (e, t) => { if (t < bt) { bt = t; best = e; } };
    for (const s of structures) if (s.alive) tr(s, cylinder(ray, s.position.x, s.position.y, s.position.z, s.type === 'spikes' ? 2 : s.radius, s.height || 2));
    for (const c of crews) for (const m of c.members || []) if (m.alive) tr(c, cylinder(ray, m.position.x, m.position.y, m.position.z, 0.9, 2.3));
    for (const w of W.walls) tr(w, box(ray, w.def.x, PLATEAU_Y, w.def.z, w.def.yaw, w.def.length / 2, 0, w.breached ? 2.2 : WALL.height + 1.8, w.breached ? 3.4 : WALL.thickness / 2 + 0.2));
    tr(W.gate, box(ray, GATE.x, PLATEAU_Y, GATE.z, 0, GATE.halfWidth + 0.2, 0, 11.5, 4.6)); tr(W.keep, box(ray, KEEP.x, PLATEAU_Y, KEEP.z, 0, KEEP.half + 0.6, 0, KEEP.height, KEEP.half + 0.6));
    if (best) { const g = W.raycastGround?.(ray, _g); if (g && best.kind !== 'keep') { const gp = g.point || g; if (gp.distanceTo && gp.distanceTo(ray.origin) < bt - 2.5) return null; } } return best;
  };
}
