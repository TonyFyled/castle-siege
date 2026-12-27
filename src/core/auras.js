// ============================================================================
// AURAS — effects tied to a place or to somebody who walks: battle cries, holy ground, war drums, chilling fog.
//   const a = game.auras.add({ id:'cry', team:'defender', center: hero.position, radius: 18, duration: 12, group: 'morale', effects: { damage: 1.25, rate: 1.2, taken: 0.8, speed: 1.1 } });
//   a.stop();
// team  = who FEELS it: 'defender' (soldiers, hero, towers, walls…), 'attacker', or 'any'. center may be a live Vector3: it follows.
// group = auras of one group do not stack: the strongest one counts. Without a group every aura multiplies.
// kinds = optional list of entity kinds that feel it (['soldier','hero']); without it everybody of the team does.
// effects (multipliers): damage (dealt), taken, rate (attack speed), speed (movement); sums: heal (hp/s for soldiers, hero, allies), mend (hp/s for walls, gate, keep and towers), morale.
// Damage, enemies and towers read them already; soldiers and heroes call game.auras.on(entity, key).
// ============================================================================
export class Auras {
  constructor(game) { this.game = game; this.list = []; this.best = new Map(); this.tick = 0; }
  add(o) {
    if (o.id) this.stop(o.id); const a = { id: o.id || null, team: o.team || 'defender', center: o.center, radius: o.radius || 10, r2: 0, t: o.duration ?? Infinity, group: o.group || null, kinds: o.kinds || null, effects: o.effects || {}, onEnd: o.onEnd || null, live: true };
    a.r2 = a.radius * a.radius; a.stop = () => this._drop(a); this.list.push(a); return a;
  }
  has(id) { return this.list.some((a) => a.id === id); }
  stop(id) { for (const a of [...this.list]) if (a.id === id) this._drop(a); }
  _drop(a) { if (!a.live) return; a.live = false; const i = this.list.indexOf(a); if (i >= 0) this.list.splice(i, 1); a.onEnd?.(); }
  // product (or sum, for heal and morale) of everything the entity stands in
  on(e, key) {
    const L = this.list; if (!L.length || !e || !e.position) return SUM[key] ? 0 : 1; const sum = SUM[key]; let v = sum ? 0 : 1, groups = null;
    for (let i = 0; i < L.length; i++) {
      const a = L[i], f = a.effects[key]; if (f === undefined || (a.team !== 'any' && a.team !== e.team) || (a.kinds && !a.kinds.includes(e.kind))) continue; const dx = e.position.x - a.center.x, dz = e.position.z - a.center.z, R = a.radius + (e.radius || 0); if (dx * dx + dz * dz > R * R) continue;
      if (!a.group) { v = sum ? v + f : v * f; continue; }
      groups = this.best; if (!groups._on) { groups.clear(); groups._on = true; } const o = groups.get(a.group); if (o === undefined || (sum ? Math.abs(f) > Math.abs(o) : Math.abs(Math.log(f)) > Math.abs(Math.log(o)))) groups.set(a.group, f);
    }
    if (groups) { groups._on = false; for (const f of groups.values()) v = sum ? v + f : v * f; } return v;
  }
  fixedUpdate(h) {
    if (!this.list.length) return; for (let i = this.list.length - 1; i >= 0; i--) { const a = this.list[i]; if (a && (a.t -= h) <= 0) this._drop(a); }
    if ((this.tick -= h) > 0) return; this.tick = 0.25; const g = this.game; let heal = false, mend = false; for (const a of this.list) { if (a.effects.heal) heal = true; if (a.effects.mend) mend = true; }
    if (heal) for (const e of g.defenders.list) if (e.alive && e.hp < e.maxHp) { const v = this.on(e, 'heal'); if (v > 0) g.damage.heal(e, v * 0.25); }
    if (mend) { for (const w of g.world.walls) this._mend(w); this._mend(g.world.gate); this._mend(g.world.keep); for (const s of g.defense.structures) this._mend(s); }
  }
  _mend(t) { if (!t.alive || t.hp >= t.maxHp) return; const v = this.on(t, 'mend'); if (v > 0) this.game.damage.heal(t, v * 0.25); }
  reset() { this.list.length = 0; }
}
const SUM = { heal: true, mend: true, morale: true };
