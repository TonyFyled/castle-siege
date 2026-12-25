import { START_GOLD, CASTLE_UPGRADES, REPAIR_COST_PER_HP } from '@core/config.js';
import { EV } from '@core/events.js';
// ============================================================================
// ECONOMY — the only place that touches gold. Other systems do the physical work.
// ============================================================================
export const SELL_RATE = 0.6;
export const killReward = (gold, wave) => Math.max(1, Math.round(gold * (1 + 0.01 * Math.max(0, wave - 1))));
export const waveBonus = (wave) => 120 + 20 * wave;
export const bossBonus = (wave) => 120 + 12 * wave;
export const heldBonus = (wave) => 30 + 6 * wave;            // no breach, keep untouched

export function createLedger(game) {
  const { bus } = game;
  const stats = { kills: 0, goldEarned: 0, bosses: 0, built: 0, nights: 0 };
  const refuse = (text, tone = 'warn') => { bus.emit(EV.TOAST, { text, tone }); if (game.audio) game.audio.play('uiDeny', null, { volume: 0.5 }); return false; };
  const eco = {
    gold: START_GOLD, stats, refuse,
    canAfford: (n) => eco.gold >= n,
    addGold(n, reason = '') { n = Math.round(n); if (n <= 0) return; eco.gold += n; if (reason !== 'sell') stats.goldEarned += n; bus.emit(EV.GOLD, { gold: eco.gold, delta: n, reason }); },
    spend(n, reason = '') { n = Math.round(n); if (eco.gold < n) return false; eco.gold -= n; bus.emit(EV.GOLD, { gold: eco.gold, delta: -n, reason }); return true; },
    lacking: (n) => Math.max(0, Math.ceil(n - eco.gold)),
    // ---- structures
    invested(s) { let v = s.def.cost; const T = s.def.tracks; if (T) for (const k in T) for (let i = 0; i < (s.levels?.[k] || 0); i++) v += T[k].cost[i]; return v; },
    sellValue(s) { const f = s.maxHp ? Math.max(0, s.hp / s.maxHp) : 1; return Math.round(eco.invested(s) * SELL_RATE * f); },
    upgradeCost(s, track) { const T = s.def.tracks?.[track]; if (!T) return null; const l = s.levels[track]; return l >= T.cost.length ? null : T.cost[l]; },
    upgrade(s, track) {
      const c = eco.upgradeCost(s, track); if (c == null || !s.alive) return false;
      if (!eco.canAfford(c)) return refuse(`${s.def.tracks[track].label} costs ${c} gold. You are ${eco.lacking(c)} short.`);
      eco.spend(c, 'upgrade'); game.defense.upgrade(s, track); if (game.audio) game.audio.play('upgrade', s.position); return true;
    },
    sell(s) {
      if (!s.alive) return false; const v = eco.sellValue(s); game.defense.remove(s); bus.emit(EV.STRUCT_SOLD, { structure: s }); bus.emit(EV.NAV_DIRTY, {});
      eco.addGold(v, 'sell'); if (game.audio) game.audio.play('sell', s.position); return v;
    },
    // ---- castle
    castleCost(key) { const U = CASTLE_UPGRADES[key], l = game.defense.upgrades[key] || 0; return l >= U.cost.length ? null : U.cost[l]; },
    buyCastle(key) {
      const c = eco.castleCost(key); if (c == null) return false;
      if (!eco.canAfford(c)) return refuse(`${CASTLE_UPGRADES[key].name} costs ${c} gold. You are ${eco.lacking(c)} short.`);
      eco.spend(c, key); const l = (game.defense.upgrades[key] || 0) + 1; game.defense.setCastleUpgrade(key, l); if (game.defense.upgrades[key] !== l) game.defense.upgrades[key] = l;
      if (game.audio) game.audio.play('upgrade', null); return true;
    },
    repairCost(t) { const miss = t.maxHp - t.hp; return miss < 1 ? 0 : Math.max(1, Math.ceil(miss * REPAIR_COST_PER_HP)); },
    repair(t) {
      const c = eco.repairCost(t); if (!c) return false;
      if (!game.state.building) return refuse('Masons cannot be bought by the hour at night. Send a repair crew.');
      if (!eco.canAfford(c)) return refuse(`This repair costs ${c} gold. You are ${eco.lacking(c)} short.`);
      eco.spend(c, 'repair'); game.damage.heal(t, t.maxHp - t.hp + 1);
      if (game.audio) game.audio.play('hammer', t.position); if (game.fx) game.fx.spawn('repairDust', t.position, { scale: 1.4 }); return true;
    },
    // walls, gate and keep, then every hurt tower and trap
    damaged() { const w = game.world, out = []; for (const t of w.walls) if (t.maxHp - t.hp >= 1) out.push(t); if (w.gate.maxHp - w.gate.hp >= 1) out.push(w.gate); if (w.keep.maxHp - w.keep.hp >= 1) out.push(w.keep); for (const t of game.defense.structures) if (t.alive && t.maxHp - t.hp >= 1) out.push(t); return out; },
    repairAllCost() { let c = 0; for (const t of eco.damaged()) c += eco.repairCost(t); return c; },
    // breaches first, the rest worst first, for as long as the gold lasts
    repairAll() {
      if (!game.state.building) return refuse('Masons cannot be bought by the hour at night. Send a repair crew.');
      const list = eco.damaged().sort((a, b) => (b.breached ? 1 : 0) - (a.breached ? 1 : 0) || a.hp / a.maxHp - b.hp / b.maxHp); let n = 0;
      for (const t of list) { const c = eco.repairCost(t); if (!eco.canAfford(c)) continue; eco.spend(c, 'repair'); game.damage.heal(t, t.maxHp - t.hp + 1); if (game.fx) game.fx.spawn('repairDust', t.position, { scale: 1.2 }); n++; }
      if (!n) return refuse('Not enough gold for even one repair.'); if (game.audio) game.audio.play('hammer', null); return n;
    },
    postInit() {
      bus.on(EV.ENEMY_KILLED, ({ enemy }) => {
        if (!game.state.playing || game.waves.isPurged(enemy)) return; stats.kills++; if (enemy.boss) stats.bosses++;
        eco.addGold(killReward(enemy.def.gold, game.waves.wave) + (enemy.boss ? bossBonus(game.waves.wave) : 0), enemy.boss ? 'boss' : 'kill');
      });
      bus.on(EV.STRUCT_PLACED, () => { if (game.state.playing) stats.built++; });
    },
    reset() { eco.gold = START_GOLD; for (const k in stats) stats[k] = 0; bus.emit(EV.GOLD, { gold: eco.gold, delta: 0, reason: 'reset' }); },
  };
  return eco;
}
