// ============================================================================
// WORDS FOR NUMBERS — turns a bag of modifiers into lines a player can read: [{ key, label, value, good }]
// ============================================================================
const WHO = {
  soldier: 'Soldiers', 'soldier.sword': 'Swordsmen', 'soldier.spear': 'Spearmen', 'soldier.archer': 'Archers', 'soldier.crossbow': 'Crossbowmen', 'soldier.knight': 'Knights', 'soldier.engineer': 'Engineers',
  tower: 'Towers', 'tower.archer': 'Archer towers', 'tower.cannon': 'Cannon towers', 'tower.mage': 'Mage towers', 'tower.ballista': 'Ballistas', 'tower.beacon': 'Beacons', trap: 'Spikes', worker: 'Repair crews',
  spell: 'Spells', 'spell.lightning': 'Chain Lightning', 'spell.frost': 'Frost Nova', 'spell.meteor': 'Meteor Strike', wall: 'Walls', gate: 'Gate', keep: 'Keep', structure: 'Walls, gate, keep, towers',
  hero: 'Hero', 'hero.q': 'First gift (Q)', 'hero.e': 'Second gift (E)', 'hero.r': 'Third gift (R)', 'hero.f': 'Ultimate (F)', enemy: 'Enemies', 'enemy.iron': 'Iron Legion', 'enemy.undead': 'The Undead', 'enemy.orc': 'Orc Horde', 'enemy.infernal': 'Infernal Legion',
};
const WHAT = { damage: 'damage', hp: 'health', rate: 'speed of attack', range: 'reach', cost: 'price', radius: 'width', cooldown: 'waiting time', duration: 'duration', speed: 'pace', taken: 'damage taken', armor: 'armour', xp: 'experience', recovery: 'recovery time', ult: 'ultimate charge', morale: 'morale' };
const WHOLE = {
  'gold.gain': 'Gold from everything', 'gold.kill': 'Gold from foes', 'gold.wave': 'Gold for each night', 'gold.start': 'Gold on the first day', 'gold.interest': 'Interest each morning', 'gold.interestCap': 'Most interest in a day', 'renown.gain': 'Renown earned', 'army.capacity': 'Places in the army', 'army.muster': 'Recruiting time', 'army.upkeep': 'Upkeep of the army',
  'build.cost': 'Price of new works', 'upgrade.cost': 'Price of improvements', 'repair.speed': 'Speed of repairs', 'repair.cost': 'Price of repairs', 'caravan.gain': 'What caravans bring', 'barrier.strength': 'Strength of the barrier', 'damage.physical': 'Damage of steel', 'damage.fire': 'Fire damage', 'damage.frost': 'Frost damage', 'damage.lightning': 'Lightning damage', 'damage.holy': 'Holy damage', 'damage.arcane': 'Arcane damage',
  'wall.hp': 'Strength of the walls', 'gate.hp': 'Strength of the gate', 'keep.hp': 'Strength of the keep', 'structure.hp': 'Strength of all masonry', 'structure.taken': 'Damage to all masonry', 'tower.hp': 'Strength of towers', 'tower.range': 'Reach of all towers', 'soldier.hp': 'Soldiers’ health', 'soldier.armor': 'Soldiers’ armour', 'soldier.morale': 'Morale', 'enemy.hp': 'Enemy health', 'enemy.damage': 'Enemy damage', 'enemy.speed': 'Enemy pace',
  'hero.damage': 'Hero damage', 'hero.hp': 'Hero health', 'hero.speed': 'Hero pace', 'hero.cooldown': 'Hero waiting time', 'hero.taken': 'Damage the hero takes', 'hero.recovery': 'Time to recover', 'hero.ult': 'Ultimate charge', 'hero.xp': 'Hero experience', 'spell.damage': 'Spell damage', 'spell.cooldown': 'Time between spells',
  'realm.raise': 'Risings each night', 'realm.guard': 'Soldiers near the hero stand safer',
};
const FLAG = {
  'army.fireArrows': 'Archers may shoot fire arrows', 'army.nightRecruit': 'Soldiers can be recruited at night', 'castle.barrier': 'A magical barrier guards the keep', 'structure.ballista': 'New tower: Great Ballista (6)', 'structure.beacon': 'New tower: Beacon of Dawn (7)', 'hero.rebirth': 'Once a siege the fallen hero rises again',
  'unlock.crossbow': 'New soldiers: Crossbowmen', 'unlock.knight': 'New soldiers: Knights', 'unlock.engineer': 'New soldiers: Engineers',
};
const PERCENT_ADD = new Set(['soldier.armor', 'enemy.armor', 'gold.interest']);
// smaller is better for prices, waiting and wounds; what helps the enemy is bad for us
export function isGood(key, v) { const m = typeof v === 'number' ? v - 1 : v === true ? 1 : v.add; const foe = key.startsWith('enemy.'), low = /cost|cooldown|taken|muster|upkeep/.test(key) || key === 'hero.recovery'; return foe ? (/taken/.test(key) ? m > 0 : m < 0) : low ? m < 0 : m > 0; }
export function label(key) { if (WHOLE[key]) return WHOLE[key]; if (FLAG[key]) return FLAG[key]; const i = key.lastIndexOf('.'), who = WHO[key.slice(0, i)], what = WHAT[key.slice(i + 1)]; return who && what ? `${who}: ${what}` : key; }
const pct = (x) => `${x > 0 ? '+' : '−'}${+Math.abs(x * 100).toFixed(1)}%`;
export function amount(key, v) { if (v === true) return ''; if (typeof v === 'number') return pct(v - 1); const a = v.add; if (key === 'realm.guard') return a ? '−10% damage' : ''; return PERCENT_ADD.has(key) ? pct(a) : `${a > 0 ? '+' : '−'}${Math.abs(a)}`; }
export const describe = (bag) => Object.keys(bag).filter((k) => bag[k] !== undefined && bag[k] !== false && bag[k] !== 1).map((key) => ({ key, label: label(key), value: amount(key, bag[key]), flag: bag[key] === true, good: isGood(key, bag[key]) }));
// two bags side by side: what is now, what would be
export function compare(now, next) { const out = []; for (const key of new Set([...Object.keys(now), ...Object.keys(next)])) { const a = now[key], b = next[key]; out.push({ key, label: label(key), a: a === undefined ? '' : amount(key, a), b: b === undefined ? '' : amount(key, b), flag: a === true || b === true, had: a === true, has: b === true, same: JSON.stringify(a) === JSON.stringify(b), better: better(key, a, b) }); } return out; }
const size = (v) => (v === undefined ? 0 : v === true ? 1 : typeof v === 'number' ? v - 1 : v.add);
export function better(key, a, b) { const d = size(b) - size(a); if (Math.abs(d) < 1e-6) return 0; const g = isGood(key, { add: d }); return g ? 1 : -1; }
export const num = (n) => Math.round(n).toLocaleString('en-US'), plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
export const when = (t) => (t > 1 ? new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : 'long ago');
export const span = (s) => (s < 3600 ? plural(Math.floor(s / 60), 'minute') : `${plural(Math.floor(s / 3600), 'hour')} ${Math.floor((s % 3600) / 60)} min`);
