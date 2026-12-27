import { createState } from './state.js';
import { createLedger } from './economy.js';
import { createWaves } from '@factions/index.js';
import { createBuild } from './build.js';
import { createUI } from './ui.js';
export async function createEconomy(game) {
  const state = createState(game), economy = createLedger(game), waves = createWaves(game), build = createBuild(game), ui = createUI(game);
  return { state, economy, waves, build, ui };
}
