import { EV } from './events.js';
// ============================================================================
// MODIFIERS — the one place where research, relics, equipment, heroes, auras and events change game numbers.
// A source owns a bag of effects; setting it again replaces it, clearing it removes every trace.
//   mods.set('event:rain', { 'tower.accuracy': 0.8, 'fire.damage': { mul: 0.7 }, 'soldier.armor': { add: 0.05 }, 'army.nightRecruit': true });
//   mods.clear('event:rain');
//   mods.mul(key) product of multipliers (1 when none) · mods.add(key) sum (0) · mods.val(key, base) = (base + add) * mul · mods.flag(key)
// A bare number is a multiplier. Values are cached, so reading them every step is cheap. The key list lives in docs/expansion/CONTRACTS.md §3.
// Nothing here survives game.reset(): run-long sources are applied again on EV.RUN_START.
// ============================================================================
export class Mods {
  constructor(game) { this.game = game; this.src = new Map(); this.cache = new Map(); this.version = 0; this.dirty = false; }
  set(source, bag) { this.src.set(source, bag); this._touch(); return this; }
  // changes only when something really differs: safe to call every step (auras)
  put(source, bag) { const o = this.src.get(source); if (o) { let same = true; for (const k in bag) if (!eq(o[k], bag[k])) { same = false; break; } if (same) for (const k in o) if (!(k in bag)) { same = false; break; } if (same) return this; } return this.set(source, bag); }
  clear(source) { if (this.src.delete(source)) this._touch(); return this; }
  clearGroup(prefix) { let n = 0; for (const k of [...this.src.keys()]) if (k.startsWith(prefix)) { this.src.delete(k); n++; } if (n) this._touch(); return this; }
  has(source) { return this.src.has(source); }
  _touch() { this.version++; this.dirty = true; this.cache.clear(); }
  _get(key) {
    let c = this.cache.get(key); if (c) return c; c = { mul: 1, add: 0, flag: false };
    for (const bag of this.src.values()) { const v = bag[key]; if (v === undefined || v === null || v === false) continue; if (v === true) c.flag = true; else if (typeof v === 'number') c.mul *= v; else { if (v.mul !== undefined) c.mul *= v.mul; if (v.add !== undefined) c.add += v.add; if (v.flag) c.flag = true; } }
    this.cache.set(key, c); return c;
  }
  mul(key) { return this._get(key).mul; }
  add(key) { return this._get(key).add; }
  flag(key) { return this._get(key).flag; }
  val(key, base = 0) { const c = this._get(key); return (base + c.add) * c.mul; }
  // [{source, mul, add}] for tooltips and tests
  sources(key) { const out = []; for (const [source, bag] of this.src) { const v = bag[key]; if (v === undefined || v === null || v === false) continue; out.push(typeof v === 'object' ? { source, mul: v.mul ?? 1, add: v.add ?? 0 } : { source, mul: typeof v === 'number' ? v : 1, add: 0 }); } return out; }
  update() { if (this.dirty) { this.dirty = false; this.game.bus.emit(EV.MODS, {}); } }
  reset() { this.src.clear(); this._touch(); }
}
const eq = (a, b) => a === b || (a && b && typeof a === 'object' && typeof b === 'object' && a.mul === b.mul && a.add === b.add && a.flag === b.flag);
