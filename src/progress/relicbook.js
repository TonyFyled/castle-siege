// ============================================================================
// RELICS — seven things that should not exist. One of each. A relic works from an altar of the keep, or on the belt of a hero (then its `bearer` gift is added).
//   fx = what it gives, price = what it takes, bearer = only when a hero carries it, foe = the relic it will not share a roof with
//   from = how it is won; `boss` / `event` name the first victory that always yields it
// ============================================================================
export const RELICS = [
  { id: 'kingsCrown', name: 'King’s Crown', icon: 'rCrown', look: { shape: 'crown', color: 0xd9a63a, glow: 0xffd27a }, boss: 'iron', foe: null,
    lore: 'It was found on a pike, still polished. The men who wear one never sleep well.', from: 'Fell the Iron General.', short: 'More gold from everything.',
    fx: { 'gold.gain': 1.12, 'gold.start': { add: 60 } }, price: { 'enemy.damage': 1.05 }, bearer: { 'hero.xp': 1.2 } },
  { id: 'grimoire', name: 'Necromancer’s Grimoire', icon: 'rBook', look: { shape: 'book', color: 0x39513f, glow: 0x7dffb0 }, boss: 'undead', foe: 'guardiansSigil', power: 'raise',
    lore: 'The binding is warm. The last page has your name on it, in your own hand.', from: 'Fell the Lich King.', short: 'Raise the fallen to fight for you.',
    fx: { 'realm.raise': { add: 1 } }, price: { 'soldier.morale': { add: -10 }, 'damage.holy': 0.8 }, bearer: { 'realm.raise': { add: 1 } } },
  { id: 'titansHammer', name: 'Titan’s Hammer', icon: 'rHammer', look: { shape: 'hammer', color: 0x7d8893, glow: 0xffb15a }, boss: 'orc', foe: null,
    lore: 'Too heavy to swing. Set it down on a foundation stone and the wall stands straighter.', from: 'Fell the War Chief.', short: 'Walls, gate, keep and towers endure more.',
    fx: { 'structure.hp': 1.12, 'repair.speed': 1.2 }, price: { 'tower.rate': 0.95 }, bearer: { 'hero.e.radius': 1.15, 'hero.speed': 0.96 } },
  { id: 'dragonHeart', name: 'Dragon Heart', icon: 'rHeart', look: { shape: 'heart', color: 0x8e1f14, glow: 0xff6a2a }, boss: 'infernal', foe: 'frozenSoul',
    lore: 'It beats once an hour. Everyone in the keep has learned to wait for it.', from: 'Fell the Infernal Overlord.', short: 'Every fire you light burns hotter.',
    fx: { 'damage.fire': 1.25 }, price: { 'damage.frost': 0.85 }, bearer: { 'hero.damage': 1.06 } },
  { id: 'frozenSoul', name: 'Frozen Soul', icon: 'rSoul', look: { shape: 'crystal', color: 0x9fd8f2, glow: 0x9fe6ff }, event: 'blizzard', foe: 'dragonHeart',
    lore: 'Somebody is inside the ice, and is not unhappy there.', from: 'Live through a blizzard.', short: 'Frost bites deeper; the enemy walks slower.',
    fx: { 'damage.frost': 1.3, 'spell.frost.radius': 1.12, 'enemy.speed': 0.97 }, price: { 'damage.fire': 0.85 }, bearer: { 'hero.taken': 0.95 } },
  { id: 'guardiansSigil', name: 'Guardian’s Sigil', icon: 'rSigil', look: { shape: 'sigil', color: 0xc9b382, glow: 0xffe39a }, held: 5, foe: 'grimoire', power: 'guard',
    lore: 'A plain bronze disc, worn smooth by thumbs. Every thumb belonged to somebody who stayed.', from: 'Hold five nights of one siege without a breach.', short: 'Your soldiers stand firmer.',
    fx: { 'soldier.hp': 1.12, 'soldier.armor': { add: 0.03 }, 'soldier.morale': { add: 10 } }, price: { 'soldier.cost': 1.1 }, bearer: { 'realm.guard': { add: 1 } } },
  { id: 'phoenixFeather', name: 'Phoenix Feather', icon: 'rFeather', look: { shape: 'feather', color: 0xd8652a, glow: 0xffc26a }, event: 'eclipse', night: 12, foe: null, power: 'rebirth',
    lore: 'It weighs nothing. Held over a dying fire, it leans toward it.', from: 'Live through an eclipse, or survive twelve nights.', short: 'Once a siege, the fallen hero rises again.',
    fx: { 'hero.rebirth': true }, price: { 'hero.hp': 0.94 }, bearer: { 'hero.recovery': 0.8 } },
];
const byId = new Map(RELICS.map((r) => [r.id, r])); export const relicById = (id) => byId.get(id) || null;
export const relicBag = (r, borne) => { const o = {}; for (const b of [r.fx, r.price, borne ? r.bearer : null]) for (const k in b || {}) { const v = b[k], q = o[k]; o[k] = q === undefined ? v : typeof v === 'number' ? q * v : v === true ? true : { add: (q.add || 0) + v.add }; } return o; };
