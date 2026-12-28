// ============================================================================
// CLASSES, FORMATIONS, RANKS and GEAR of the garrison: every number of the army lives here.
//   rate  = seconds between two blows or shots        reach / range = metres (range only for bows and crossbows)
//   upkeep = gold per man and day                     cost = gold for a whole squad of n men
// stats(army, cls, level, out) folds in rank, gear and the modifiers of research, relics and events.
// ============================================================================
export const CLASSES = {
  sword: { id: 'sword', name: 'Swordsman', plural: 'Swordsmen', icon: 'aSword', n: 6, cost: 120, hp: 100, dmg: 11, rate: 1.25, reach: 1.95, speed: 3.3, run: 4.5, armor: 0.16, upkeep: 1, block: 0.2, clips: ['chop', 'slash', 'thrust'], dtype: 'slash', radius: 0.42, mass: 1.15, threat: 1, forms: ['line', 'shieldwall', 'circle'],
    note: 'Sword and shield. The backbone of any line, and the best shield wall.' },
  spear: { id: 'spear', name: 'Spearman', plural: 'Spearmen', icon: 'aSpear', n: 6, cost: 130, hp: 88, dmg: 12.5, rate: 1.45, reach: 3.15, speed: 3.2, run: 4.3, armor: 0.12, upkeep: 1, block: 0.14, clips: ['jab', 'over'], dtype: 'pierce', radius: 0.42, mass: 1.1, threat: 1, big: 1.45, forms: ['line', 'spearwall', 'shieldwall', 'circle'],
    note: 'Reaches over the first rank. Stops charges and hurts brutes, beasts and engines.' },
  archer: { id: 'archer', name: 'Archer', plural: 'Archers', icon: 'aBow', n: 6, cost: 140, hp: 62, dmg: 11, rate: 2.15, reach: 1.7, range: 33, speed: 3.5, run: 4.8, armor: 0.04, upkeep: 1, block: 0, clips: ['shoot'], dtype: 'pierce', shot: 46, spread: 1.15, radius: 0.4, mass: 0.95, threat: 0.75, ranged: true, forms: ['line', 'archerline', 'circle'],
    note: 'Longbow. Put them on walls and towers: height adds range and accuracy.' },
  crossbow: { id: 'crossbow', name: 'Crossbowman', plural: 'Crossbowmen', icon: 'aXbow', n: 4, cost: 150, hp: 82, dmg: 36, rate: 4.2, reach: 1.7, range: 31, speed: 3.1, run: 4.1, armor: 0.14, upkeep: 1.5, block: 0.12, clips: ['loose'], dtype: 'pierce', shot: 62, spread: 0.55, pen: 0.55, big: 1.4, radius: 0.42, mass: 1.1, threat: 0.8, ranged: true, forms: ['line', 'archerline', 'circle'],
    note: 'Slow to span, but the bolt goes through plate. Hunts captains, brutes and bosses.' },
  knight: { id: 'knight', name: 'Knight', plural: 'Knights', icon: 'aKnight', n: 3, cost: 270, hp: 210, dmg: 23, rate: 1.4, reach: 2.15, speed: 3.0, run: 4.1, armor: 0.36, upkeep: 4, block: 0.26, clips: ['chop', 'slash', 'thrust', 'bash'], dtype: 'slash', radius: 0.46, mass: 1.7, threat: 1.35, forms: ['line', 'shieldwall', 'charge', 'circle'], ride: { speed: 5.4, run: 7.6, charge: 9.6, hp: 1.15, radius: 0.82, mass: 3.4 },
    note: 'Full plate. Men near a knight take less harm. With destriers they ride and charge home.' },
  engineer: { id: 'engineer', name: 'Engineer', plural: 'Engineers', icon: 'aHammer', n: 3, cost: 110, hp: 70, dmg: 10, rate: 1.6, reach: 1.9, speed: 3.4, run: 4.6, armor: 0.05, upkeep: 1.5, block: 0, clips: ['smite'], dtype: 'blunt', repair: 9, radius: 0.42, mass: 1, threat: 0.6, forms: ['line', 'circle'],
    note: 'Repairs walls, gate and towers under fire, props up the gate and raises barricades.' },
};
// the dead who fight for us
export const ALLIES = {
  skeleton: { id: 'skeleton', ally: true, name: 'Bound skeleton', plural: 'Bound skeletons', icon: 'aSkull', n: 1, cost: 0, hp: 55, dmg: 9, rate: 1.15, reach: 1.95, speed: 3.6, run: 4.4, armor: 0.05, upkeep: 0, block: 0.08, clips: ['chop', 'slash', 'thrust'], dtype: 'slash', radius: 0.4, mass: 0.8, threat: 0.8, forms: ['line'], note: 'Raised by the grimoire. Fights until the spell runs out.' },
  spirit: { id: 'spirit', ally: true, name: 'Oath-bound spirit', plural: 'Oath-bound spirits', icon: 'aSpirit', n: 1, cost: 0, hp: 90, dmg: 14, rate: 1.2, reach: 2.0, speed: 3.8, run: 5, armor: 0, upkeep: 0, block: 0, clips: ['chop', 'slash', 'thrust'], dtype: 'slash', cls: 'holy', radius: 0.4, mass: 1, threat: 0.9, taken: 0.6, forms: ['line'], note: 'A knight who kept his oath. Steel finds little to bite, and his blade is holy.' },
};
export const DEF = { ...CLASSES, ...ALLIES };
export const ORDER = ['sword', 'spear', 'archer', 'crossbow', 'knight', 'engineer'];

// ---- formations: how a squad stands, and what that is worth ------------------------------------------------------------
//   leash = how far a man may leave his place to fight      speed = marching pace       front / shot / rear = damage taken from the front in melee, from missiles, from behind
export const FORMATIONS = {
  line: { id: 'line', name: 'Loose order', icon: 'aLine', leash: 9, speed: 1, front: 1.12, shot: 1, rear: 1.2, dealt: 1, rate: 1, gapX: 1.65, gapZ: 1.85, ranks: 2, note: 'Two open ranks. Every man picks his own fight.', num: 'Men leave their place up to 9 m. In place they take 12% more in melee, 20% more from behind.' },
  archerline: { id: 'archerline', name: 'Archer line', icon: 'aVolley', leash: 0.6, speed: 0.9, front: 1.15, shot: 1, rear: 1.2, dealt: 1, rate: 1.16, spread: 0.7, gapX: 1.3, gapZ: 1.5, ranks: 1, stagger: true, note: 'One long rank, everybody with a clear view.', num: 'Shoots 16% faster and 30% straighter. Takes 15% more in melee.' },
  shieldwall: { id: 'shieldwall', name: 'Shield wall', icon: 'aWall', leash: 1.1, speed: 0.6, front: 0.6, shot: 0.45, rear: 1.3, dealt: 0.92, rate: 1, gapX: 0.98, gapZ: 1.2, ranks: 2, wall: true, note: 'Shield to shield. Slow, but arrows and blades break on it.', num: 'From the front 40% less melee and 55% less missile damage. From behind 30% more. Marches at 60%.' },
  spearwall: { id: 'spearwall', name: 'Spear wall', icon: 'aSpears', leash: 0.8, speed: 0.6, front: 0.82, shot: 1.2, rear: 1.3, dealt: 1, rate: 1.05, gapX: 1.05, gapZ: 1.25, ranks: 2, brace: true, note: 'A hedge of points for brutes, riders and beasts to run into.', num: 'The first foe to run in is impaled for 180%. 60% more against big foes. Missiles hurt 20% more.' },
  circle: { id: 'circle', name: 'Defensive circle', icon: 'aCircle', leash: 0.9, speed: 0.5, front: 0.82, shot: 0.85, rear: 0.9, dealt: 0.95, rate: 1, wall: true, ring: true, note: 'No back to stab. Archers, engineers and the hero stand inside.', num: '18% less melee and 15% less missile damage from every side.' },
  charge: { id: 'charge', name: 'Charge', icon: 'aCharge', leash: 16, speed: 1.1, front: 1, shot: 1, rear: 1.2, dealt: 1, rate: 1, gapX: 1.5, gapZ: 1.7, wedge: true, note: 'A wedge that rides through whatever stands in the way.', num: 'Impact deals 260% (340% from the saddle) and throws men down. For 5 s afterwards the riders take 25% more.' },
};
export const FORM_ORDER = ['line', 'archerline', 'shieldwall', 'spearwall', 'circle', 'charge'];

// ---- ranks ---------------------------------------------------------------------------------------------------------------
export const RANKS = ['Recruits', 'Trained', 'Seasoned', 'Veterans', 'Champions'], XP = [0, 45, 130, 270, 480];
export const RANK = { hp: 0.08, dmg: 0.07, rate: 0.025, armor: 0.012 };
export const rankOf = (xp) => { let l = 1; while (l < XP.length && xp >= XP[l]) l++; return l; };

// ---- gear: two tracks per class, three steps each, for every squad of the class and all who join later -------------------
const step = (name, cost) => ({ name, cost });
export const GEAR = {
  sword: { arms: [step('Broad blades', 70), step('Oil-tempered swords', 130), step('Pattern-welded steel', 230)], guard: [step('Riveted mail', 70), step('Iron-rimmed shields', 130), step('Coat of plates', 230)] },
  spear: { arms: [step('Leaf blades', 70), step('Winged spears', 130), step('Boar spears', 230)], guard: [step('Padded jacks', 70), step('Tall oak shields', 130), step('Splinted mail', 230)] },
  archer: { arms: [step('Yew bows', 80), step('Bodkin points', 150), step('Hundred-pound bows', 250)], guard: [step('Leather jerkins', 60), step('Bracers and caps', 110), step('Mail shirts', 190)] },
  crossbow: { arms: [step('Steel prods', 90), step('Reinforced crossbows', 160), step('Windlass and quarrels', 270)], guard: [step('Brigandines', 70), step('Pavises', 130), step('Plate sleeves', 220)] },
  knight: { arms: [step('Bastard swords', 120), step('Ash lances', 220), step('Master-forged steel', 360)], guard: [step('Fitted plate', 120), step('Fluted plate', 220), step('Proof armour', 360)] },
  engineer: { arms: [step('Iron-shod mauls', 60), step('Block and tackle', 110), step('Master tools', 190)], guard: [step('Leather aprons', 50), step('Kettle hats', 90), step('Mail coats', 160)] },
};
const ARMS = { dmg: 0.13, repair: 0.22 }, GUARD = { hp: 0.08, armor: 0.045, block: 0.03 };
export const HORSES = { name: 'Destriers', cost: 260, note: 'War horses for every knight: twice the pace, lances and a charge that opens ranks.' };

export function stats(army, cls, level, out = {}, riding = false) {
  const d = DEF[cls], M = army.game.mods, g = army.gear[cls], a = g ? g.arms : 0, b = g ? g.guard : 0, r = level - 1, k = d.ally ? null : 'soldier.' + cls + '.', mul = (s) => (k ? M.mul('soldier.' + s) * M.mul(k + s) : M.mul('ally.' + s)), add = (s) => (k ? M.add('soldier.' + s) + M.add(k + s) : 0);
  out.maxHp = Math.round((d.hp * (1 + RANK.hp * r + GUARD.hp * b) * (riding ? d.ride.hp : 1) + add('hp')) * mul('hp')); out.dmg = (d.dmg * (1 + RANK.dmg * r + ARMS.dmg * a) + add('damage')) * mul('damage'); out.rate = d.rate / ((1 + RANK.rate * r) * mul('rate'));
  out.armor = Math.min(0.75, d.armor + RANK.armor * r + GUARD.armor * b + add('armor')); out.block = d.block ? Math.min(0.5, d.block + GUARD.block * b + 0.015 * r) : 0; out.speed = (riding ? d.ride.speed : d.speed) * mul('speed'); out.run = (riding ? d.ride.run : d.run) * mul('speed'); out.range = d.range ? d.range * mul('range') : 0; out.reach = d.reach + (riding ? 0.45 : 0);
  out.repair = d.repair ? d.repair * (1 + ARMS.repair * a + 0.08 * r) * M.mul('repair.speed') : 0; return out;
}
// how a man looks: 0 levy … 3 champion
export const lookTier = (army, cls, level) => { const g = army.gear[cls], t = (level - 1) * 0.6 + (g ? (g.arms + g.guard) * 0.32 : 0); return Math.min(3, Math.floor(t + 0.35)); };

export const NAMES = {
  sword: ['The Gatewardens', 'The Red Tabards', 'The Oakhearts', 'The Kings Own', 'The Stonehand Men', 'The Unbowed', 'The Lanternmen', 'The Last Bench'],
  spear: ['The Hedge', 'The Thornwall', 'The Ashwood Men', 'The Long Reach', 'The Boar Hunters', 'The Porcupines', 'The Millers Sons'],
  archer: ['The Grey Geese', 'The Yew Company', 'The Hawkeyes', 'The Fletchers', 'The Nightingales', 'The Hooded Men', 'The Swift Feathers'],
  crossbow: ['The Iron Quarrels', 'The Windlass Crew', 'The Patient Men', 'The Pavisiers', 'The Bolt and Nut'],
  knight: ['The Order of the Keep', 'The Gilded Spurs', 'The Oathsworn', 'The Lion Table', 'The Silver Vigil'],
  engineer: ['The Trowel Guild', 'The Plumb Line', 'The Timber Wrights', 'The Mortar Hands'], skeleton: ['The Bound'], spirit: ['The Oath-bound'],
};
