import { EV } from '@core/events.js';
import { GEAR, HORSES, ORDER, RANKS } from './classes.js';
// ============================================================================
// GROWTH — experience, ranks, bought gear and destriers. All of it lasts for the run.
// Experience: half of a kill goes to the man, the rest to his squad; a survived night and a fallen captain teach everybody who stood it.
// ============================================================================
export class Growth {
  constructor(army) { this.army = army; this.game = army.game; }
  listen() {
    const b = this.game.bus, A = this.army; b.on(EV.ENEMY_KILLED, ({ enemy, source }) => { if (enemy.markT > 0) A.setMorale(0.1); const s = source && source.squad; if (!s) return; const worth = 5 + Math.min(70, (enemy.maxHp || 60) / 22) + (enemy.boss ? 80 : 0); source.kills++; s.kills++; source.gain(worth * 0.5); for (const u of s.units) u.gain((worth * 0.5) / s.units.length); s.mood = Math.min(100, s.mood + (enemy.big ? 9 : 2.5)); A.kills++; });
    const boss = () => { for (const u of A.units) if (u.kind === 'soldier') u.gain(40); A.setMorale(12, 'Their captain has fallen'); }; b.on(EV.BOSS_DEAD, boss);
    b.on(EV.WAVE_DONE, ({ wave }) => { for (const s of A.squads) { if (s.def.ally) continue; s.nights++; const fought = this.game.time - s.sawFoe < 150; for (const u of s.units) u.gain(fought ? 20 + Math.min(20, wave * 2) : 9); } A.setMorale(6, 'The night is won'); });
  }
  levelled(u) { const A = this.army; this.game.bus.emit(EV.UNIT_LEVEL, { unit: u, level: u.level }); this.game.ui?.word?.({ x: u.position.x, y: u.position.y + 2.6, z: u.position.z }, `${RANKS[u.level - 1].replace(/s$/, '')}`, 'gold', 1.6); A.puff('armyLevel', u.position, 1); const now = this.game.time; if (now - (this.rang || -9) > 1.2) { this.rang = now; A.sound('upgrade', u.position, 0.35, 1.2); } }
  // ---- gear ----
  next(cls, track) { const n = this.army.gear[cls][track]; return n < 3 ? GEAR[cls][track][n] : null; }
  price(cls, track) { const s = this.next(cls, track); return s ? Math.round((s.cost * this.game.mods.mul('soldier.cost')) / 5) * 5 : 0; }
  buy(cls, track) {
    const s = this.next(cls, track), e = this.game.economy, c = this.price(cls, track); if (!s) return false; if (!e.canAfford(c)) return e.refuse(`${s.name} cost ${c} gold. You are ${e.lacking(c)} short.`); e.spend(c, 'army'); this.raise(cls, track); return true;
  }
  raise(cls, track) { const A = this.army; A.gear[cls][track]++; for (const u of A.units) if (u.type === cls) { u.refresh(); u.dress(); A.puff('repairDust', { x: u.position.x, y: u.position.y + 1.2, z: u.position.z }, 0.4); } A.sound('upgrade', null, 0.5); A.changed(); }
  horses() { const e = this.game.economy, c = this.horsePrice(); if (this.army.horses) return false; if (!e.canAfford(c)) return e.refuse(`${HORSES.name} cost ${c} gold. You are ${e.lacking(c)} short.`); e.spend(c, 'army'); this.army.horses = true; this.army.sound('horse', null, 0.6); this.army.changed(); return true; }
  horsePrice() { return Math.round((HORSES.cost * this.game.mods.mul('soldier.cost')) / 5) * 5; }
  // gear that came with a caravan: n steps, first where most men benefit
  gift(n) { const A = this.army, out = []; for (let i = 0; i < n; i++) { let best = null, bs = -1; for (const cls of ORDER) for (const track of ['arms', 'guard']) { if (A.gear[cls][track] >= 3) continue; const v = A.units.filter((u) => u.type === cls).length * 2 - A.gear[cls][track] * 3 + (track === 'arms' ? 0.5 : 0); if (v > bs) { bs = v; best = [cls, track]; } } if (!best) break; out.push(this.next(...best).name); this.raise(...best); } return out; }
}
