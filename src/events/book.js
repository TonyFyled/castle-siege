// ============================================================================
// THE BOOK OF EVENTS — what can happen, how often, when, and what it does to the numbers. No code that touches the game lives here.
//   group  'sky' (weather and the three rare nights), 'day' (people at the gate), 'earth' (the quake)
//   tier   1 mild, 2 hard, 3 grave          from  first night it may touch          gap  nights before it may come again
//   weight share among its group; fit = faster or slower with a faction in the field; needs = other conditions, see needs() in index.js
//   dur    seconds it lasts. Night events only count down while it is dusk or night, and all of them break at dawn
//   mods   multipliers at full strength on Knight difficulty; `power` stretches or softens them (Squire 0.7 … Legend 1.6)
//   look   the channels of world.env.weather
// ============================================================================
export const BOOK = {
  rain: { name: 'Rain', icon: 'evRain', group: 'sky', tier: 1, from: 2, gap: 1, weight: 10, dur: 110, fit: { iron: 1.3, infernal: 1.5 }, tone: 'var(--frost)',
    say: 'Low clouds roll in from the west. Powder grows damp, the field turns to mud.', omen: 'Swallows fly low: rain tonight.',
    mods: { 'damage.fire': 0.75, 'tower.range': 0.94, 'tower.cannon.rate': 0.9, 'enemy.speed': 0.92, 'soldier.speed': 0.95, 'damage.lightning': 1.15, 'enemy.infernal.damage': 0.88 }, look: { over: 0.9, gloom: 0.3, rain: 0.75, gust: 0.4 } },
  storm: { name: 'Thunderstorm', icon: 'evStorm', group: 'sky', tier: 2, from: 3, gap: 2, weight: 6.5, dur: 100, fit: { orc: 1.6, infernal: 1.2 }, tone: 'var(--lightning)',
    say: 'The sky splits. Lightning looks for whatever stands tallest: towers, trees, siege engines.', omen: 'The air tastes of iron: a storm tonight.',
    mods: { 'damage.fire': 0.65, 'tower.range': 0.9, 'enemy.speed': 0.9, 'soldier.speed': 0.93, 'damage.lightning': 1.35, 'spell.lightning.damage': 1.4, 'spell.lightning.cooldown': 0.6 }, look: { over: 1, gloom: 0.85, rain: 1, gust: 0.95, storm: 1 } },
  fog: { name: 'Fog', icon: 'evFog', group: 'sky', tier: 1, from: 2, gap: 2, weight: 7, dur: 95, fit: { undead: 1.8, iron: 0.8 }, tone: '#cfd6dc',
    say: 'Fog creeps up from the river. Nobody sees far, neither they nor we.', omen: 'Mist lies on the river: fog tonight.',
    mods: { 'tower.range': 0.78, 'soldier.range': 0.8, 'enemy.range': 0.7, 'soldier.damage': 1.15, 'enemy.speed': 0.95, 'tower.beacon.range': 1.2 }, look: { over: 0.55, gloom: 0.1, fog: 1 } },
  blizzard: { name: 'Blizzard', icon: 'evBlizzard', group: 'sky', tier: 2, from: 4, gap: 3, weight: 5, dur: 100, fit: { infernal: 0.4, undead: 1.3 }, tone: 'var(--frost)',
    say: 'A white wall comes down from the mountains. Everything slows, and frost bites twice as deep.', omen: 'The wells freeze over: a blizzard tonight.',
    mods: { 'enemy.speed': 0.8, 'enemy.rate': 0.92, 'soldier.speed': 0.85, 'tower.rate': 0.9, 'tower.range': 0.88, 'damage.frost': 1.35, 'spell.frost.radius': 1.3, 'spell.frost.cooldown': 0.7, 'repair.speed': 0.7 }, look: { over: 1, gloom: 0.55, snow: 1, gust: 1 } },
  quake: { name: 'Earthquake', icon: 'evQuake', group: 'earth', tier: 2, from: 4, gap: 5, weight: 1, dur: 46, tone: '#c98f56',
    say: 'The ground heaves. Masonry falls, men lose their feet, and fissures open on the field.', omen: 'Dogs howl and the well water is cloudy: the earth is restless.',
    mods: { 'repair.cost': 0.75 }, look: { dust: 1 } },
  bloodmoon: { name: 'Blood Moon', icon: 'evBlood', group: 'sky', tier: 3, from: 6, gap: 6, weight: 2.4, rare: true, dur: 300, fit: { undead: 2.2, orc: 1.4 }, tone: 'var(--madder-hi)',
    say: 'The moon rises red. The enemy fights in a frenzy tonight, and carries richer spoils.', omen: 'The moon rose copper last night: a Blood Moon is due.',
    mods: { 'enemy.damage': 1.2, 'enemy.speed': 1.08, 'enemy.rate': 1.1, 'enemy.undead.taken': 0.88, 'gold.kill': 1.6, 'renown.gain': 1.5, 'damage.holy': 1.25 }, look: { blood: 1, gust: 0.25 } },
  arcanestorm: { name: 'Arcane Storm', icon: 'evArcane', group: 'sky', tier: 3, from: 7, gap: 6, weight: 2.1, rare: true, dur: 300, fit: { undead: 1.2, infernal: 1.3 }, tone: 'var(--arcane)',
    say: 'Curtains of light tear open above the keep. Magic runs wild: ours, theirs and nobody’s.', omen: 'Compasses spin: wild magic gathers for tonight.',
    mods: { 'spell.cooldown': 0.5, 'spell.damage': 1.3, 'tower.mage.damage': 1.4, 'damage.arcane': 1.25, 'hero.cooldown': 0.75, 'tower.cannon.range': 0.9 }, look: { arcane: 1, gust: 0.4 } },
  eclipse: { name: 'Solar Eclipse', icon: 'evEclipse', group: 'sky', tier: 3, from: 8, gap: 7, weight: 1.8, rare: true, dur: 300, fit: { undead: 1.6, infernal: 1.8 }, tone: '#ffcf8a',
    say: 'The moon swallows the sun. They march at noon, under a black sun, and the dead walk taller.', omen: 'The astronomer begs an audience: the sun will fail tomorrow at the horn.',
    mods: { 'enemy.undead.damage': 1.25, 'enemy.infernal.damage': 1.25, 'enemy.undead.taken': 0.88, 'enemy.infernal.taken': 0.88, 'enemy.damage': 1.08, 'tower.range': 0.88, 'damage.holy': 1.6, 'gold.wave': 1.5 }, look: { eclipse: 1, gust: 0.3 } },
  caravan: { name: 'Supply Caravan', icon: 'evCaravan', group: 'day', tier: 1, from: 2, gap: 2, weight: 10, dur: 150, tone: 'var(--candle)',
    say: 'Three wagons under royal seal climb the road. Keep them alive and they bring gold, stone, steel and salves.' },
  reinforcements: { name: 'Reinforcements', icon: 'evBanner', group: 'day', tier: 1, from: 2, gap: 3, weight: 5, dur: 60, tone: 'var(--good)',
    say: 'A loyal banner comes up the road and offers one night of service.' },
  supplies: { name: 'Emergency Supplies', icon: 'evCrate', group: 'day', tier: 1, from: 2, gap: 2, weight: 6, dur: 75, tone: 'var(--candle)',
    say: 'A baggage train lies broken in the field. Somebody could fetch what is left, before others do.' },
  deserters: { name: 'Deserters', icon: 'evDesert', group: 'day', tier: 2, from: 3, gap: 4, weight: 4.5, dur: 45, tone: '#d9a066',
    say: 'Men pack their bundles by the postern. Without an answer they will be gone by dusk.' },
  plague: { name: 'Plague', icon: 'evPlague', group: 'day', tier: 2, from: 5, gap: 5, weight: 4, dur: 130, fit: { undead: 1.8 }, tone: '#a9bf55',
    say: 'Fever in the barracks. Soldiers and crews weaken with every hour nobody treats it.', mods: { 'tower.rate': 0.88, 'repair.speed': 0.7, 'soldier.damage': 0.85, 'soldier.hp': 0.85, 'soldier.recovery': 0.5 } },
  sabotage: { name: 'Sabotage', icon: 'evDagger', group: 'day', tier: 2, from: 3, gap: 3, weight: 5, dur: 70, fit: { iron: 1.5 }, tone: 'var(--madder-hi)',
    say: 'A stranger slipped in with the carters. Watch the people in the ward, find the false one and click on them before they strike.' },
};
export const IDS = Object.keys(BOOK);
// combinations that make no sense or no fun; two skies never share a night unless listed in MIX
export const CLASH = { quake: ['caravan', 'supplies'], plague: ['deserters'], sabotage: ['caravan'], supplies: ['caravan', 'sabotage'] };
export const MIX = { fog: ['bloodmoon', 'eclipse'], bloodmoon: ['fog'], eclipse: ['fog'] };
export const WEATHER = ['rain', 'storm', 'fog', 'blizzard'];

// how a number is told to the player: label, and whether more of it is good for the castle
const WORDS = {
  'damage.fire': ['Fire damage', 1], 'damage.frost': ['Frost damage', 1], 'damage.lightning': ['Lightning damage', 1], 'damage.holy': ['Holy damage', 1], 'damage.arcane': ['Arcane damage', 1],
  'tower.range': ['Tower range', 1], 'tower.rate': ['Tower attack speed', 1], 'tower.cannon.rate': ['Cannon loading speed', 1], 'tower.cannon.range': ['Cannon range', 1], 'tower.mage.damage': ['Mage tower damage', 1], 'tower.beacon.range': ['Beacon range', 1],
  'soldier.speed': ['Soldiers’ pace', 1], 'soldier.range': ['Archers’ range', 1], 'soldier.damage': ['Soldiers’ damage', 1], 'soldier.hp': ['Soldiers’ health', 1], 'soldier.recovery': ['Soldiers’ recovery', 1], 'hero.cooldown': ['Hero cooldowns', -1],
  'enemy.speed': ['Enemy pace', -1], 'enemy.damage': ['Enemy damage', -1], 'enemy.rate': ['Enemy attack speed', -1], 'enemy.range': ['Enemy range', -1], 'enemy.undead.damage': ['Undead damage', -1], 'enemy.infernal.damage': ['Infernal damage', -1], 'enemy.undead.taken': ['Damage to the undead', 1], 'enemy.infernal.taken': ['Damage to infernals', 1],
  'spell.cooldown': ['Spell cooldowns', -1], 'spell.damage': ['Spell damage', 1], 'spell.lightning.damage': ['Lightning spell', 1], 'spell.lightning.cooldown': ['Lightning cooldown', -1], 'spell.frost.radius': ['Frost spell radius', 1], 'spell.frost.cooldown': ['Frost cooldown', -1],
  'gold.kill': ['Gold per kill', 1], 'gold.wave': ['Gold for the night', 1], 'renown.gain': ['Renown', 1], 'repair.speed': ['Repair speed', 1], 'repair.cost': ['Repair cost', -1],
};
export const pct = (v) => `${v >= 1 ? '+' : '−'}${Math.round(Math.abs(v - 1) * 100)} %`;
// stretch a multiplier: the drawbacks grow with the difficulty, the advantages stay what they are
export function strengthen(bag, power) { const out = {}; for (const k in bag) { const v = bag[k], good = WORDS[k] ? (v > 1) === (WORDS[k][1] > 0) : true; out[k] = good ? v : Math.max(0.4, 1 + (v - 1) * power); } return out; }
export function tell(bag) { const out = []; for (const k in bag) { const w = WORDS[k]; if (!w || Math.abs(bag[k] - 1) < 0.005) continue; out.push({ good: (bag[k] > 1) === (w[1] > 0), text: w[0], num: pct(bag[k]) }); } return out.sort((a, b) => b.good - a.good); }
