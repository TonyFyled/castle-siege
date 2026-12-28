import { ENEMIES } from '@core/config.js';
import { UNITS, FACTIONS } from './data.js';
import { LOOK_BOOK, lookNames } from './looks.js';
Object.assign(ENEMIES, UNITS);
export { createWaves } from './waves.js';
export async function createFactions(game) {
  const E = game.enemies; E.defineLooks(LOOK_BOOK);
  const factions = { list: FACTIONS, active: null, byId: (id) => FACTIONS.find((f) => f.id === id) || null, forWave: () => FACTIONS[0],
    load(id, front) { return game.jobs.add('faction:' + id, function* () { for (const k of lookNames(id)) { yield* E.lookSteps(k); yield; } }, { front }); } };
  return factions;
}
