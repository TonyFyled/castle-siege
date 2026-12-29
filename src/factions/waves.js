import { ENEMIES, LIMITS, waveBonus, heldBonus } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp } from '@core/utils.js';
import { composeWave, digestWave, vigour, LANE_IDS } from './wavebook.js';
// ============================================================================
// WAVE MANAGER — schedules the groups of the current night, tracks the living, ends the night exactly once.
// ============================================================================
const CHUNK = 14, SUMMON_RESERVE = 12, IDLE_LIMIT = 60, STALEMATE_LIMIT = 90;

export function createWaves(game) {
  const { bus } = game; let zeal = vigour(1); const cache = new Map(), roads = new Map(), queue = [], members = new Set(), purged = new WeakSet();
  let seed = 1, cur = null, t = 0, endT = 0, idleT = 0, stallT = 0, pollT = 0, musicT = 0, warned = false, breached = false, lastSent = -1, combat = false;
  const book = (n) => { let w = cache.get(n); if (!w) { const T = game.factions && game.factions.tactics; cache.set(n, (w = composeWave(n, seed, T ? (f, rng) => chosen(n, T.lanes(f, rng)) : null))); } return w; };
  // the roads the scouts saw stay the same when a siege is continued, whatever was built since
  function chosen(n, L) { const a = roads.get(n) || L.all; roads.set(n, a); return { main: a[0], side: a[1], far: a[2], wide: a[3], all: a.slice() }; }

  const waves = {
    wave: 0, active: false, total: 0, spawned: 0, killed: 0, alive: 0, held: true,
    preview: (n = waves.wave + 1) => digestWave(book(n)),
    composition: (n) => book(n),
    isPurged: (e) => purged.has(e) || !!e.unpaid,     // nobody pays twice for the same bones
    // called by the war-horn button: dusk falls, the wave begins with the night
    startNextWave() {
      const s = game.state; if (waves.active || s.phase === 'dusk' || s.phase === 'night' || s.phase === 'gameover') return false;
      game.progress?.siege?.write(); waves.wave++; s.set('dusk'); game.audio?.play('bell', null, { volume: 0.8 }); return true;
    },
    begin() {
      if (waves.active) return; if (waves.wave < 1) waves.wave = 1;
      cur = book(waves.wave); zeal = vigour(waves.wave); game.mods.set('night', { 'enemy.hp': zeal.hp, 'enemy.damage': zeal.damage }); if (game.factions) game.factions.march(cur); queue.length = 0; members.clear(); for (const g of cur.groups) queue.push({ ...g, left: g.count, next: g.t });
      t = -1.2; endT = idleT = stallT = pollT = 0; warned = false; breached = false; lastSent = -1; waves.active = true; waves.total = cur.total; waves.spawned = waves.killed = waves.alive = 0;
      game.audio?.play('warHorn', null, { volume: 1 }); bus.emit(EV.WAVE_START, { wave: waves.wave, lanes: cur.lanes.slice(), boss: cur.boss }); progress();
    },
    halt() { waves.active = false; queue.length = 0; },
    // the garrison sallies out: used when a few raiders hide where nothing can reach them
    purgeStragglers() { const L = game.enemies.getActiveEnemies().slice(); for (const e of L) if (e.alive) { purged.add(e); game.damage.applyDamage(e, e.hp * 20 + 1e5, null, { type: 'magic' }); } },
    fixedUpdate(h) {
      if (!waves.active) return; t += h;
      const L = game.enemies.getActiveEnemies(); let room = LIMITS.enemies - SUMMON_RESERVE - L.length;
      for (let i = 0; i < queue.length; i++) {
        const g = queue[i], lead = ENEMIES[g.type].kind === 'boss'; if (g.next > t || (room <= 0 && !lead)) continue;
        const n = lead ? 1 : Math.min(g.left, CHUNK, room); if (n < Math.min(4, g.left)) continue;      // wait until a real squad fits; a commander never waits
        const lane = game.factions ? game.factions.tactics.redirect(g, cur.faction) : g.lane, made = game.enemies.spawnGroup(g.type, n, lane, { level: cur.level, squad: g.squad, ...(g.opts || {}), ...(lead ? { hp: ((g.opts && g.opts.hp) || 1) * zeal.lead } : null) }) || [];
        for (const e of made) if (e) members.add(e); const k = Math.max(1, made.length); g.left -= k; room -= k; waves.spawned += k; g.next = t + 3.2;
        if (g.left <= 0) queue.splice(i--, 1);
      }
      if ((pollT -= h) <= 0) { pollT = 0.25; poll(L); }
      const done = !queue.length && waves.alive === 0 && t > 1 && !(game.factions && game.factions.field.pending());
      if (done) { endT += h; if (endT > 1.6) finish(); } else { endT = 0; watchdog(h); }
    },
    update(_, realDt) {
      if ((musicT -= realDt) > 0) return; musicT = 0.5; const A = game.audio; if (!A || !A.setMusicIntensity) return;
      const p = game.state.phase; let v = 0; if (p === 'dusk') v = 0.28; else if (p === 'dawn') v = 0.06;
      else if (p === 'night') { v = 0.38 + 0.37 * clamp(waves.alive / 45) + (waves.bossAlive ? 0.25 : 0); if (!waves.alive && !queue.length) v = 0.2; }
      A.setMusicIntensity(clamp(v));
    },
    bossAlive: false,
    // ---- a siege that is closed and continued
    keep: () => ({ wave: waves.wave, held: waves.held, seed, roads: [...roads].filter(([n]) => n > waves.wave) }),
    restore(o) { cache.clear(); roads.clear(); seed = o.seed > 0 ? Math.floor(o.seed) : 1; waves.wave = Math.max(0, Math.floor(o.wave) || 0); waves.held = o.held !== false; for (const [n, a] of o.roads || []) if (Array.isArray(a) && a.length === LANE_IDS.length && LANE_IDS.every((l) => a.includes(l))) roads.set(n, a); if (waves.wave > 0) { zeal = vigour(waves.wave); game.mods.set('night', { 'enemy.hp': zeal.hp, 'enemy.damage': zeal.damage }); } },
    postInit() {
      bus.on(EV.WALL_BREACH, () => { breached = true; }); bus.on(EV.GATE_BREACH, () => { breached = true; }); bus.on(EV.KEEP_DAMAGED, () => { breached = true; });
      bus.on(EV.DAMAGE, () => { combat = true; }); bus.on(EV.ENEMY_KILLED, () => { stallT = 0; pollT = 0; });
    },
    reset() { game.mods.clear('night'); zeal = vigour(1); waves.wave = 0; waves.active = false; waves.total = waves.spawned = waves.killed = waves.alive = 0; waves.bossAlive = false; queue.length = 0; members.clear(); cache.clear(); roads.clear(); cur = null; seed = game.manual ? 1 : 1 + Math.floor(Math.random() * 1e6); },
  };
  waves.reset();
  function poll(L) {
    let alive = 0, own = 0, boss = false; for (let i = 0; i < L.length; i++) { const e = L[i]; if (!e.alive) continue; alive++; if (e.boss) boss = true; if (members.has(e)) own++; }
    waves.alive = alive; waves.bossAlive = boss; waves.killed = Math.max(0, waves.spawned - own); progress();
  }
  function progress() { const sig = waves.killed * 4096 + waves.alive; if (sig === lastSent) return; lastSent = sig; bus.emit(EV.WAVE_PROGRESS, { wave: waves.wave, total: waves.total, killed: waves.killed, alive: waves.alive }); }
  function watchdog(h) {
    if (queue.length) { idleT = stallT = 0; combat = false; return; }
    idleT = combat ? 0 : idleT + h; combat = false; stallT = waves.alive <= 6 && !waves.bossAlive ? stallT + h : 0;
    if (!warned && (idleT > IDLE_LIMIT - 12 || stallT > STALEMATE_LIMIT - 12)) { warned = true; bus.emit(EV.TOAST, { text: 'The last raiders lose heart. A sally party rides out.', tone: 'info' }); }
    if (idleT > IDLE_LIMIT || stallT > STALEMATE_LIMIT) { idleT = stallT = 0; waves.purgeStragglers(); }
  }
  function finish() {
    waves.active = false; waves.killed = waves.total; waves.held = !breached; const S = game.economy; S.stats.nights = waves.wave;
    const bonus = waveBonus(waves.wave), held = waves.held ? heldBonus(waves.wave) : 0;
    const paid = S.addGold(bonus + held, 'wave'); bus.emit(EV.WAVE_END, { wave: waves.wave, bonus: paid, held }); bus.emit(EV.WAVE_DONE, { wave: waves.wave, bonus: paid, held: waves.held, boss: !!(cur && cur.boss), faction: (cur && cur.faction) || null, ally: (cur && cur.ally) || null }); game.audio?.play('victory', null, { volume: 0.7 }); game.state.set('dawn');
  }
  return waves;
}
