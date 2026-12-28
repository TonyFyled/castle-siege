// ============================================================================
// SHARED CONFIG — layout + balance. Owned by the integrator.
// Units = metres. +Z is south (toward the enemy), +X is east, +Y is up.
// ============================================================================
export const PLATEAU_Y = 12;            // castle ground level (flat inside the walls + 7 m margin)
export const WORLD = {
  playRadius: 190,                      // camera / gameplay bounds
  terrainSize: 640,                     // detailed terrain square
  waterLevel: -3.4,
  // river centreline (x,z). Half-width ~ 13 m. Never crosses a lane.
  river: [[70, -330], [-20, -165], [-90, -120], [-150, -65], [-186, 20], [-208, 120], [-262, 330]],
  riverHalfWidth: 13,
};

// Curtain wall corner towers, clockwise seen from above starting front-left
export const CORNERS = [
  { id: 'T0', x: -38, z: 30, r: 5.0 }, // front-left
  { id: 'T1', x: 38, z: 30, r: 5.0 },  // front-right
  { id: 'T2', x: 49, z: -4, r: 4.6 },  // right
  { id: 'T3', x: 35, z: -38, r: 5.0 }, // back-right
  { id: 'T4', x: 0, z: -47, r: 4.6 },  // back
  { id: 'T5', x: -35, z: -38, r: 5.0 },// back-left
  { id: 'T6', x: -49, z: -4, r: 4.6 }, // left
];
export const GATE = { x: 0, z: 34, halfWidth: 3.0, height: 6.4, towerOffsetX: 7.6, towerR: 4.4, depth: 9, passageZ0: 29.5, passageZ1: 38.5 };
export const WALL = { height: 9, thickness: 3.2, parapet: 1.5 };
export const KEEP = { x: 0, z: -13, half: 9.5, height: 25, radius: 13 };

// Curtain edges -> split into independent wall segments. n = number of segments.
const EDGES = [
  { from: 'T0', to: 'GL', n: 3, side: 'front-left' },
  { from: 'GR', to: 'T1', n: 3, side: 'front-right' },
  { from: 'T1', to: 'T2', n: 3, side: 'right' },
  { from: 'T2', to: 'T3', n: 3, side: 'back-right' },
  { from: 'T3', to: 'T4', n: 3, side: 'back' },
  { from: 'T4', to: 'T5', n: 3, side: 'back' },
  { from: 'T5', to: 'T6', n: 3, side: 'back-left' },
  { from: 'T6', to: 'T0', n: 3, side: 'left' },
];
function node(id) {
  if (id === 'GL') return { x: -GATE.towerOffsetX, z: GATE.z, r: GATE.towerR };
  if (id === 'GR') return { x: GATE.towerOffsetX, z: GATE.z, r: GATE.towerR };
  return CORNERS.find((c) => c.id === id);
}
// WALL_SEGMENTS[i]: a/b endpoints (centreline), centre, length, yaw (local +X runs a->b, local +Z = OUTWARD normal), normal {x,z}
export const WALL_SEGMENTS = [];
for (const e of EDGES) {
  const A = node(e.from), B = node(e.to);
  const dx = B.x - A.x, dz = B.z - A.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const inset0 = A.r - 1.0, inset1 = B.r - 1.0;              // tuck ends 1 m inside the towers
  const ax = A.x + ux * inset0, az = A.z + uz * inset0, len = L - inset0 - inset1, step = len / e.n;
  let nx = -uz, nz = ux;                                      // one of the two normals
  const mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2;
  if (nx * mx + nz * (mz + 4) < 0) { nx = -nx; nz = -nz; }     // make it point outward
  for (let i = 0; i < e.n; i++) {
    const a = { x: ax + ux * step * i, z: az + uz * step * i };
    const b = { x: ax + ux * step * (i + 1), z: az + uz * step * (i + 1) };
    // yaw such that rotating local (0,0,1) by yaw about Y yields the outward normal
    const yaw = Math.atan2(nx, nz);
    // ensure local +X maps to a->b or b->a consistently: swap ends if needed
    const lx = Math.cos(yaw), lz = -Math.sin(yaw);            // world dir of local +X
    const flip = lx * ux + lz * uz < 0;
    WALL_SEGMENTS.push({
      id: `W${WALL_SEGMENTS.length}`, index: WALL_SEGMENTS.length, side: e.side, slot: i, slots: e.n,
      a: flip ? b : a, b: flip ? a : b,
      x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, length: step, yaw, normal: { x: nx, z: nz },
      height: WALL.height, thickness: WALL.thickness,
      attackable: !['back'].includes(e.side),
    });
  }
}

// Attack lanes: outside waypoints (x,z). Last point is the assembly point before the wall/gate.
export const LANES = {
  center:   { side: 'gate',        points: [[2, 172], [-6, 132], [5, 98], [1, 70], [0, 52]] },
  left:     { side: 'front-left',  points: [[-88, 158], [-66, 114], [-42, 78], [-25, 50]] },
  right:    { side: 'front-right', points: [[90, 156], [68, 112], [43, 78], [25, 50]] },
  farLeft:  { side: 'left',        points: [[-150, 104], [-116, 66], [-84, 34], [-62, 16]] },
  farRight: { side: 'right',       points: [[158, 98], [120, 62], [86, 32], [62, 16]] },
};
// main dirt road = center lane, slightly extended both ways
export const ROAD = [[10, 330], [6, 230], [2, 172], [-6, 132], [5, 98], [1, 70], [0, 52], [0, 34], [0, 14], [0, -2]];

export const HUMAN_SCALE = 1.22;         // soldiers are drawn slightly larger than life so they read from the strategic camera (~2.2 m)

// ---------------------------------------------------------------------------
// BALANCE
// ---------------------------------------------------------------------------
export const HP = { wall: 900, gate: 1400, keep: 3000 };

export const START_GOLD = 650;
export const killReward = (gold, wave) => Math.max(1, Math.round(gold * (1 + 0.01 * Math.max(0, wave - 1))));
export const waveBonus = (wave) => 120 + 20 * wave;
export const bossBonus = (wave) => 120 + 12 * wave;
export const heldBonus = (wave) => 30 + 6 * wave;            // no breach, keep untouched

// Enemy base stats. speed m/s. armor = fraction of physical damage ignored.
export const ENEMIES = {
  infantry:   { kind: 'enemy', name: 'Man-at-Arms',    hp: 95,  speed: 3.1, armor: 0.12, dmg: 12, rate: 1.25, range: 2.2, radius: 0.55, height: 2.2, gold: 9,  threat: 1 },
  archer:     { kind: 'enemy', name: 'Longbowman',     hp: 60,  speed: 3.0, armor: 0.0,  dmg: 11, rate: 2.6,  range: 34,  radius: 0.5,  height: 2.2, gold: 12, threat: 1.3 },
  mage:       { kind: 'enemy', name: 'Dark Mage',      hp: 120, speed: 2.4, armor: 0.0,  dmg: 60, rate: 5.0,  range: 34,  radius: 0.55, height: 2.4, gold: 30, threat: 4 },
  skeleton:   { kind: 'enemy', name: 'Risen Skeleton', hp: 45,  speed: 3.6, armor: 0.0,  dmg: 8,  rate: 1.1,  range: 2.0, radius: 0.5,  height: 2.1, gold: 2,  threat: 0.5 },
  brute:      { kind: 'enemy', name: 'Ironclad',       hp: 260, speed: 2.2, armor: 0.45, dmg: 34, rate: 1.9,  range: 2.6, radius: 0.75, height: 2.6, gold: 26, threat: 3 },
  ram:        { kind: 'siege', name: 'Battering Ram',  hp: 900, speed: 1.7, armor: 0.35, dmg: 95, rate: 3.4,  range: 5.5, radius: 3.0,  height: 4.2, gold: 85, threat: 9 },
  catapult:   { kind: 'siege', name: 'Catapult',       hp: 520, speed: 1.4, armor: 0.2,  dmg: 150, rate: 9.0, range: 54,  radius: 2.6,  height: 4.4, gold: 90, threat: 9 },
  ogre:       { kind: 'boss',  name: 'Ogre',           hp: 4200, speed: 2.0, armor: 0.25, dmg: 210, rate: 3.6, range: 6.5, radius: 2.4, height: 7.6, gold: 420, threat: 40 },
};

// Player structures. Each upgrade track has levels 0..3 (values indexed by level) and upgrade costs [->1, ->2, ->3].
export const STRUCTURES = {
  archer: {
    name: 'Archer Tower', category: 'tower', cost: 120, hp: 420, radius: 3.0, height: 12.5, hotkey: '1',
    desc: 'Bowmen on a timber fighting platform. Fast, cheap, precise. Weak against armour.',
    tracks: {
      range:  { label: 'Range',  values: [44, 51, 58, 66], cost: [60, 110, 180] },
      rate:   { label: 'Firing speed', values: [1.0, 1.35, 1.75, 2.25], cost: [70, 130, 210] },   // volleys per second-ish multiplier
      damage: { label: 'Damage', values: [17, 24, 33, 45], cost: [70, 130, 210] },
    },
  },
  cannon: {
    name: 'Cannon Tower', category: 'tower', cost: 240, hp: 600, radius: 3.4, height: 11, hotkey: '2',
    desc: 'A heavy bombard. Slow, devastating splash. Best against formations and siege engines.',
    tracks: {
      range:  { label: 'Range',  values: [58, 66, 75, 85], cost: [90, 160, 250] },
      rate:   { label: 'Reload', values: [0.24, 0.30, 0.38, 0.48], cost: [110, 190, 290] },        // shots per second
      damage: { label: 'Damage', values: [95, 125, 160, 205], cost: [110, 190, 290] },
    },
    splash: 5.0,
  },
  mage: {
    name: 'Mage Tower', category: 'tower', cost: 360, hp: 480, radius: 3.0, height: 14, hotkey: '3',
    desc: 'Channels chain lightning, frost nova and meteor strike. Each spell has its own cooldown.',
    tracks: {
      range:    { label: 'Reach',    values: [52, 60, 69, 78], cost: [110, 180, 280] },
      cooldown: { label: 'Channeling', values: [1.0, 0.85, 0.72, 0.6], cost: [130, 220, 330] },    // cooldown multiplier
      power:    { label: 'Power',    values: [1.0, 1.35, 1.8, 2.4], cost: [130, 220, 330] },       // damage multiplier
    },
  },
  ballista: {
    name: 'Ballista Tower', category: 'tower', cost: 280, hp: 620, radius: 3.6, height: 11.5, hotkey: '6', research: 'eng_ballista',
    desc: 'A great crossbow that skewers whole files and ignores most armour. Half as strong again against siege engines and giants.',
    tracks: {
      range:  { label: 'Range',  values: [64, 72, 81, 92], cost: [90, 160, 250] },
      rate:   { label: 'Windlass', values: [0.30, 0.38, 0.48, 0.60], cost: [110, 190, 290] },      // shots per second
      damage: { label: 'Damage', values: [110, 145, 190, 250], cost: [120, 200, 300] },
    },
    pierce: 1, pen: 0.75, bigGame: 1.5,                                                               // bodies passed through, armour ignored, against big things
  },
  beacon: {
    name: 'Holy Beacon', category: 'tower', cost: 320, hp: 520, radius: 3.3, height: 14, hotkey: '7', research: 'arc_beacon',
    desc: 'A chapel spire with a sacred flame. Heals troops and mends masonry around it, and calls down light on the unholy.',
    tracks: {
      range: { label: 'Reach', values: [46, 52, 59, 67], cost: [90, 160, 240] },
      rate:  { label: 'Prayer', values: [0.22, 0.28, 0.36, 0.46], cost: [110, 180, 280] },          // smites per second
      power: { label: 'Grace', values: [1.0, 1.35, 1.8, 2.4], cost: [130, 210, 320] },
    },
    blessing: 0.42, heal: 3, mend: 2, smite: 70,                                                      // share of the reach that is blessed, hp per second for troops / masonry, light damage
  },
  spikes: {
    name: 'Spike Barrier', category: 'trap', cost: 40, hp: 160, radius: 2.4, height: 1.8, hotkey: '4',
    desc: 'Sharpened stakes. Wounds and slows whoever pushes through, then splinters.',
    contactDamage: 26, uses: 14,
  },
  repair: {
    name: 'Repair Crew', category: 'crew', cost: 90, hotkey: '5', max: 6,
    desc: 'Masons who walk to damaged walls, gate and keep and rebuild them, day and night.',
    tracks: {
      speed: { label: 'Masonry', values: [14, 20, 28, 38], cost: [80, 140, 220] },                 // hp per second per crew
    },
  },
};
// Castle-wide upgrades bought in the Castle panel
export const CASTLE_UPGRADES = {
  oil:    { name: 'Boiling Oil',        desc: 'Cauldrons above the gate. The guard pours when the gate is crowded, or press T. Then it burns.', cost: [150, 220, 320], values: [0, 60, 95, 145], cooldown: 16, radius: 6.5 },
  walls:  { name: 'Reinforced Masonry', desc: 'Every wall section gains toughness.', cost: [180, 300, 460], values: [1.0, 1.3, 1.65, 2.1] },   // hp multiplier
  gate:   { name: 'Iron-Bound Gate',    desc: 'Thicker oak and riveted iron on the main gate.', cost: [140, 240, 380], values: [1.0, 1.35, 1.75, 2.3] },
};
export const SPELLS = {
  lightning: { name: 'Chain Lightning', key: 'Q', cooldown: 7,  damage: 85,  chains: 6, chainRange: 11, targeted: false, desc: 'Arcs between up to six foes.' },
  frost:     { name: 'Frost Nova',      key: 'E', cooldown: 15, damage: 30,  radius: 13, slow: 0.35, duration: 5.5, targeted: true, desc: 'Freezes the ground and slows everything on it.' },
  meteor:    { name: 'Meteor Strike',   key: 'R', cooldown: 26, damage: 320, radius: 10, delay: 2.2, targeted: true, desc: 'Calls down a burning star.' },
};
export const REPAIR_COST_PER_HP = 0.10;  // instant daytime repair by gold
export const LIMITS = { enemies: 130, particles: 6000, projectiles: 240, soldiers: 48 };
