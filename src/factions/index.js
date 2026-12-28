import * as THREE from 'three';
import { ENEMIES } from '@core/config.js';
import { EV } from '@core/events.js';
import { UNITS, FACTIONS } from './data.js';
import { LOOK_BOOK, lookNames } from './looks.js';
import { defineEffects, defineSounds } from './fx.js';
import { createField } from './field.js';
import { createRoles } from './roles.js';
import { createBosses } from './bosses.js';
import { createTactics } from './tactics.js';
import { defineShots } from './shots.js';
import { createCodex } from './codex.js';
import { leadOf } from './wavebook.js';
// ============================================================================
// FACTIONS — the four armies and their commanders. Units join ENEMIES at import, their bodies are built by background jobs before the army marches (`load`).
// `game.factions`: list, byId, forWave(n), active, load(id), field (burning ground, charges, warnings), tactics, codex.
// ============================================================================
Object.assign(ENEMIES, UNITS);
// how the picture changes while a commander stands on the field
const MOOD = { iron: { sat: 0.86, contrast: 1.06, vignette: 1.2 }, undead: { tint: [0.9, 1.06, 1.0], sat: 0.88, vignette: 1.3 }, orc: { tint: [1.06, 1.0, 0.9], contrast: 1.05, vignette: 1.15 }, infernal: { tint: [1.1, 0.96, 0.86], contrast: 1.05, vignette: 1.25, shimmer: 0.5 } };
export { createWaves } from './waves.js';
export async function createFactions(game) {
  const E = game.enemies, B = E.brains, { bus } = game; E.defineLooks(LOOK_BOOK); defineEffects(game); defineSounds(game); defineShots(game);
  const field = createField(game), kit = createRoles(game, field), bosses = createBosses(game, field, kit), tactics = createTactics(game), _p = new THREE.Vector3(); let motes = 0;
  Object.assign(ENEMIES, UNITS);   // the commanders bring a few things of their own: a standard, shards
  B.strategist = (sq, side) => tactics.target(sq, side);
  const factions = {
    list: FACTIONS, active: null, field, kit, bosses, tactics, byId: (id) => FACTIONS.find((f) => f.id === id) || null, forWave: (n) => factions.byId(leadOf(n)),
    load(id, front) { return game.jobs.add('faction:' + id, function* () { for (const k of lookNames(id)) { yield* E.lookSteps(k); yield; } }, { front }); },
    // called by the wave manager when a night begins
    march(w) { colours = w.faction; tactics.reset(); factions.active = factions.byId(w.faction); factions.load(w.faction, true); if (w.ally) factions.load(w.ally, true); bus.emit(EV.INVASION, { faction: w.faction, wave: w.wave, boss: w.boss, ally: w.ally, pact: w.pact }); },
    postInit() {
      codex.postInit(); factions.load('iron'); const ahead = () => { const n = game.waves.wave; for (const k of [n + 1, n + 2]) { const w = game.waves.composition(k); factions.load(w.faction); if (w.ally) factions.load(w.ally); } }; bus.on(EV.WAVE_DONE, ahead); bus.on(EV.WAVE_START, ahead);
      bus.on(EV.BOSS_SPAWN, ({ enemy }) => { if (!enemy.faction) return; game.post?.mood?.('foe:' + enemy.faction, MOOD[enemy.faction], 5); bus.emit(EV.FBOSS_SPAWN, { enemy, faction: enemy.faction }); });
      bus.on(EV.BOSS_DEAD, ({ enemy, source }) => { if (!enemy.faction) return; game.post?.mood?.('foe:' + enemy.faction, null, 7); bus.emit(EV.FBOSS_DEAD, { enemy, faction: enemy.faction, source: source || null }); });
      // whoever comes in number carries colours
      bus.on(EV.ENEMY_SPAWN, ({ enemy }) => { if (enemy.faction && !enemy.big) flags = 0.4; });
    },
    fixedUpdate(h) { field.tick(h); if ((campT -= h) < 0) { campT = 1.3; encamp(); } if (flags > 0 && (flags -= h) <= 0) for (const q of B.squads) if (!q.flag && !q.flagged && q.faction && q.members.length >= 6) { q.flagged = true; const k = 'bn_' + q.faction; if (LOOK_BOOK[k]) field.carry(q, k); } },
    update(dt, realDt = dt) { field.draw(dt); codex.update(dt, realDt); if ((motes -= dt) < 0) { motes = 0.12; const L = E.list; for (let i = 0; i < 2 && L.length; i++) { const u = L[Math.floor(Math.random() * L.length)]; const n = AIR[u.faction]; if (!n || !u.actor || u.actor.fade < 0.5) continue; _p.set(u.position.x, u.position.y + u.height * 0.55, u.position.z); game.fx.spawn(n, _p, {}); } } },
    reset() { field.reset(); tactics.reset(); factions.active = null; motes = 0; flags = 0; colours = null; flown = null; poles.length = 0; codex.reset(); },
  };
  // the army on the road plants its colours in front of the camp; by day those of the next one stand there
  const POLES = [[-7.5, 176, 3.3], [13, 176.5, 3.3], [-10.5, 163, 2.7], [15.5, 162, 2.7]], poles = []; let colours = null, flown = null, campT = 1;
  function encamp() {
    const id = game.waves.active ? colours : game.waves.composition(game.waves.wave + 1).faction, k = 'bn_' + id; if (id === flown || !E.stage.roster[k]) return; for (const A of poles) E.stage.drop(A); poles.length = 0; flown = id;
    for (const [x, z, s] of POLES) { const A = E.stage.spawn(k); if (!A) break; A.x = x; A.z = z; A.y = game.world.heightAt(x, z) - 0.1; A.yaw = Math.PI + (x > 0 ? 0.16 : -0.16); A.scale = s; A.fade = 0; poles.push(A); }
  }
  const codex = (factions.codex = createCodex(game, factions)); let flags = 0; const AIR = { undead: 'foeGrave', infernal: 'foeEmber' }; return factions;
}
