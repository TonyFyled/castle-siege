import { IRON_LOOKS } from './iron.js';
import { UNDEAD_LOOKS } from './undead.js';
import { ORC_LOOKS } from './orc.js';
import { INFERNAL_LOOKS } from './infernal.js';
import { factionLayer, leaderLayer } from './layer.js';
// ============================================================================
// Which bodies belong to which army, in the order they are built. Every entry goes to the enemy system as a look (enemies/roster.js);
// the bodies are modelled in a background job days before the army marches, or on the spot if something calls for them earlier.
// ============================================================================
const ACCENT = { iron: 0x8f949e, undead: 0x3df0a0, orc: 0xc98a45, infernal: 0xff7a2a };
// commanders are lit from within at night, in a colour that is not the player's
const LEADER = { general: 0xc9d2e4, lichking: 0x5cf0b4, warchief: 0xffb060, overlord: 0xff6a24 };
export const BY_FACTION = { iron: IRON_LOOKS, undead: UNDEAD_LOOKS, orc: ORC_LOOKS, infernal: INFERNAL_LOOKS };
export const LOOK_BOOK = {};
for (const f in BY_FACTION) for (const k in BY_FACTION[f]) { const L = BY_FACTION[f][k]; LOOK_BOOK[k] = { style: 'own', giant: L.style !== 'engine', accent: ACCENT[f], ...L, layers: LEADER[k] ? [factionLayer(), leaderLayer(LEADER[k])] : [factionLayer()] }; }
export const lookNames = (f) => Object.keys(BY_FACTION[f] || {});
