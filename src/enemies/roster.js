import { HUMAN_SCALE } from '@core/config.js';
import { Crowd } from '@core/crowd.js';
import { createArmorMaterial, ARMOR_DEPTH_ALPHA } from './armor.js';
import { Rig } from './rig.js';
import { buildInfantry, buildArcher, buildMage, buildSkeleton, buildBrute, buildCrew } from './soldiers.js';
import { buildOgre, buildRam, buildCatapult, buildLadder } from './engines.js';
// ============================================================================
// Which crowds exist, how big they are and which animation style they use. One draw call (+1 shadow) per entry.
// A look is data: { build, cap, scale, style, detail, mud, mudHeight, accent, layers?, alpha?, giant?, pose?, engine?, rig?, contact? }
//   pose    { move(rig, pose, a, actor), fall?, rise?, climb? }  replaces the built-in styles          engine(stage, actor, h, forward)  drives wheels and beams
//   giant   legs longer than a man's: strides and feet are measured in the body's own units            contact  [half width, half length, strength] of the dark patch
// The table below is built at boot. Factions add theirs later with addLook, when their army is needed.
// ============================================================================
const H = HUMAN_SCALE;
export const LOOKS = {
  kettle:   { build: () => buildInfantry('kettle'), cap: 56, scale: H, style: 'blade' },
  nasal:    { build: () => buildInfantry('nasal'),  cap: 56, scale: H, style: 'blade' },
  great:    { build: () => buildInfantry('great'),  cap: 40, scale: H * 1.02, style: 'blade' },
  archer:   { build: buildArcher,   cap: 64, scale: H, style: 'bow' },
  mage:     { build: buildMage,     cap: 20, scale: H * 1.07, style: 'staff', mud: 0.6, accent: 0x9a5cff },
  skeleton: { build: buildSkeleton, cap: 64, scale: H * 0.99, style: 'blade', mud: 0.8 },
  brute:    { build: buildBrute,    cap: 40, scale: H * 1.16, style: 'maul' },
  crew:     { build: buildCrew,     cap: 60, scale: H, style: 'crew' },
  ogre:     { build: buildOgre,     cap: 4,  scale: 1, style: 'ogre', giant: true, detail: 0.42, mud: 0.8, mudHeight: 2.2 },
  ram:      { build: buildRam,      cap: 6,  scale: 1, style: 'engine', detail: 0.7, mud: 0.9, mudHeight: 1.6 },
  catapult: { build: buildCatapult, cap: 8,  scale: 1, style: 'engine', detail: 0.7, mud: 0.9, mudHeight: 1.6 },
  ladder:   { build: buildLadder,   cap: 12, scale: 1, style: 'engine', detail: 0.8, mud: 0 },
};
export const TYPE_LOOKS = { infantry: ['kettle', 'nasal', 'kettle', 'nasal', 'great'], archer: ['archer'], mage: ['mage'], skeleton: ['skeleton'], brute: ['brute'], ogre: ['ogre'], ram: ['ram'], catapult: ['catapult'] };
// linear cloth dyes per squad: madder, wine, rust, soot, weld-ochre
export const DYES = [[0.27, 0.030, 0.026], [0.150, 0.018, 0.030], [0.30, 0.085, 0.028], [0.23, 0.026, 0.022], [0.075, 0.066, 0.070], [0.30, 0.165, 0.040]];
export const MAGE_DYES = [[0.050, 0.030, 0.095], [0.085, 0.020, 0.060], [0.030, 0.040, 0.085]], BONE_DYES = [[0.10, 0.075, 0.055], [0.12, 0.030, 0.028], [0.055, 0.065, 0.075]];

// turns a built model { geometry, skeleton, tris } into a crowd and enters it in the roster
export function addLook(R, scene, name, L, m = L.build()) {
  const crowd = new Crowd({ name: 'enemy_' + name, geometry: m.geometry, skeleton: m.skeleton, capacity: L.cap, depthAlpha: L.alpha || ARMOR_DEPTH_ALPHA, castShadow: L.shadow !== false, makeMaterial: (layer) => createArmorMaterial(layer, { name: 'enemy_' + name, detail: L.detail || 1, mud: L.mud ?? 1, mudHeight: L.mudHeight || 0.72, accent: L.accent ?? 0xc9bd9a, layers: L.layers || [], base: L.base || {} }) });
  scene.add(crowd.mesh); const rig = L.style === 'engine' ? null : L.rig ? L.rig(m.skeleton) : new Rig(m.skeleton);
  return (R[name] = { name, crowd, rig, scale: L.scale, style: L.style, tris: m.tris, skeleton: m.skeleton, pose: L.pose || null, engine: L.engine || null, contact: L.contact, l: L.giant && rig ? rig.L.hip / 0.96 : 1, stride: (rig && rig.stride) || undefined, def: L });
}
export function buildRoster(scene) { const R = {}; for (const name in LOOKS) addLook(R, scene, name, LOOKS[name]); return R; }
