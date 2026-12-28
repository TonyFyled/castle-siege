// ============================================================================
// DEEDS (once in a lifetime) and OATHS (three at a time, sworn again when kept). Both pay renown.
//   deed: { id, name, line, icon, pay, at(k) → [now, of] }        k = kingdom facts (kingdom.js)
//   oath: { id, name, line, pay, of, best? }                      counted by kingdom.js through tally(oathKey, n); best = highest value in one siege instead of a sum
// ============================================================================
const s = (key, n) => (k) => [k.stats[key] || 0, n], best = (n) => (k) => [k.best, n], fac = (f, key, n) => (k) => [(k.factions[f] && k.factions[f][key]) || 0, n];
export const DEEDS = [
  { id: 'dawn1', name: 'First Light', line: 'Survive a night.', icon: 'sun', pay: 15, at: best(1) },
  { id: 'dawn3', name: 'Three Dawns', line: 'Survive three nights in one siege.', icon: 'sun', pay: 20, at: best(3) },
  { id: 'dawn5', name: 'The Fifth Night', line: 'Survive five nights in one siege.', icon: 'moon', pay: 35, at: best(5) },
  { id: 'dawn10', name: 'Ten Candles', line: 'Survive ten nights in one siege.', icon: 'moon', pay: 80, at: best(10) },
  { id: 'dawn15', name: 'The Long Watch', line: 'Survive fifteen nights in one siege.', icon: 'moon', pay: 120, at: best(15) },
  { id: 'dawn20', name: 'Older than the Moon', line: 'Survive twenty nights in one siege.', icon: 'moon', pay: 200, at: best(20) },
  { id: 'iron', name: 'Bent Iron', line: 'Fell the Iron General.', icon: 'brute', pay: 40, at: fac('iron', 'bosses', 1) },
  { id: 'undead', name: 'Twice Dead', line: 'Fell the Lich King.', icon: 'skull', pay: 60, at: fac('undead', 'bosses', 1) },
  { id: 'orc', name: 'The Drums Stop', line: 'Fell the War Chief.', icon: 'ogre', pay: 80, at: fac('orc', 'bosses', 1) },
  { id: 'infernal', name: 'Cold Ashes', line: 'Fell the Infernal Overlord.', icon: 'meteor', pay: 120, at: fac('infernal', 'bosses', 1) },
  { id: 'kills100', name: 'Butcher’s Bill', line: 'Slay 100 foes.', icon: 'damage', pay: 15, at: s('kills', 100) },
  { id: 'kills1000', name: 'The Ditch is Full', line: 'Slay 1,000 foes.', icon: 'damage', pay: 60, at: s('kills', 1000) },
  { id: 'kills5000', name: 'A Bad Place to Die', line: 'Slay 5,000 foes.', icon: 'damage', pay: 150, at: s('kills', 5000) },
  { id: 'spotless', name: 'Not a Stone', line: 'Hold five nights in a row without a breach.', icon: 'wall', pay: 50, at: (k) => [k.streak, 5] },
  { id: 'builder', name: 'Master of Works', line: 'Raise 100 works.', icon: 'repair', pay: 40, at: s('built', 100) },
  { id: 'spells', name: 'Loud Libraries', line: 'See 300 spells cast from your towers.', icon: 'mage', pay: 40, at: s('spells', 300) },
  { id: 'purse', name: 'Fifty Thousand Reasons', line: 'Earn 50,000 gold.', icon: 'gold', pay: 60, at: s('gold', 50000) },
  { id: 'hero100', name: 'By Name', line: 'Your heroes slay 100 foes with their own hands.', icon: 'hWarlord', pay: 40, at: s('heroKills', 100) },
  { id: 'heroes4', name: 'The Full Table', line: 'Win all four heroes to your cause.', icon: 'castle', pay: 80, at: (k) => [1 + ['ranger', 'paladin', 'archmage'].filter((h) => k.unlocks['hero:' + h]).length, 4] },
  { id: 'army50', name: 'Good Bread', line: 'Recruit 50 soldiers.', icon: 'infantry', pay: 30, at: s('recruited', 50) },
  { id: 'storms', name: 'Whatever the Weather', line: 'Live through 10 hard events.', icon: 'lightning', pay: 50, at: s('events', 10) },
  { id: 'relics3', name: 'Things in Glass', line: 'Own three relics.', icon: 'rCrown', pay: 50, at: (k) => [k.relics, 3] },
  { id: 'relics7', name: 'The Reliquary', line: 'Own all seven relics.', icon: 'rBook', pay: 150, at: (k) => [k.relics, 7] },
  { id: 'legendary', name: 'It Has a Name', line: 'Find a legendary piece of equipment.', icon: 'iKingsword', pay: 60, at: (k) => [k.legendary, 1] },
  { id: 'reforge', name: 'Hammer and Patience', line: 'Reforge a piece as far as it will go.', icon: 'nHammer', pay: 30, at: (k) => [k.reforged3, 1] },
  { id: 'tree25', name: 'Green Wood', line: 'Learn 25 levels of technology.', icon: 'power', pay: 50, at: (k) => [k.levels, 25] },
  { id: 'king', name: 'A King’s Night', line: 'Survive five nights as King.', icon: 'dKing', pay: 80, at: (k) => [Math.max(k.bestOf.king || 0, k.bestOf.legend || 0), 5] },
  { id: 'legend', name: 'Nobody Believes It', line: 'Survive ten nights as Legend.', icon: 'dLegend', pay: 250, at: (k) => [k.bestOf.legend || 0, 10] },
];
export const OATHS = [
  { id: 'held3', name: 'No Way In', line: 'Hold {of} nights without a breach.', key: 'held', of: 3, pay: 20 },
  { id: 'kills120', name: 'Thin Them Out', line: 'Slay {of} foes.', key: 'kills', of: 120, pay: 15 },
  { id: 'spell40', name: 'By the Book', line: 'Fell {of} foes with spells.', key: 'spellKills', of: 40, pay: 20 },
  { id: 'boss1', name: 'Bring Me the Tall One', line: 'Fell a boss.', key: 'bosses', of: 1, pay: 25 },
  { id: 'nights6', name: 'Stay Awake', line: 'Survive {of} nights.', key: 'nights', of: 6, pay: 18 },
  { id: 'thrift', name: 'A Tight Fist', line: 'Win a night with at least {of} gold in the purse.', key: 'purse', of: 500, best: true, pay: 15 },
  { id: 'few', name: 'Fewer Stones', line: 'Survive night 3 or later with at most four towers.', key: 'few', of: 1, pay: 25 },
  { id: 'cannon30', name: 'The Bishop’s Bells', line: 'Fell {of} foes with cannon.', key: 'cannonKills', of: 30, pay: 15 },
  { id: 'hero25', name: 'Lead from the Front', line: 'The hero slays {of} foes.', key: 'heroKills', of: 25, pay: 20 },
  { id: 'notower', name: 'Everything Standing', line: 'Survive {of} nights without losing a tower.', key: 'whole', of: 4, pay: 18 },
  { id: 'weak60', name: 'Know Your Enemy', line: 'Strike {of} blows a foe is weak to.', key: 'weakHits', of: 60, pay: 18 },
  { id: 'army12', name: 'Call the Banners', line: 'Recruit {of} soldiers.', key: 'recruited', of: 12, pay: 15 },
  { id: 'event2', name: 'Bad Omens', line: 'Live through {of} hard events.', key: 'events', of: 2, pay: 25 },
];
