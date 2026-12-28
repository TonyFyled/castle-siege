// ============================================================================
// THE TECHNOLOGY TREE — pure data. One oak, four boughs: Military, Engineering, Arcane, Economy.
//   { id, bough, name, icon, x, y (page units, 1600×960), cost [per level], req [[id, level]…], text, fx(level) → modifier bag }
//   next: true = the gain is counted when a siege begins, so a level bought during one waits for the next
// Every gain goes through game.mods with the keys of docs/expansion/CONTRACTS.md §3. All of them together stay below +60 %.
// ============================================================================
const up = (k, step) => (l) => ({ [k]: 1 + step * l }), more = (k, step) => (l) => ({ [k]: { add: +(step * l).toFixed(4) } });
const all = (...f) => (l) => Object.assign({}, ...f.map((g) => g(l))), from = (n, bag) => (l) => (l >= n ? bag : {});
const after = (n, f) => (l) => (l > n ? f(l - n) : {});                  // the first n levels do something else

export const BOUGHS = [
  { id: 'mil', name: 'Military', icon: 'bMil', color: '#c4493b', x: 205 },
  { id: 'eng', name: 'Engineering', icon: 'bEng', color: '#b98d4e', x: 602 },
  { id: 'arc', name: 'Arcane', icon: 'bArc', color: '#9a7fd0', x: 1000 },
  { id: 'eco', name: 'Economy', icon: 'bEco', color: '#8fae5b', x: 1398 },
];
export const NODES = [
  // ---- Military
  { id: 'mil_swords', bough: 'mil', name: 'Better Steel', icon: 'nSword', x: 95, y: 742, cost: [30, 45, 90, 135], req: [], text: 'The smiths fold the blades twice, and the spearheads once more for luck.', fx: all(up('soldier.sword.damage', 0.05), up('soldier.spear.damage', 0.05), up('soldier.knight.damage', 0.05)) },
  { id: 'mil_archery', bough: 'mil', name: 'Master Fletchers', icon: 'nBow', x: 315, y: 742, cost: [35, 60, 145], req: [], text: 'Straighter shafts, heavier strings. In the end, pitch and flame.', fx: all(up('soldier.archer.damage', 0.06), up('soldier.archer.range', 0.04), from(3, { 'army.fireArrows': true })) },
  { id: 'mil_muster', bough: 'mil', name: 'Swift Muster', icon: 'nHorn', x: 205, y: 640, cost: [40, 80, 170], req: [['mil_swords', 1]], text: 'Recruiting sergeants ride out before breakfast. Later, even by torchlight.', fx: all(up('soldier.cost', -0.05), up('army.muster', -0.12), from(2, { 'army.nightRecruit': true })) },
  { id: 'mil_armor', bough: 'mil', name: 'Forged Mail', icon: 'nMail', x: 70, y: 540, cost: [40, 60, 115, 170], req: [['mil_swords', 1]], text: 'Rings riveted, not butted. A good coat outlives three owners.', fx: up('soldier.hp', 0.05) },
  { id: 'mil_crossbow', bough: 'mil', name: 'Crossbow Drill', icon: 'nCrossbow', x: 340, y: 540, cost: [70, 80, 155], req: [['mil_archery', 1]], text: 'Opens the ranks to crossbowmen, whose bolts do not ask about armour.', fx: all(() => ({ 'unlock.crossbow': true }), after(1, all(up('soldier.crossbow.damage', 0.08), up('soldier.crossbow.rate', 0.05)))) },
  { id: 'mil_capacity', bough: 'mil', name: 'Longer Tables', icon: 'nTents', x: 205, y: 438, cost: [50, 80, 155, 220], req: [['mil_muster', 1]], text: 'More beds in the barracks, more bowls in the hall, more men on the wall.', fx: more('army.capacity', 2) },
  { id: 'mil_shields', bough: 'mil', name: 'Limewood Shields', icon: 'nShield', x: 70, y: 340, cost: [60, 90, 180], req: [['mil_armor', 1]], text: 'Layered wood, rimmed with iron. They splinter instead of the man.', fx: more('soldier.armor', 0.03) },
  { id: 'mil_morale', bough: 'mil', name: 'Songs of the Siege', icon: 'nLute', x: 340, y: 340, cost: [55, 85, 160], req: [['mil_capacity', 1]], text: 'Forty verses about men who did not run. Most of them are true.', fx: more('soldier.morale', 5) },
  { id: 'mil_knights', bough: 'mil', name: 'Order of the Keep', icon: 'nKnight', x: 205, y: 236, cost: [140, 130, 245], req: [['mil_shields', 1], ['mil_capacity', 1]], text: 'Opens the ranks to knights, and gives them something to swear by.', fx: all(() => ({ 'unlock.knight': true }), after(1, all(up('soldier.knight.hp', 0.07), up('soldier.knight.rate', 0.05)))) },
  // ---- Engineering
  { id: 'eng_walls', bough: 'eng', name: 'Reinforced Walls', icon: 'nWall', x: 492, y: 742, cost: [30, 45, 90, 135], req: [], text: 'Rubble core, dressed face, and lime that has slept two winters in the pit.', fx: up('wall.hp', 0.05) },
  { id: 'eng_repair', bough: 'eng', name: 'Masons’ Guild', icon: 'nTrowel', x: 712, y: 742, cost: [35, 60, 130], req: [], text: 'Repairs go faster and cost less. The guild also sends engineers to the army.', fx: all(() => ({ 'unlock.engineer': true }), up('repair.speed', 0.1), up('repair.cost', -0.06)) },
  { id: 'eng_gates', bough: 'eng', name: 'Stronger Gates', icon: 'nGate', x: 467, y: 600, cost: [40, 65, 130], req: [['eng_walls', 1]], text: 'A second skin of oak across the grain, and hinges a horse could not lift.', fx: up('gate.hp', 0.08) },
  { id: 'eng_cannons', bough: 'eng', name: 'Bronze Founders', icon: 'nCannon', x: 737, y: 600, cost: [50, 75, 145, 210], req: [['eng_repair', 1]], text: 'Bells melted down for barrels. The bishop has been told it is a loan.', fx: all(up('tower.cannon.damage', 0.05), up('tower.cannon.rate', 0.03)) },
  { id: 'eng_battlements', bough: 'eng', name: 'Battlements', icon: 'nMerlon', x: 602, y: 540, cost: [50, 75, 150], req: [['eng_walls', 2]], text: 'Higher merlons, narrower slits. Towers stand longer and feel less.', fx: all(up('tower.hp', 0.06), up('tower.taken', -0.04)) },
  { id: 'eng_siege', bough: 'eng', name: 'Siege Defences', icon: 'nSpikes', x: 480, y: 420, cost: [55, 85, 160], req: [['eng_gates', 1]], text: 'Fire-hardened stakes, and hoardings that drink the shock of a stone.', fx: all(up('trap.damage', 0.15), up('trap.hp', 0.15), up('trap.cost', -0.08), up('structure.taken', -0.03)) },
  { id: 'eng_range', bough: 'eng', name: 'Sighting Rods', icon: 'nCompass', x: 724, y: 420, cost: [70, 110, 210], req: [['eng_cannons', 1], ['eng_battlements', 1]], text: 'Distances paced out by day and painted on the parapet. Every tower sees farther.', fx: up('tower.range', 0.03) },
  { id: 'eng_ballista', bough: 'eng', name: 'Great Ballista', icon: 'nBallista', x: 602, y: 270, cost: [160, 120, 220], req: [['eng_siege', 1], ['eng_range', 1]], text: 'Plans for a new tower: a bolt as long as a man, for whatever is larger than one.', fx: all(() => ({ 'structure.ballista': true }), after(1, all(up('tower.ballista.damage', 0.08), up('tower.ballista.rate', 0.05)))) },
  // ---- Arcane
  { id: 'arc_power', bough: 'arc', name: 'Deeper Wells', icon: 'nWell', x: 890, y: 742, cost: [35, 55, 110, 160], req: [], text: 'The mages dig where the ground hums. Every spell strikes harder.', fx: up('spell.damage', 0.05) },
  { id: 'arc_resist', bough: 'arc', name: 'Warded Cloaks', icon: 'nWard', x: 1110, y: 742, cost: [40, 60, 115], req: [], text: 'Salt, ash and a word on every hem. Hellfire and grave-cold bite less.', fx: all(up('enemy.infernal.damage', -0.05), up('enemy.undead.damage', -0.05)) },
  { id: 'arc_frost', bough: 'arc', name: 'Winter’s Name', icon: 'nFrost', x: 865, y: 600, cost: [40, 65, 130], req: [['arc_power', 1]], text: 'Call the cold by its name and it comes wider, and bites deeper.', fx: all(up('spell.frost.radius', 0.06), up('spell.frost.damage', 0.12), up('damage.frost', 0.04)) },
  { id: 'arc_haste', bough: 'arc', name: 'Shorter Prayers', icon: 'nGlass', x: 1000, y: 640, cost: [60, 95, 190], req: [['arc_power', 2]], text: 'Half of every incantation is politeness. The mages have stopped being polite.', fx: up('spell.cooldown', -0.04) },
  { id: 'arc_hero', bough: 'arc', name: 'Hero’s Rite', icon: 'nCrown', x: 1135, y: 600, cost: [60, 95, 180], req: [['arc_resist', 1]], text: 'A vigil, an oath, a cup that must be emptied. The hero’s gifts answer sooner.', fx: all(up('hero.cooldown', -0.04), up('hero.damage', 0.03), up('hero.ult', 0.05)) },
  { id: 'arc_lightning', bough: 'arc', name: 'Storm Rods', icon: 'nBolt', x: 877, y: 440, cost: [45, 70, 145], req: [['arc_frost', 1]], text: 'Copper on every spire. Chain lightning lands with more to say.', fx: up('spell.lightning.damage', 0.08) },
  { id: 'arc_meteor', bough: 'arc', name: 'Star Charts', icon: 'nStar', x: 1000, y: 478, cost: [60, 95, 190], req: [['arc_haste', 1]], text: 'Knowing which star is loose is most of the art.', fx: all(up('spell.meteor.damage', 0.07), up('spell.meteor.radius', 0.04)) },
  { id: 'arc_barrier', bough: 'arc', name: 'The Pale Barrier', icon: 'nBarrier', x: 1123, y: 430, cost: [150, 110, 210], req: [['arc_hero', 1], ['arc_haste', 1]], text: 'A wall of light stands between the keep and its worst hour.', fx: all(() => ({ 'castle.barrier': true }), after(1, up('barrier.strength', 0.25))) },
  { id: 'arc_beacon', bough: 'arc', name: 'Beacon of Dawn', icon: 'nBeacon', x: 1000, y: 284, cost: [170, 120, 220], req: [['arc_meteor', 1], ['arc_barrier', 1]], text: 'Plans for a chapel tower whose light mends the living and burns the unholy.', fx: all(() => ({ 'structure.beacon': true }), after(1, all(up('tower.beacon.damage', 0.08), up('tower.beacon.range', 0.05)))) },
  // ---- Economy
  { id: 'eco_purse', bough: 'eco', name: 'Fuller Purse', icon: 'nPurse', x: 1288, y: 742, cost: [30, 45, 85, 125, 175], req: [], next: true, text: 'The realm sends what it can spare before the first horn sounds.', fx: more('gold.start', 40) },
  { id: 'eco_builder', bough: 'eco', name: 'Guild Prices', icon: 'nHammer', x: 1508, y: 742, cost: [40, 60, 125, 180], req: [], text: 'Carpenters who are paid on time charge less. New works cost less gold.', fx: up('build.cost', -0.03) },
  { id: 'eco_spoils', bough: 'eco', name: 'Spoils of War', icon: 'nHelm', x: 1263, y: 600, cost: [45, 65, 130, 190], req: [['eco_purse', 1]], text: 'Nothing is left lying in the ditch. Foes and nights both pay better.', fx: all(up('gold.kill', 0.04), up('gold.wave', 0.04)) },
  { id: 'eco_merchant', bough: 'eco', name: 'Merchant Friends', icon: 'nScales', x: 1533, y: 600, cost: [45, 65, 130, 190], req: [['eco_builder', 1]], text: 'Old debts, called in politely. Every improvement costs less.', fx: up('upgrade.cost', -0.03) },
  { id: 'eco_storage', bough: 'eco', name: 'Deep Cellars', icon: 'nChest', x: 1398, y: 520, cost: [60, 95, 180], req: [['eco_spoils', 1]], text: 'Gold kept overnight earns gold. Bigger vaults raise the ceiling.', fx: all(more('gold.interest', 0.02), more('gold.interestCap', 25)) },
  { id: 'eco_caravan', bough: 'eco', name: 'King’s Road', icon: 'nCart', x: 1520, y: 430, cost: [50, 80, 155], req: [['eco_merchant', 1]], text: 'Patrols on the road, inns at every ford. Caravans come oftener, better laden.', fx: up('caravan.gain', 0.15) },
  { id: 'eco_renown', bough: 'eco', name: 'Heralds Abroad', icon: 'nTrumpet', x: 1398, y: 330, cost: [90, 140, 260], req: [['eco_storage', 1], ['eco_caravan', 1]], text: 'Every tavern in four kingdoms hears how the night went.', fx: up('renown.gain', 0.05) },
];
for (const n of NODES) n.max = n.cost.length;
const byId = new Map(NODES.map((n) => [n.id, n])); export const nodeById = (id) => byId.get(id) || null;
export const TREE_COST = NODES.reduce((a, n) => a + n.cost.reduce((b, c) => b + c, 0), 0);
