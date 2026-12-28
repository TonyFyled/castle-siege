import * as THREE from 'three';
import { BANNERS } from './charters.js';
// ============================================================================
// HERALDRY — the chosen colours, worn by the castle: every banner, pennant and awning that was dyed in the old red is dyed again.
// The world keeps its cloth in a few merged meshes; only the vertices of castle cloth are rewritten, relative to the dye they were made with,
// so folds, dirt and shading stay. The enemy's cloth has other colours and is left alone.
// ============================================================================
const CLOTH = 5, BANNER = 14, OLD = new THREE.Color(0xa32018), NEAR = 78;
export const bannerById = (id) => BANNERS.find((b) => b.id === id) || BANNERS[0];

export function createHeraldry(game, chosen) {
  const known = new WeakMap(); let worn = null;
  function find(geo) {                                 // vertices dyed in the old red, with their brightness relative to it
    let k = known.get(geo); if (k) return k; const S = geo.attributes.aSt, C = geo.attributes.color, P = geo.attributes.position, at = [], tone = [];
    for (let i = 0; i < S.count; i++) { const l = Math.round(S.getX(i)); if (l !== CLOTH && l !== BANNER) continue; const r = C.getX(i) / OLD.r, g = C.getY(i) / OLD.g, b = C.getZ(i) / OLD.b; if (r < 0.25 || Math.abs(g / r - 1) > 0.12 || Math.abs(b / r - 1) > 0.12 || Math.hypot(P.getX(i), P.getZ(i)) > NEAR) continue; at.push(i); tone.push(r); }
    k = { at, tone }; known.set(geo, k); return k;
  }
  function paint(cloth) { let n = 0; game.scene.traverse((o) => { const g = o.isMesh && o.geometry; if (!g || !g.attributes.aSt || !g.attributes.color) return; const { at, tone } = find(g); if (!at.length) return; const C = g.attributes.color; for (let j = 0; j < at.length; j++) C.setXYZ(at[j], cloth.r * tone[j], cloth.g * tone[j], cloth.b * tone[j]); C.needsUpdate = true; n += at.length; }); return n; }
  const H = {
    get id() { return bannerById(chosen()).id; }, get name() { return bannerById(chosen()).name; }, get cloth() { return bannerById(chosen()).cloth; }, get trim() { return bannerById(chosen()).trim; },
    // force = the world rebuilt its meshes and lost the dye
    apply(force = false) { const b = bannerById(chosen()); if (!force && (worn === b.id || (worn === null && b.id === BANNERS[0].id))) return 0; worn = b.id; return paint(new THREE.Color(b.cloth)); },
  };
  return H;
}
