// ============================================================================
// CHARTERS — what has to be earned: heroes, soldiers, works, formations, a gift for the first day, and the colours on the walls.
//   need(k) → { ok, now, of, text }   the deed that opens the charter (k = kingdom facts, see kingdom.js)
//   cost = renown to seal it once the deed is done; without a cost it opens by itself
//   by   = [research id, level]: opened by the technology tree instead
// ============================================================================
const night = (n) => (k) => ({ ok: k.best >= n, now: k.best, of: n, text: `Survive ${n} nights in one siege` });
const stat = (key, n, words) => (k) => ({ ok: (k.stats[key] || 0) >= n, now: k.stats[key] || 0, of: n, text: words });
const deed = (id, words) => (k) => ({ ok: !!k.deeds[id], now: k.deeds[id] ? 1 : 0, of: 1, text: words });
export const HEROES_BOOK = [
  { id: 'warlord', name: 'The Warlord', icon: 'hWarlord', line: 'Heavy plate, two hands of steel. He has been here since the first stone.', cost: 0, need: null },
  { id: 'ranger', name: 'The Ranger', icon: 'hRanger', line: 'Knows every path to the castle, and who else is walking it.', cost: 60, need: night(3) },
  { id: 'paladin', name: 'The Paladin', icon: 'hPaladin', line: 'Mends men, shields stone, and does not raise a voice.', cost: 120, need: night(5) },
  { id: 'archmage', name: 'The Archmage', icon: 'hArchmage', line: 'Will answer a letter only when it is worth the ink.', cost: 180, need: night(7) },
];
export const CLASSES = [
  { id: 'sword', name: 'Swordsmen', icon: 'infantry', line: 'Shields to the front, and nobody past them.' }, { id: 'spear', name: 'Spearmen', icon: 'nSpear', line: 'Long points for large problems.' }, { id: 'archer', name: 'Archers', icon: 'nBow', line: 'Happiest on a wall.' },
  { id: 'crossbow', name: 'Crossbowmen', icon: 'nCrossbow', line: 'Slow to load, hard to argue with.', by: ['mil_crossbow', 1] }, { id: 'knight', name: 'Knights', icon: 'nKnight', line: 'Few, dear, and worth it.', by: ['mil_knights', 1] }, { id: 'engineer', name: 'Engineers', icon: 'nTrowel', line: 'Mend walls while other people are breaking them.', by: ['eng_repair', 1] },
];
export const STRUCTS = [
  { id: 'ballista', name: 'Great Ballista', icon: 'nBallista', line: 'One bolt, one giant.', by: ['eng_ballista', 1] }, { id: 'beacon', name: 'Beacon of Dawn', icon: 'nBeacon', line: 'Mends the living, burns the rest.', by: ['arc_beacon', 1] },
];
export const FORMATIONS = [
  { id: 'line', name: 'Loose order', icon: 'fLine', line: 'Every man finds his own fight.' }, { id: 'shieldwall', name: 'Shield wall', icon: 'fWall', line: 'Slow, and very hard to move.' },
  { id: 'archerline', name: 'Archer line', icon: 'fArchers', line: 'Two ranks, one voice.', need: night(2) }, { id: 'spearwall', name: 'Spear wall', icon: 'fSpears', line: 'For ogres, beasts and riders.', need: night(3) },
  { id: 'circle', name: 'Defensive circle', icon: 'fCircle', line: 'Somebody in the middle must live.', need: night(4) }, { id: 'charge', name: 'Charge', icon: 'fCharge', line: 'Knights only. Once is usually enough.', by: ['mil_knights', 1] },
];
// one gift may be chosen for each siege
export const BOONS = [
  { id: 'chest', name: 'War Chest', icon: 'nPurse', line: 'You begin with 100 gold more.', cost: 40, need: night(2) },
  { id: 'watch', name: 'Standing Watchtower', icon: 'archer', line: 'An archer tower already guards the gate.', cost: 60, need: stat('built', 12, 'Raise 12 works') },
  { id: 'guard', name: 'The Old Guard', icon: 'infantry', line: 'Four swordsmen are waiting in the yard.', cost: 70, need: stat('kills', 150, 'Slay 150 foes') },
  { id: 'masons', name: 'Masons at Hand', icon: 'repair', line: 'A repair crew is in your pay from the first day.', cost: 60, need: stat('breaches', 3, 'See three walls or gates broken') },
  { id: 'oil', name: 'Warm Cauldrons', icon: 'oil', line: 'Boiling oil hangs above the gate from the first night.', cost: 90, need: stat('held', 6, 'Hold 6 nights without a breach') },
];
// the colours of the realm: cloth on the walls and towers, surcoats of the soldiers. Never the black and red of the Legion
export const BANNERS = [
  { id: 'crimson', name: 'Crimson and gold', cloth: 0xa32018, trim: 0xd9a441, line: 'The colours of the first stone.' },
  { id: 'azure', name: 'Azure and gold', cloth: 0x1f3f82, trim: 0xd9a441, line: 'For the river that never was crossed.', cost: 30, need: night(4) },
  { id: 'forest', name: 'Forest and silver', cloth: 0x23512c, trim: 0xb9bfc4, line: 'The Ranger’s people wear nothing else.', cost: 40, need: (k) => ({ ok: !!k.unlocks['hero:ranger'], now: k.unlocks['hero:ranger'] ? 1 : 0, of: 1, text: 'Win the Ranger to your cause' }) },
  { id: 'saffron', name: 'Saffron and black', cloth: 0xb87a14, trim: 0x2a221a, line: 'Seen from very far away, which is the point.', cost: 50, need: stat('gold', 20000, 'Earn 20,000 gold') },
  { id: 'ivory', name: 'Ivory and gold', cloth: 0xb9ad92, trim: 0xd9a441, line: 'Washed after every night. That is a statement.', cost: 70, need: deed('spotless', 'Earn the deed Not a Stone') },
  { id: 'imperial', name: 'Imperial purple', cloth: 0x4c1f63, trim: 0xe0b45a, line: 'Reserved for those who have answered a king.', cost: 120, need: (k) => ({ ok: (k.bestOf.king || 0) >= 5 || (k.bestOf.legend || 0) >= 5, now: Math.max(k.bestOf.king || 0, k.bestOf.legend || 0), of: 5, text: 'Survive 5 nights as King' }) },
];
// the second altar of the reliquary
export const ALTAR2 = { cost: 150, need: night(10) };
export const CHARTERS = { hero: HEROES_BOOK, class: CLASSES, structure: STRUCTS, formation: FORMATIONS, start: BOONS, banner: BANNERS };
