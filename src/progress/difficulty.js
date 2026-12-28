// ============================================================================
// DIFFICULTIES — Knight is the game as it was balanced; the others bend it through the shared modifiers.
// enemyHp / enemyDamage / gold are applied as mods, events is read by the battlefield events, renown multiplies what a siege earns.
// ============================================================================
export const DIFFICULTIES = [
  { id: 'squire', name: 'Squire', icon: 'dSquire', line: 'For learning the walls.', enemyHp: 0.85, enemyDamage: 0.75, events: 0.7, renown: 0.7, gold: 1.1, allowCombos: false, need: null },
  { id: 'knight', name: 'Knight', icon: 'dKnight', line: 'The siege as it was meant.', enemyHp: 1, enemyDamage: 1, events: 1, renown: 1, gold: 1, allowCombos: false, need: null },
  { id: 'king', name: 'King', icon: 'dKing', line: 'Harder men, darker skies.', enemyHp: 1.2, enemyDamage: 1.2, events: 1.3, renown: 1.4, gold: 1, allowCombos: true, need: { on: 'knight', night: 8 } },
  { id: 'legend', name: 'Legend', icon: 'dLegend', line: 'Nobody will believe it.', enemyHp: 1.45, enemyDamage: 1.4, events: 1.6, renown: 1.9, gold: 0.95, allowCombos: true, need: { on: 'king', night: 10 } },
];
export const difficultyById = (id) => DIFFICULTIES.find((d) => d.id === id) || DIFFICULTIES[1];
// a night survived on a harder setting counts for every easier one
export const bestOn = (best, id) => { let n = 0; for (let i = DIFFICULTIES.findIndex((d) => d.id === id); i < DIFFICULTIES.length; i++) n = Math.max(n, best[DIFFICULTIES[i].id] || 0); return n; };
export const difficultyOpen = (best, d) => !d.need || bestOn(best, d.need.on) >= d.need.night;
export const difficultyMods = (d) => { const o = {}; if (d.enemyHp !== 1) o['enemy.hp'] = d.enemyHp; if (d.enemyDamage !== 1) o['enemy.damage'] = d.enemyDamage; if (d.gold !== 1) o['gold.gain'] = d.gold; return o; };
