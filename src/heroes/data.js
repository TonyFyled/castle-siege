// ============================================================================
// HERO DATA — who the four are, what their abilities do at every rank, and what their skill trees offer. Pure numbers and words: the rules live in
// hero.js (body and progress), abilities.js (what a cast does) and strikes.js (weapons).
// Ability numbers: arrays are the values at rank 1..4; plain numbers do not change with rank. Seconds, metres, hit points.
// ============================================================================
export const RANKS = 4, MAX_LEVEL = 20, SLOTS = ['q', 'e', 'r', 'f'], SLOT_KEY = { q: 'Q', e: 'E', r: 'R', f: 'F' };
export const xpFor = (level) => 70 + 52 * level;      // experience needed to leave this level
export const LEVEL_GAIN = { damage: 0.022, hp: 0.032 };   // per level above the first

export const HEROES = {
  warlord: {
    id: 'warlord', name: 'Corvan Thale', title: 'The Red Warlord', role: 'Front line · strikes many at once', icon: 'hWarlord', color: '#c0482c', glow: 0xff5a2a, cls: 'physical',
    line: 'Forty winters of war, and he has not yet learned to step back.',
    story: ['Corvan Thale held the ford at Harrowmere for two days with eleven men and a borrowed sword. When the relief came, he gave the sword back and asked for a bigger one.', 'The wolf on his helm belonged to the house that raised him, burned it, and begged him to return. He wears it so that they see it coming.'],
    stats: { hp: 560, armor: 0.32, speed: 6.4, damage: 34, reach: 'Greatsword, 3.4 m' }, bars: { Strength: 0.95, Endurance: 0.85, Magic: 0.1, Swiftness: 0.5, Command: 0.75 },
    basic: { name: 'Greatsword', text: 'Three heavy cuts that sweep through everybody in front of him; the third splits shields. Hold the right button to guard behind the blade, or tap it for a wide felling blow.' },
    abilities: {
      q: { id: 'whirlwind', name: 'Whirlwind', icon: 'aWhirl', cd: [9, 8.5, 8, 7.5], damage: [27, 33, 39, 46], radius: 4.3, hits: 6, text: 'Spins with the blade at full reach, cutting everyone around him {hits} times for {damage}. He can keep walking while he spins.' },
      e: { id: 'groundbreaker', name: 'Groundbreaker', icon: 'aGround', cd: [13, 12.3, 11.6, 11], damage: [88, 108, 130, 155], radius: 7, stun: [1.2, 1.35, 1.5, 1.7], big: 0.6, text: 'Leaps and drives the sword into the ground. The shockwave runs {radius} m, deals {damage}, knocks soldiers off their feet for {stun} s and hits siege engines and giants 60% harder.' },
      r: { id: 'battleCry', name: 'Battle Cry', icon: 'aCry', cd: [26, 25, 24, 22], radius: 22, duration: [10, 11, 12, 14], damageUp: [0.22, 0.27, 0.32, 0.38], rateUp: [0.18, 0.22, 0.26, 0.32], support: true, text: 'A roar the whole ward answers. Soldiers within {radius} m deal {damageUp} more damage and strike {rateUp} faster for {duration} s.' },
      f: { id: 'kingsWrath', name: 'King\'s Wrath', icon: 'aWrath', damage: [270, 335, 405, 490], radius: 15, text: 'Gathers the anger of every king he has served into one cut. A wave of fire and steel runs {radius} m ahead, deals {damage} to all in its path and throws them back.' },
    },
    tree: [
      { id: 'blade', name: 'The Blade', hint: 'Melee damage', nodes: [
        { id: 'edge', name: 'Honed Edge', ranks: 3, fx: { melee: 0.07 }, text: 'Weapon damage +7% per rank.' }, { id: 'cleave', name: 'Deep Cleave', ranks: 2, fx: { cleave: 0.15 }, text: 'Blows lose 15% less strength per rank on every further enemy they pass through.' },
        { id: 'splitter', name: 'Shield Splitter', ranks: 1, fx: { pen: 0.4 }, fork: 'a', text: 'His cuts ignore 40% of armour.' }, { id: 'reaper', name: 'Reaper', ranks: 1, fx: { execute: 0.5 }, fork: 'a', text: 'Enemies below 30% health take 50% more weapon damage.' }] },
      { id: 'fury', name: 'Fury', hint: 'Attack speed', nodes: [
        { id: 'tempo', name: 'Battle Tempo', ranks: 3, fx: { rate: 0.05 }, text: 'Attacks 5% faster per rank.' }, { id: 'momentum', name: 'Momentum', ranks: 2, fx: { momentum: 0.04 }, text: 'Every enemy struck speeds up his attacks by 4% per rank for 3 s, up to five times.' },
        { id: 'cyclone', name: 'Cyclone', ranks: 1, fx: { spin: 2 }, fork: 'a', text: 'Whirlwind strikes two more times.' }, { id: 'bloodthirst', name: 'Bloodthirst', ranks: 1, fx: { leech: 0.06 }, fork: 'a', text: 'Heals him for 6% of the weapon damage he deals.' }] },
      { id: 'quake', name: 'The Quake', hint: 'Shockwaves', nodes: [
        { id: 'wide', name: 'Wide Tremor', ranks: 3, fx: { 'area.e': 0.09, 'area.f': 0.06 }, text: 'Groundbreaker reaches 9% further and King\'s Wrath 6% further per rank.' }, { id: 'daze', name: 'Ringing Skulls', ranks: 2, fx: { stun: 0.2 }, text: 'Stuns last 20% longer per rank.' },
        { id: 'aftershock', name: 'Aftershock', ranks: 1, fx: { aftershock: 0.5 }, fork: 'a', text: 'A second wave follows Groundbreaker with half its strength.' }, { id: 'siegebane', name: 'Siegebane', ranks: 1, fx: { siegebane: 0.35 }, fork: 'a', text: 'All his damage to giants and siege engines +35%.' }] },
      { id: 'banner', name: 'The Banner', hint: 'Stronger soldiers', nodes: [
        { id: 'voice', name: 'Iron Voice', ranks: 3, fx: { 'dur.r': 0.1, 'area.r': 0.08 }, text: 'Battle Cry lasts 10% longer and carries 8% further per rank.' }, { id: 'example', name: 'By Example', ranks: 2, fx: { presence: 0.05 }, text: 'Soldiers within 12 m of him always deal 5% more damage per rank.' },
        { id: 'unbroken', name: 'Unbroken Line', ranks: 1, fx: { cryGuard: 0.2 }, fork: 'a', text: 'Battle Cry also cuts the damage soldiers take by 20%.' }, { id: 'vengeance', name: 'Vengeance', ranks: 1, fx: { cryUlt: 0.12 }, fork: 'a', text: 'Battle Cry charges King\'s Wrath by 12%.' }] },
    ],
  },
  archmage: {
    id: 'archmage', name: 'Ysolde Marren', title: 'The Star-Reader', role: 'Destruction from afar · freezes the field', icon: 'hArchmage', color: '#6f7be0', glow: 0x86a0ff, cls: 'arcane',
    line: 'She counted the enemy\'s fires, then the stars, and found the stars more numerous.',
    story: ['Ysolde Marren mapped the night sky for thirty years before it answered. The crystal in her staff fell on the observatory roof the evening the war began; she has never called that chance.', 'She does not raise her voice in battle. She draws one careful circle, checks it twice, and the ground inside it stops belonging to the world.'],
    stats: { hp: 340, armor: 0.08, speed: 6.0, damage: 27, reach: 'Star motes, 34 m' }, bars: { Strength: 0.15, Endurance: 0.35, Magic: 1, Swiftness: 0.5, Command: 0.4 },
    basic: { name: 'Star Motes', text: 'Quick motes that bend toward their mark; every third cast is a bright burst that hurts a small group. Hold the right button to steady her aim behind a ward, or tap it for a charged orb.' },
    abilities: {
      q: { id: 'arcaneBolt', name: 'Arcane Bolt', icon: 'aBolt', cd: [5.5, 5.1, 4.7, 4.3], damage: [150, 186, 225, 270], range: 60, text: 'One perfect line of light. Deals {damage} to a single enemy and ignores most armour.' },
      e: { id: 'frostPrison', name: 'Frost Prison', icon: 'aFrost', cd: [15, 14.2, 13.4, 12.5], damage: [42, 55, 70, 88], radius: 5.6, duration: [2.4, 2.8, 3.2, 3.7], slow: 0.45, range: 42, text: 'Ice closes over a circle of {radius} m. Everyone inside is frozen for {duration} s, takes {damage} and limps on slowly afterwards. Giants are only slowed.' },
      r: { id: 'arcaneShield', name: 'Arcane Shield', icon: 'aShield', cd: [22, 21, 20, 18.5], absorb: [360, 460, 570, 700], radius: 7.5, duration: [10, 11, 12, 13], range: 46, support: true, text: 'Raises a ward of {radius} m over soldiers, a tower or the keep. It stops shots and swallows {absorb} damage meant for those inside, for up to {duration} s.' },
      f: { id: 'cataclysm', name: 'Arcane Cataclysm', icon: 'aCata', damage: [330, 410, 500, 610], radius: 11.5, range: 60, text: 'Tears a star out of the sky and lets it burst over {radius} m. Deals {damage}, a little less toward the rim.' },
    },
    tree: [
      { id: 'power', name: 'Star Fire', hint: 'Spell damage', nodes: [
        { id: 'focus', name: 'Pure Focus', ranks: 3, fx: { spell: 0.06, melee: 0.04 }, text: 'Abilities deal 6% and motes 4% more damage per rank.' }, { id: 'burst', name: 'Bright Burst', ranks: 2, fx: { burst: 0.25 }, text: 'Every third cast bursts 25% wider and stronger per rank.' },
        { id: 'pierce', name: 'Unmaking', ranks: 1, fx: { boltPierce: 1 }, fork: 'a', text: 'Arcane Bolt flies on through its target and strikes everyone in line for 60%.' }, { id: 'resonance', name: 'Resonance', ranks: 1, fx: { resonance: 0.25 }, fork: 'a', text: 'Frozen and slowed enemies take 25% more damage from her.' }] },
      { id: 'time', name: 'Quick Sigils', hint: 'Shorter cooldowns', nodes: [
        { id: 'haste', name: 'Practised Hand', ranks: 3, fx: { cdr: 0.05 }, text: 'Cooldowns 5% shorter per rank.' }, { id: 'flow', name: 'Ley Flow', ranks: 2, fx: { refund: 0.35 }, text: 'Every enemy her motes strike shortens running cooldowns by 0.35 s per rank.' },
        { id: 'echo', name: 'Echo', ranks: 1, fx: { echo: 0.25 }, fork: 'a', text: 'An ability has a 25% chance to be ready again at once.' }, { id: 'moonwell', name: 'Moonwell', ranks: 1, fx: { ult: 0.25 }, fork: 'a', text: 'Arcane Cataclysm charges 25% faster.' }] },
      { id: 'circle', name: 'Great Circles', hint: 'Larger areas', nodes: [
        { id: 'compass', name: 'Wider Compass', ranks: 3, fx: { 'area.e': 0.07, 'area.r': 0.07, 'area.f': 0.06 }, text: 'Her circles grow by 7% per rank, Cataclysm by 6%.' }, { id: 'ward', name: 'Thick Wards', ranks: 2, fx: { absorb: 0.18 }, text: 'Arcane Shield swallows 18% more per rank.' },
        { id: 'starfall', name: 'Starfall', ranks: 1, fx: { starfall: 5 }, fork: 'a', text: 'Five smaller stars follow Cataclysm.' }, { id: 'mirror', name: 'Mirror Ward', ranks: 1, fx: { mirror: 0.5 }, fork: 'a', text: 'Enemies who strike a warded friend take half of it back.' }] },
      { id: 'winter', name: 'Deep Winter', hint: 'Longer freezes', nodes: [
        { id: 'cold', name: 'Lasting Cold', ranks: 3, fx: { 'dur.e': 0.1 }, text: 'Frost Prison holds 10% longer per rank.' }, { id: 'brittle', name: 'Brittle Bones', ranks: 2, fx: { brittle: 0.08 }, text: 'Enemies she froze take 8% more damage from everybody per rank while the cold lasts.' },
        { id: 'glacier', name: 'Glacier', ranks: 1, fx: { glacier: 1 }, fork: 'a', text: 'The ice stays on the ground for 8 s and slows whoever crosses it.' }, { id: 'shatter', name: 'Shatter', ranks: 1, fx: { shatter: 60 }, fork: 'a', text: 'Enemies who die frozen burst into splinters: 60 damage within 3.5 m.' }] },
    ],
  },
  ranger: {
    id: 'ranger', name: 'Fen Aldwyn', title: 'The Grey Ranger', role: 'Marksman · hunts the dangerous ones', icon: 'hRanger', color: '#6f9a4e', glow: 0x9fe070, cls: 'physical',
    line: 'Nobody has seen Fen miss. Few have seen Fen at all.',
    story: ['Fen Aldwyn walked the marches alone for nine years and left the warbands\' captains pinned to their own banners. The garrison thought there were at least thirty of them.', 'The hood stays up. Fen says it is for the rain; the falcon knows better, and is not telling.'],
    stats: { hp: 380, armor: 0.14, speed: 7.0, damage: 31, reach: 'Longbow, 55 m' }, bars: { Strength: 0.45, Endurance: 0.4, Magic: 0.25, Swiftness: 0.95, Command: 0.5 },
    basic: { name: 'Longbow', text: 'Fast arrows; one in seven strikes true for double damage. Hold the right button to draw to the ear and see down the shaft: such shots hit twice as hard. A quick tap looses a three-arrow fan.' },
    abilities: {
      q: { id: 'piercingShot', name: 'Piercing Shot', icon: 'aPierce', cd: [7, 6.6, 6.2, 5.7], damage: [96, 118, 142, 170], pierce: 6, keep: 0.86, range: 75, text: 'A bodkin loosed at full draw passes through up to {pierce} enemies. The first takes {damage}, each one after it a little less.' },
      e: { id: 'explosiveArrow', name: 'Explosive Arrow', icon: 'aBoom', cd: [10, 9.4, 8.8, 8.2], damage: [84, 104, 126, 152], radius: 4.4, range: 60, text: 'An arrow with a fire pot for a head. Bursts over {radius} m for {damage} and sets the survivors alight.' },
      r: { id: 'huntersMark', name: 'Hunter\'s Mark', icon: 'aMark', cd: [18, 17, 16, 14.5], bonus: [0.2, 0.25, 0.3, 0.36], duration: [12, 13, 14, 16], range: 90, support: true, text: 'Marks the strongest enemy in sight for {duration} s. It takes {bonus} more damage from everyone, and towers and soldiers turn on it first.' },
      f: { id: 'rainOfArrows', name: 'Rain of Arrows', icon: 'aRain', damage: [24, 30, 36, 44], radius: 9, duration: 5, waves: 15, range: 65, text: 'Every bow the Ranger ever befriended answers. For {duration} s arrows pour over a circle of {radius} m, each striking for {damage}.' },
    },
    tree: [
      { id: 'eye', name: 'The Eye', hint: 'Critical hits', nodes: [
        { id: 'keen', name: 'Keen Eye', ranks: 3, fx: { crit: 0.05 }, text: 'Critical chance +5% per rank.' }, { id: 'vital', name: 'Vital Spots', ranks: 2, fx: { critX: 0.25 }, text: 'Critical hits deal 25% more per rank.' },
        { id: 'headhunter', name: 'Headhunter', ranks: 1, fx: { headhunter: 0.3 }, fork: 'a', text: 'All damage to marked enemies +30%.' }, { id: 'chain', name: 'Killing Streak', ranks: 1, fx: { streak: 1 }, fork: 'a', text: 'After a kill the next shot is always critical.' }] },
      { id: 'hand', name: 'The Hand', hint: 'Faster shooting', nodes: [
        { id: 'quick', name: 'Quick Nock', ranks: 3, fx: { rate: 0.06 }, text: 'Shoots 6% faster per rank.' }, { id: 'light', name: 'Light Feet', ranks: 2, fx: { move: 0.05, dodge: 0.12 }, text: 'Moves 5% faster and dodges 12% sooner per rank.' },
        { id: 'twin', name: 'Twin Arrows', ranks: 1, fx: { twin: 0.3 }, fork: 'a', text: 'Three shots in ten loose a second arrow.' }, { id: 'volley', name: 'Endless Quiver', ranks: 1, fx: { waves: 5 }, fork: 'a', text: 'Rain of Arrows lasts five volleys longer.' }] },
      { id: 'reach', name: 'The Reach', hint: 'Range', nodes: [
        { id: 'long', name: 'Long Shot', ranks: 3, fx: { range: 0.08, velocity: 0.08 }, text: 'Range and arrow speed +8% per rank.' }, { id: 'distance', name: 'High Ground', ranks: 2, fx: { far: 0.1 }, text: 'Shots from walls and towers, or beyond 30 m, deal 10% more per rank.' },
        { id: 'fuse', name: 'Wide Fuse', ranks: 1, fx: { 'area.e': 0.3, 'area.f': 0.15 }, fork: 'a', text: 'Explosive Arrow bursts 30% wider, Rain of Arrows covers 15% more.' }, { id: 'hawk', name: 'Hawk\'s Patience', ranks: 1, fx: { 'dur.r': 0.4, cdr: 0.06 }, fork: 'a', text: 'Hunter\'s Mark lasts 40% longer; cooldowns are 6% shorter.' }] },
      { id: 'point', name: 'The Point', hint: 'Penetration', nodes: [
        { id: 'bodkin', name: 'Bodkin Points', ranks: 3, fx: { pen: 0.12 }, text: 'Arrows ignore 12% of armour per rank.' }, { id: 'through', name: 'Clean Through', ranks: 2, fx: { pierce: 2 }, text: 'Piercing Shot passes through two more enemies per rank.' },
        { id: 'barbed', name: 'Barbed Heads', ranks: 1, fx: { barbed: 0.4 }, fork: 'a', text: 'Every arrow slows its target by 40% for a second.' }, { id: 'skewer', name: 'Skewer', ranks: 1, fx: { skewer: 1 }, fork: 'a', text: 'Aimed shots also pass through one enemy.' }] },
    ],
  },
  paladin: {
    id: 'paladin', name: 'Aldric Sonnengard', title: 'Knight of the First Light', role: 'Shield of the garrison · heals and guards', icon: 'hPaladin', color: '#d9b45a', glow: 0xffd97a, cls: 'holy',
    line: 'The wall behind him has never been taken. He is the wall behind him.',
    story: ['Aldric Sonnengard swore the oath at nineteen, broke it once at thirty, and has spent the years since paying for the second half of his life with the first.', 'The sun on his shield is worn smooth in the middle. That is where the garrison\'s children touch it for luck before the gates close.'],
    stats: { hp: 640, armor: 0.36, speed: 5.9, damage: 29, reach: 'War mace, 2.9 m' }, bars: { Strength: 0.65, Endurance: 1, Magic: 0.55, Swiftness: 0.35, Command: 0.9 },
    basic: { name: 'Mace and Shield', text: 'Three measured blows that burn the unholy; the third is a shield bash that staggers. Hold the right button to stand behind the shield: shots and blows from the front hardly hurt. A tap brings the mace down with holy fire.' },
    abilities: {
      q: { id: 'healingLight', name: 'Healing Light', icon: 'aHeal', cd: [12, 11.3, 10.6, 9.8], heal: [55, 70, 86, 105], self: 0.16, radius: 10, support: true, text: 'Warm light rolls outward. Soldiers within {radius} m recover {heal} health at once and a little more over time; he recovers a sixth of his own.' },
      e: { id: 'divineBarrier', name: 'Divine Barrier', icon: 'aDome', cd: [21, 20, 19, 17.5], radius: 6.8, duration: [6, 6.6, 7.2, 8], cut: 0.5, range: 30, support: true, text: 'A dome of light over {radius} m for {duration} s. No shot enters it, and blows struck inside lose half their strength.' },
      r: { id: 'shieldOfValor', name: 'Shield of Valor', icon: 'aValor', cd: [25, 24, 23, 21], radius: 18, duration: [10, 11, 12, 14], cut: [0.3, 0.34, 0.38, 0.43], support: true, text: 'For {duration} s soldiers, towers, walls and gate within {radius} m take {cut} less damage. The ward walks with him.' },
      f: { id: 'divineIntervention', name: 'Divine Intervention', icon: 'aDivine', damage: [120, 150, 185, 225], heal: [0.6, 0.7, 0.8, 1], mend: [0.12, 0.15, 0.18, 0.22], radius: 30, duration: 12, cut: 0.35, support: true, text: 'The first light of the world, for a moment. Friends within {radius} m recover {heal} of their health, walls and towers {mend}; all take 35% less damage for {duration} s and enemies near him burn for {damage}.' },
    },
    tree: [
      { id: 'grace', name: 'Grace', hint: 'Healing', nodes: [
        { id: 'mercy', name: 'Mercy', ranks: 3, fx: { heal: 0.12 }, text: 'His healing is 12% stronger per rank.' }, { id: 'overflow', name: 'Overflowing Light', ranks: 2, fx: { 'area.q': 0.12, hot: 0.5 }, text: 'Healing Light reaches 12% further and lingers half again as long per rank.' },
        { id: 'smite', name: 'Searing Light', ranks: 1, fx: { sear: 70 }, fork: 'a', text: 'Healing Light burns enemies in its circle for 70 holy damage.' }, { id: 'lastRites', name: 'Second Dawn', ranks: 1, fx: { secondDawn: 1 }, fork: 'a', text: 'Once each night he rises from a mortal blow with 35% health.' }] },
      { id: 'oath', name: 'The Oath', hint: 'Longer shields', nodes: [
        { id: 'vigil', name: 'Long Vigil', ranks: 3, fx: { 'dur.e': 0.1, 'dur.r': 0.1 }, text: 'Divine Barrier and Shield of Valor last 10% longer per rank.' }, { id: 'broad', name: 'Broad Shield', ranks: 2, fx: { 'area.e': 0.1, 'area.r': 0.1 }, text: 'Both cover 10% more ground per rank.' },
        { id: 'bulwark', name: 'Bulwark', ranks: 1, fx: { bulwark: 0.12 }, fork: 'a', text: 'Shield of Valor cuts a further 12% of the damage.' }, { id: 'sunwall', name: 'Sunwall', ranks: 1, fx: { sunwall: 22 }, fork: 'a', text: 'Enemies inside Divine Barrier burn for 22 holy damage a second.' }] },
      { id: 'steel', name: 'Steel', hint: 'Resistance', nodes: [
        { id: 'plate', name: 'Blessed Plate', ranks: 3, fx: { taken: 0.05 }, text: 'Takes 5% less damage per rank.' }, { id: 'heart', name: 'Stout Heart', ranks: 2, fx: { hp: 0.08 }, text: 'Health +8% per rank.' },
        { id: 'riposte', name: 'Riposte', ranks: 1, fx: { riposte: 0.6 }, fork: 'a', text: 'A blow caught on the shield is answered with 60% weapon damage.' }, { id: 'zeal', name: 'Zeal', ranks: 1, fx: { melee: 0.2, rate: 0.1 }, fork: 'a', text: 'Weapon damage +20%, attacks 10% faster.' }] },
      { id: 'works', name: 'Good Works', hint: 'Repair support', nodes: [
        { id: 'mason', name: 'Mason\'s Blessing', ranks: 3, fx: { mend: 4 }, text: 'Walls, gate and towers within 14 m of him slowly mend: 4 health a second per rank.' }, { id: 'hammer', name: 'Many Hands', ranks: 2, fx: { crews: 0.12 }, text: 'Repair crews work 12% faster per rank while he is in the field.' },
        { id: 'keystone', name: 'Keystone', ranks: 1, fx: { keystone: 0.08 }, fork: 'a', text: 'Healing Light also restores 8% of nearby walls and towers.' }, { id: 'beacon', name: 'Beacon of Hope', ranks: 1, fx: { ult: 0.25 }, fork: 'a', text: 'Divine Intervention charges 25% faster.' }] },
    ],
  },
};
export const HERO_IDS = Object.keys(HEROES);
export const pct = (v) => `${Math.round(v * 100)}%`;
const PCT = new Set(['damageUp', 'rateUp', 'bonus', 'cut', 'mend']), PCT_IF = { heal: (v) => v <= 1 };
// the sentence of an ability with the numbers the player really gets; get(key) returns the live value
export function describe(ab, get) { return ab.text.replace(/\{(\w+)\}/g, (_, k) => { const v = get(k); return `<b>${PCT.has(k) || (PCT_IF[k] && PCT_IF[k](v)) ? pct(v) : k === 'stun' || k === 'duration' || k === 'radius' ? +v.toFixed(1) : Math.round(v)}</b>`; }); }
