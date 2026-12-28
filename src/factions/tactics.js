import { LANES } from '@core/config.js';
import { LANE_IDS } from './wavebook.js';
// ============================================================================
// TACTICS — each army looks at the fortress in its own way: where it strikes (lanes, chosen when the scouts report), which stretch of wall a column goes for,
// and where the men held back are sent once something has given way.
// ============================================================================
const hyp = Math.hypot;
export function createTactics(game) {
  const W = game.world, end = {}; for (const id of LANE_IDS) { const p = LANES[id].points; end[id] = p[p.length - 1]; } const towers = () => game.defense.structures.filter((s) => s.alive && s.kind !== 'trap');
  const facing = (id) => { const side = LANES[id].side; return side === 'gate' ? W.walls.filter((w) => Math.abs(w.def.x) < 22 && w.def.z > 20) : W.walls.filter((w) => w.def.side === side); };
  // one lane as a commander sees it: wall 0 (open) .. 1 (whole), guns (how much shoots at whoever comes), men on the wall, cluster (towers standing close together)
  function read(id) {
    const [x, z] = end[id], S = towers(); let guns = 0, cluster = 0, wall = id === 'center' ? (W.gate.breached ? 0 : W.gate.hp / W.gate.maxHp) : 1, open = id === 'center' && W.gate.breached;
    for (const s of S) { const d = hyp(s.position.x - x, s.position.z - z); if (d < 62) guns += (0.6 + 0.4 * (s.level || 1)) * (1 - d / 80); if (d < 48) { let n = 0; for (const o of S) if (hyp(o.position.x - s.position.x, o.position.z - s.position.z) < 9) n++; cluster = Math.max(cluster, n); } }
    for (const w of facing(id)) { if (w.def.attackable === false) continue; if (w.breached) { open = true; wall = 0; } else wall = Math.min(wall, w.hp / w.maxHp); } let men = 0; for (const e of game.defenders.list) if (e.alive && hyp(e.position.x - x, e.position.z - z) < 40) men += e.kind === 'hero' ? 4 : 1; return { id, wall, guns, men, cluster, open };
  }
  const TASTE = {   // lower is better
    iron: (r) => r.guns * 0.55 + r.men * 0.06 + r.wall * 2.2 - (r.id === 'center' ? 0.9 : 0),
    undead: (r) => r.wall * 5 + r.guns * 0.2 - (r.open ? 3 : 0) - (r.id === 'center' ? 0.4 : 0),
    orc: (r) => r.wall * 2 + r.guns * 0.35 + r.men * 0.03,
    infernal: (r) => -r.cluster * 0.9 - r.guns * 0.15 + r.wall,
  };
  const T = {
    read,
    // the lanes of one night, best first
    lanes(f, rng) { const taste = TASTE[f] || TASTE.iron, all = LANE_IDS.map((id) => ({ id, s: taste(read(id)) + rng() * 1.1 + (id.startsWith('far') ? 0.5 : 0) })).sort((a, b) => a.s - b.s).map((o) => o.id); return { main: all[0], side: all[1], far: all[2], wide: all[3], all }; },
    // the reserve goes where the wall is open; the horde does not hold anything back
    redirect(g, f) { if (!g.opts || !g.opts.reserve || f === 'orc') return g.lane; let best = g.lane; if (!read(g.lane).open) for (const id of LANE_IDS) if (read(id).open) { best = id; break; } return best; },
    // which stretch of wall a column of this army attacks; null leaves it to the men (nearest and least crowded)
    target(sq, side) {
      const f = sq.faction; if (!f || side === 'gate' && !W.gate.breached && f !== 'undead') return null; const L = end[sq.lane] || end.center, from = sq.x === undefined ? L : [sq.x, sq.z], list = W.walls.filter((w) => !w.breached && w.def.attackable !== false && (w.def.side === side || (side === 'gate' && w.def.z > 20))); if (!list.length) return null;
      if (f === 'iron') { const F = (T.focus[side] ||= {}); if (F.w && !F.w.breached) return F.w; let b = null, bs = 1e9; for (const w of list) { let k = hyp(w.def.x - L[0], w.def.z - L[1]) * 0.12 + (w.hp / w.maxHp) * 7; for (const s of towers()) k += Math.max(0, 1 - hyp(s.position.x - w.def.x, s.position.z - w.def.z) / 26) * 1.3; if (k < bs) { bs = k; b = w; } } return (F.w = b); }
      if (f === 'undead') { let b = null, bs = 0.82; for (const w of list) { const k = w.hp / w.maxHp + hyp(w.def.x - from[0], w.def.z - from[1]) * 0.006; if (k < bs) { bs = k; b = w; } } return b; }
      if (f === 'infernal') { let b = null, bs = 1.4; for (const w of list) { let k = -hyp(w.def.x - L[0], w.def.z - L[1]) * 0.03; for (const s of towers()) k += Math.max(0, 1 - hyp(s.position.x - w.def.x, s.position.z - w.def.z) / 16); if (k > bs) { bs = k; b = w; } } return b; } return null;
    },
    focus: {}, reset() { T.focus = {}; },
  };
  return T;
}
