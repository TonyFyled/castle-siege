import { START_GOLD, CASTLE_UPGRADES, REPAIR_COST_PER_HP, STRUCTURES, killReward, bossBonus } from '@core/config.js';
import { EV } from '@core/events.js';
// ============================================================================
// ECONOMY — the only place that touches gold. Other systems do the physical work.
// ============================================================================
export const SELL_RATE = 0.6;
// income the realm's modifiers apply to; everything else (sales, refunds, caravans, tests) is paid as is
const GAIN = { kill: 'gold.kill', boss: 'gold.kill', wave: 'gold.wave' }, COST = { spikes: ['trap.cost'], repair: ['worker.cost'], ...Object.fromEntries(['archer', 'cannon', 'mage', 'ballista', 'beacon'].map((t) => [t, ['tower.cost', `tower.${t}.cost`]])) };

export function createLedger(game) {
  const { bus, mods } = game, price = (c, k) => Math.max(1, Math.round(c * mods.mul(k)));
  const stats = { kills: 0, goldEarned: 0, bosses: 0, built: 0, nights: 0 };
  const refuse = (text, tone = 'warn') => { bus.emit(EV.TOAST, { text, tone }); if (game.audio) game.audio.play('uiDeny', null, { volume: 0.5 }); return false; };
  const eco = {
    gold: START_GOLD, stats, refuse,
    canAfford: (n) => eco.gold >= n,
    addGold(n, reason = '') { if (GAIN[reason]) n *= mods.mul(GAIN[reason]) * mods.mul('gold.gain'); n = Math.round(n); if (n <= 0) return 0; eco.gold += n; if (reason !== 'sell') stats.goldEarned += n; bus.emit(EV.GOLD, { gold: eco.gold, delta: n, reason }); return n; },
    spend(n, reason = '') { n = Math.round(n); if (eco.gold < n) return false; eco.gold -= n; bus.emit(EV.GOLD, { gold: eco.gold, delta: -n, reason }); return true; },
    lacking: (n) => Math.max(0, Math.ceil(n - eco.gold)),
    // ---- structures
    // what a new structure costs today
    structCost(type) { let c = STRUCTURES[type].cost * mods.mul('build.cost'); for (const k of COST[type]) c *= mods.mul(k); return Math.max(1, Math.round(c)); },
    invested(s) { let v = s.def.cost; const T = s.def.tracks; if (T) for (const k in T) for (let i = 0; i < (s.levels?.[k] || 0); i++) v += T[k].cost[i]; return v; },
    sellValue(s) { const f = s.maxHp ? Math.max(0, s.hp / s.maxHp) : 1; return Math.round(eco.invested(s) * SELL_RATE * f * Math.min(1, mods.mul('build.cost'), mods.mul('upgrade.cost'))); },
    upgradeCost(s, track) { const T = s.def.tracks?.[track]; if (!T) return null; const l = s.levels[track]; return l >= T.cost.length ? null : price(T.cost[l], 'upgrade.cost'); },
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
    castleCost(key) { const U = CASTLE_UPGRADES[key], l = game.defense.upgrades[key] || 0; return l >= U.cost.length ? null : price(U.cost[l], 'upgrade.cost'); },
    buyCastle(key) {
      const c = eco.castleCost(key); if (c == null) return false;
      if (!eco.canAfford(c)) return refuse(`${CASTLE_UPGRADES[key].name} costs ${c} gold. You are ${eco.lacking(c)} short.`);
      eco.spend(c, key); const l = (game.defense.upgrades[key] || 0) + 1; game.defense.setCastleUpgrade(key, l); if (game.defense.upgrades[key] !== l) game.defense.upgrades[key] = l;
      if (game.audio) game.audio.play('upgrade', null); return true;
    },
    repairCost(t) { const miss = t.maxHp - t.hp; return miss < 1 ? 0 : Math.max(1, Math.ceil(miss * REPAIR_COST_PER_HP * mods.mul('repair.cost'))); },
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
      // a well-kept treasury earns interest every morning, up to a limit the storehouses set
      bus.on(EV.DAY, ({ resumed }) => { const r = mods.add('gold.interest'); if (!resumed && r > 0 && game.state.playing && game.waves.wave > 0) { const n = Math.min(eco.gold * r, 40 + mods.add('gold.interestCap')); if (n >= 1) { const g = eco.addGold(n, 'interest'); if (g) game.ui?.toast?.(`The treasury earned ${g} gold in interest`, 'good'); } } });
      bus.on(EV.STRUCT_PLACED, () => { if (game.state.playing) stats.built++; });
    },
    // a new siege: the purse, plus whatever the realm has saved up
    begin() { const x = Math.round(mods.add('gold.start')); if (x > 0) { eco.gold += x; bus.emit(EV.GOLD, { gold: eco.gold, delta: x, reason: 'start' }); } },
    restore(s) { eco.gold = Math.max(0, Math.round(s.gold) || 0); for (const k in stats) stats[k] = Math.max(0, s.stats?.[k] || 0); bus.emit(EV.GOLD, { gold: eco.gold, delta: 0, reason: 'reset' }); },
    reset() { eco.gold = START_GOLD; for (const k in stats) stats[k] = 0; bus.emit(EV.GOLD, { gold: eco.gold, delta: 0, reason: 'reset' }); },
  };
  return eco;
}
