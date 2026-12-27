import * as THREE from 'three';
import { SpatialGrid } from './utils.js';
// ============================================================================
// DEFENDERS — every living thing on the player's side that walks: soldiers, the hero, allied undead, caravan guards.
// Owners add() an entity when it appears and remove() it when it is gone; enemies, area damage and hostile projectiles find it here.
// Entity (CONTRACTS §3) plus: velocity:Vector3, kind 'soldier'|'hero'|'ally'|'cargo', threat (how much enemies want it, 1 = a footman),
//   onStatus?(name:'frost'|'burn'|'stun'|'snag', opts), onPush?(dx, dz, force), untouchable? (true = nobody may target or hit it)
// ============================================================================
const _o = new THREE.Vector3();
export class Defenders {
  constructor(game) { this.game = game; this.list = []; this.grid = new SpatialGrid(420, 5); this.count = 0; }
  add(e) { if (!this.list.includes(e)) { e.mob = 0; this.list.push(e); this.grid.insert(e); } return e; }
  remove(e) { const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1); }
  fixedUpdate() { const L = this.list; this.grid.clear(); this.count = 0; for (let i = L.length - 1; i >= 0; i--) { const e = L[i]; if (!e.alive) continue; if (!e.untouchable) { this.grid.insert(e); this.count++; } } }
  // fills out with living, touchable defenders around (x,z); no allocation
  query(x, z, r, out) { out.length = 0; if (this.count || this.list.length) { _out = out; this.grid.query(x, z, r, collect); } return out; }
  nearest(x, z, r, f) { let b = null, bd = r * r; for (const e of this.list) { if (!e.alive || e.untouchable) continue; const d = (e.position.x - x) ** 2 + (e.position.z - z) ** 2; if (d < bd && (!f || f(e))) { bd = d; b = e; } } return b; }
  pick(ray) { let b = null, bt = 1e9; for (const e of this.list) { if (!e.alive) continue; const h = e.height || 2, r = Math.max((e.radius || 0.5) * 1.3, h * 0.3); for (const f of [0.28, 0.72]) { _o.set(e.position.x, e.position.y + h * f, e.position.z).sub(ray.origin); const t = _o.dot(ray.direction); if (t < 0) continue; if (_o.lengthSq() - t * t < r * r && t < bt) { bt = t; b = e; } } } return b; }
  applyStatus(e, name, o = {}) { if (e && e.alive && !e.untouchable && e.onStatus) e.onStatus(name, o); }
  push(e, dx, dz, f = 4) { if (e && e.alive && !e.untouchable && e.onPush) e.onPush(dx, dz, f); }
  reset() { this.list.length = 0; this.grid.clear(); this.count = 0; }
}
let _out = null; const collect = (e) => { if (e.alive && !e.untouchable) _out.push(e); };
