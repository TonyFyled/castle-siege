import * as THREE from 'three';
import { EV } from '@core/events.js';
import { GATE, KEEP, WALL } from '@core/config.js';
import { clamp } from '@core/utils.js';
// ============================================================================
// DAMAGE SYSTEM — the only code that changes hit points.
// applyDamage / applyArea / heal / setMaxHp, plus every structure event (stages, breaches, repairs, keep).
// ============================================================================

// How much of a target's armour each damage type has to fight through (1 = all of it).
const ARMOR_BITE = { pierce: 1, slash: 1, blunt: 0.85, fire: 0.45, frost: 0.15, lightning: 0.2, siege: 0.35, magic: 0.2, arcane: 0.2, holy: 0.25 };
// Masonry and oak shrug off arrows; siege weapons and the ogre do not care.
const MASONRY = { pierce: 0.35, slash: 0.35, blunt: 1, fire: 0.8, frost: 0.2, lightning: 0.4, siege: 1, magic: 1, arcane: 1, holy: 0.2 };
// The six classes every resistance and weakness is written in. info.cls overrides (a meteor is thrown by magic but burns).
export const CLASS_OF = { pierce: 'physical', slash: 'physical', blunt: 'physical', siege: 'physical', fire: 'fire', frost: 'frost', lightning: 'lightning', holy: 'holy', magic: 'arcane', arcane: 'arcane' };
const DEALT = { physical: 'damage.physical', fire: 'damage.fire', frost: 'damage.frost', lightning: 'damage.lightning', holy: 'damage.holy', arcane: 'damage.arcane' };
const TAKEN = { wall: 'wall.taken', gate: 'gate.taken', keep: 'keep.taken', tower: 'tower.taken', trap: 'trap.taken', worker: 'worker.taken', soldier: 'soldier.taken', hero: 'hero.taken', ally: 'ally.taken', cargo: 'cargo.taken' };
const _facKeys = new Map(), facKeys = (f) => { let k = _facKeys.get(f); if (!k) _facKeys.set(f, (k = { taken: `enemy.${f}.taken`, damage: `enemy.${f}.damage` })); return k; };
export const CLOSE_AT = 0.3;                       // a breach is passable until hp climbs back over this fraction
export const isStructure = (t) => t.kind === 'wall' || t.kind === 'gate' || t.kind === 'keep';
export const stageFor = (f) => (f <= 0 ? 3 : f < 0.35 ? 2 : f < 0.7 ? 1 : 0);

// 2D distance from (x,z) to the face of a wall segment (0 when inside its footprint)
export function wallDistance(w, x, z) {
  const d = w.def, ax = d.a.x, az = d.a.z, bx = d.b.x - ax, bz = d.b.z - az, L = bx * bx + bz * bz;
  const t = clamp(((x - ax) * bx + (z - az) * bz) / L), dx = x - ax - bx * t, dz = z - az - bz * t;
  return Math.max(0, Math.hypot(dx, dz) - d.thickness / 2);
}
const boxDistance = (x, z, cx, cz, hw, hd) => Math.hypot(Math.max(0, Math.abs(x - cx) - hw), Math.max(0, Math.abs(z - cz) - hd));
export const gateDistance = (x, z) => boxDistance(x, z, GATE.x, GATE.passageZ1 - 1, GATE.halfWidth, 1);
export const keepDistance = (x, z) => boxDistance(x, z, KEEP.x, KEEP.z, KEEP.half, KEEP.half);

export function createDamageSystem(game) {
  const { bus } = game, stack = []; let depth = 0;      // query scratch arrays, one per nesting level (deaths can trigger more area damage)
  const _info = {};
  const D = {
    totals: { dealt: 0, taken: 0 },
    applyDamage(t, amount, source, info = _info) {
      if (!t || !t.alive || !(amount > 0)) return 0;
      const type = info.type || 'blunt', cls = info.cls || CLASS_OF[type] || 'physical', M = game.mods; let a = amount;
      // research, relics, auras and events; then what the target itself resists or fears
      if (t.team === 'attacker') { a *= M.mul(DEALT[cls]) * M.mul('enemy.taken'); if (t.faction) a *= M.mul(facKeys(t.faction).taken); }
      else { if (source && source.team === 'attacker') { a *= M.mul('enemy.damage'); if (source.faction) a *= M.mul(facKeys(source.faction).damage); } a *= M.mul(TAKEN[t.kind] || 'worker.taken'); if (t.kind === 'wall' || t.kind === 'gate' || t.kind === 'keep' || t.kind === 'tower') a *= M.mul('structure.taken'); }
      if (game.auras.list.length) a *= game.auras.on(t, 'taken') * (source ? game.auras.on(source, 'damage') : 1);
      const mult = t.resist ? t.resist[cls] ?? 1 : 1; a *= mult;
      if (t.modifyDamage) { const m = t.modifyDamage(a, info, source); if (m !== undefined && m !== null) a = m; }
      if (isStructure(t)) a *= MASONRY[type] ?? 1; else { const arm = t.team === 'attacker' ? clamp(t.armor + M.add('enemy.armor'), 0, 0.95) : t.armor; if (arm) a *= 1 - arm * (ARMOR_BITE[type] ?? 1) * (1 - (info.pen || 0)); }
      if (!(a > 0)) return 0;
      a = Math.min(a, t.hp); t.hp -= a; if (t.hp < 1e-3) t.hp = 0;
      if (t.team === 'attacker') D.totals.dealt += a; else D.totals.taken += a;
      if (t.onDamage) t.onDamage(a, source, info);
      bus.emit(EV.DAMAGE, { target: t, amount: a, source, point: info.point || t.position, cls, mult, info });
      if (t.kind === 'keep') bus.emit(EV.KEEP_DAMAGED, { keep: t, frac: t.hp / t.maxHp });
      else if (t.kind === 'wall' || t.kind === 'gate') D.refreshStage(t);
      if (t.hp <= 0 && t.alive) {
        t.alive = false;
        if (t.kind === 'wall') { t.breached = true; bus.emit(EV.WALL_BREACH, { wall: t }); bus.emit(EV.NAV_DIRTY, {}); }
        else if (t.kind === 'gate') { t.breached = true; bus.emit(EV.GATE_BREACH, { gate: t }); bus.emit(EV.NAV_DIRTY, {}); }
        else if (t.kind === 'keep') { t.stage = 3; bus.emit(EV.KEEP_DESTROYED, { keep: t }); }
        if (t.onDeath) t.onDeath(source, info);
      }
      return a;
    },
    // Recomputes the visual stage from hp; a breached segment stays at stage 3 until it is closed again.
    refreshStage(t) {
      const s = t.breached ? 3 : stageFor(t.hp / t.maxHp); if (s === t.stage) return; const prev = t.stage; t.stage = s;
      if (t.onStage) t.onStage(s, prev);
      if (t.kind === 'wall') bus.emit(EV.WALL_STAGE, { wall: t, stage: s, prev });
    },
    // Hurts everything of `team` around a point. Distance is measured to the target's surface, so big things are not cheated by their centre.
    applyArea(p, radius, amount, source, { team = 'attacker', type = 'blunt', cls, falloff = 0.6, exclude = null, structures = 1, onHit = null } = {}) {
      let n = 0; const info = { type, cls, point: p, area: true };
      const hit = (t, d) => { if (t === exclude || !t.alive || d > radius) return; const v = amount * (1 - falloff * clamp(d / radius)); if (D.applyDamage(t, v, source, info) > 0) { n++; if (onHit) onHit(t, d); } };
      if (team === 'attacker') {
        const tmp = stack[depth] || (stack[depth] = []); depth++; tmp.length = 0;
        const found = game.enemies.queryRadius(p.x, p.z, radius + 3.2, tmp) || tmp;
        for (let i = 0; i < found.length; i++) { const e = found[i]; if (e.position.y - p.y > radius || p.y - e.position.y > radius + e.height) continue; hit(e, Math.max(0, Math.hypot(e.position.x - p.x, e.position.z - p.z) - e.radius)); }
        tmp.length = 0; depth--;
      } else {
        const W = game.world, top = W.gate.position.y + WALL.height + WALL.parapet + radius;
        if (structures > 0) {
          const full = amount; amount = full * structures;
          if (p.y < top) { for (const w of W.walls) hit(w, wallDistance(w, p.x, p.z)); hit(W.gate, gateDistance(p.x, p.z)); }
          hit(W.keep, keepDistance(p.x, p.z)); amount = full;
        }
        const S = game.defense.structures; for (let i = S.length - 1; i >= 0; i--) { const s = S[i]; if (s) hit(s, Math.max(0, Math.hypot(s.position.x - p.x, s.position.z - p.z) - s.radius * 0.8)); }
        for (const c of game.defense.crews) if (c.members) for (const m of c.members) hit(m, Math.hypot(m.position.x - p.x, m.position.z - p.z));
        const tmp = stack[depth] || (stack[depth] = []); depth++; game.defenders.query(p.x, p.z, radius + 1.5, tmp);
        for (let i = 0; i < tmp.length; i++) { const e = tmp[i]; if (e.position.y - p.y > radius || p.y - e.position.y > radius + (e.height || 2)) continue; hit(e, Math.max(0, Math.hypot(e.position.x - p.x, e.position.z - p.z) - (e.radius || 0.5))); }
        tmp.length = 0; depth--;
      }
      return n;
    },
    // Repairs structures (even breached ones) and living entities. Returns hp actually restored.
    heal(t, amount) {
      if (!t || !(amount > 0) || (!t.alive && t.kind !== 'wall' && t.kind !== 'gate')) return 0;
      const before = t.hp; t.hp = Math.min(t.maxHp, t.hp + amount); const got = t.hp - before; if (got <= 0) return 0;
      if (t.breached && t.hp >= t.maxHp * CLOSE_AT) {
        t.breached = false; t.alive = true; D.refreshStage(t);
        bus.emit(t.kind === 'gate' ? EV.GATE_REPAIRED : EV.WALL_REPAIRED, t.kind === 'gate' ? { gate: t } : { wall: t }); bus.emit(EV.NAV_DIRTY, {});
      } else if (t.kind === 'wall' || t.kind === 'gate') D.refreshStage(t);
      if (t.onHeal) t.onHeal(got);
      return got;
    },
    setMaxHp(t, max) { const f = t.hp / t.maxHp; t.maxHp = max; t.hp = Math.min(max, f * max); },
    reset() { D.totals.dealt = D.totals.taken = 0; depth = 0; },
  };
  return D;
}
export const aimPoint = (t, out) => { if (t.aimPoint) { const r = t.aimPoint(out); return r && r.isVector3 ? out.copy(r) : out; } return out.set(t.position.x, t.position.y + (t.height || 2) * 0.6, t.position.z); };
export const V3 = THREE.Vector3;
