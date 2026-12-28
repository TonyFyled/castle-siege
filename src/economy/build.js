import * as THREE from 'three';
import { STRUCTURES, SPELLS, LANES } from '@core/config.js';
import { EV } from '@core/events.js';
import { distToPolyline } from '@core/utils.js';
import { createOverlays, TONE } from './overlays.js';
// ============================================================================
// BUILD CONTROLLER — everything the left mouse button does on the battlefield:
// placing structures, aiming spells, selecting things, and the lane inspection overlay.
// ============================================================================
const STEP_YAW = Math.PI / 12, CLICK_SLOP = 6;

const CHANT = 1;   // s: a shorter wait than this is a tower finishing another spell
export function createBuild(game) {
  let held = null;
  const { bus, canvas, camera } = game; const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), hit = new THREE.Vector3();
  const tools = []; let dragging = null, lastClick = { t: -1e9, x: 0, y: 0 };
  const ctx = { button: 0, shift: false, ctrl: false, alt: false, double: false, x: 0, y: 0, x0: 0, y0: 0, ground() { const p = new THREE.Vector3(); return build.groundUnderCursor(p) ? p : null; }, entity: () => build.pickUnderCursor() };
  const fill = (e, d) => { ctx.button = d ? d.b : e.button; ctx.shift = e.shiftKey; ctx.ctrl = e.ctrlKey || e.metaKey; ctx.alt = e.altKey; ctx.x = e.clientX; ctx.y = e.clientY; ctx.x0 = d ? d.x : e.clientX; ctx.y0 = d ? d.y : e.clientY; return ctx; };
  const ask = (m) => { for (const t of tools) if (t[m] && t[m](ctx)) return t; return null; };
  const cursor = { x: 0, y: 0, inside: false, moved: false, shift: false }; let O = null, ghost = null, ghosts = {}, manualYaw = false, checkT = 0, hoverT = 0, down = null, lastChecked = { x: 1e9, z: 1e9 };

  const build = {
    placing: null, targeting: null, selected: null, lanesShown: false, valid: false, reason: '', yaw: 0, point: new THREE.Vector3(), hasPoint: false, cursor,
    get overlays() { return O; },
    // structures taught by research stay off the shelf until they are known
    known: (type) => !STRUCTURES[type].research || !!game.mods.flag('structure.' + type),
    // may this type be built right now?
    allowed(type) {
      const d = STRUCTURES[type], s = game.state; if (!s.playing) return { ok: false, reason: 'The siege has not begun' }; if (!build.known(type)) return { ok: false, reason: game.progress?.unlockHint?.('structure', type) || `Your scholars have not learned to build the ${d.name}` };
      if (d.category === 'tower' && !s.building) return { ok: false, reason: 'Towers are raised by daylight. Tonight you can still set spikes and hire crews.' };
      if (type === 'repair' && game.defense.crews.length >= (d.max || 6)) return { ok: false, reason: `All ${d.max || 6} crews are already in your pay` };
      return { ok: true };
    },
    begin(type) {
      if (!STRUCTURES[type]) return false; if (build.placing === type) { build.cancel(); return false; }
      const a = build.allowed(type), d = STRUCTURES[type]; if (!a.ok) return game.economy.refuse(a.reason);
      const cost = game.economy.structCost(type); if (!game.economy.canAfford(cost)) return game.economy.refuse(`${d.name} costs ${cost} gold. You are ${game.economy.lacking(cost)} short.`);
      if (type === 'repair') return build.hire();
      build.cancel(); build.select(null); build.placing = type; manualYaw = false; build.hasPoint = false; lastChecked.x = 1e9;
      ghost = ghosts[type] || (ghosts[type] = game.defense.createGhost(type)); ghost.visible = false; game.scene.add(ghost); game.audio?.play('uiClick', null); canvas.classList.add('placing'); return true;
    },
    hire() {
      const cost = game.economy.structCost('repair'); if (!game.economy.spend(cost, 'repair')) return false;
      const c = game.defense.place('repair', { x: 0, z: 8 }, 0); if (!c) { game.economy.addGold(cost, 'sell'); return false; }
      game.audio?.play('coin', null); bus.emit(EV.TOAST, { text: 'A repair crew takes your coin and your orders.', tone: 'gold' }); return c;
    },
    cancel() {
      if (ghost) { game.scene.remove(ghost); ghost = null; } const was = build.placing || build.targeting; build.placing = null; build.targeting = null; build.reason = ''; canvas.classList.remove('placing');
      if (O) { O.reticle.hide(); if (!build.selected) O.range.hide(); else showSelection(build.selected); } return !!was;
    },
    rotate(dir) { if (!build.placing) return; manualYaw = true; build.yaw += dir * STEP_YAW; if (ghost) ghost.rotation.y = build.yaw; },
    confirm(keep = false) {
      const type = build.placing; if (!type || !build.hasPoint) return null; validate(true); if (!build.valid) { game.economy.refuse(build.reason); return null; }
      const s = build.buy(type, build.point.x, build.point.z, build.yaw); if (!s) return null;
      if (keep && game.economy.canAfford(game.economy.structCost(type))) { manualYaw = false; lastChecked.x = 1e9; } else { build.cancel(); } return s;
    },
    buy(type, x, z, yaw = 0) {
      if (type === 'repair') return build.hire(); const cost = game.economy.structCost(type); if (!build.allowed(type).ok || !game.defense.canPlace(type, x, z).ok || !game.economy.spend(cost, type)) return null;
      const s = game.defense.place(type, { x, z }, yaw); if (!s) { game.economy.addGold(cost, 'sell'); return null; }
      if (game.audio) { game.audio.play('build', s.position); game.audio.play('coin', null, { volume: 0.5 }); } return s;
    },
    // ---- spells
    mageRising: () => game.defense.structures.some((s) => s.type === 'mage' && s.alive && s.build < 1),
    aim(name) {
      const S = SPELLS[name], st = game.defense.spellStatus(name); if (build.targeting === name) { build.cancel(); return false; }
      if (!game.state.playing) return false;
      if (!st.available) return build.mageRising() ? game.economy.refuse('Your Mage Tower is still going up.', 'info') : game.economy.refuse('Only a Mage Tower can channel this. Raise one by day.');
      if (!st.ready && st.remaining > CHANT) return game.economy.refuse(`${S.name} returns in ${Math.ceil(st.remaining)} s.`, 'info');
      if (!S.targeted) return build.cast(name, null); build.cancel(); build.targeting = name; canvas.classList.add('placing'); game.audio?.play('uiClick', null); return true;
    },
    // an order given while the mages are mid-chant is held for a moment instead of being refused
    cast(name, p) {
      const st = game.defense.spellStatus(name);
      if (st.available && !st.ready && st.remaining <= CHANT) { held = { name, p: p ? p.clone() : null, t: 3 }; return true; }
      const ok = game.defense.castSpell(name, p, { manual: true }); if (!ok) game.economy.refuse(name === 'lightning' ? 'No foe within reach of your mage towers.' : 'Beyond the reach of your mage towers.'); return ok;
    },
    get held() { return held; },
    oil() { const st = game.defense.oilStatus(); if (!(st.level > 0)) return game.economy.refuse('No cauldrons yet. Buy Boiling Oil in the castle ledger.'); if (st.pouring) return game.economy.refuse('The oil is already falling.', 'info'); if (!st.ready) return game.economy.refuse(`The oil is heating. ${Math.ceil(st.remaining)} s.`, 'info'); const ok = game.defense.pourOil(); if (!ok) game.economy.refuse('Nobody stands beneath the gate.', 'info'); return ok; },
    // ---- selection
    select(e) {
      if (e === build.selected) return; if (e && !e.alive && e.kind !== 'wall' && e.kind !== 'gate' && e.kind !== 'keep') e = null;
      build.selected = e || null; if (e) showSelection(e); else if (O) { O.select.hide(); if (!build.placing) O.range.hide(); } bus.emit(EV.SELECT, { entity: build.selected });
    },
    refreshSelection() { if (build.selected && O) showSelection(build.selected); },
    toggleLanes(v = !build.lanesShown) {
      build.lanesShown = v; if (!O) return; const w = game.state.phase === 'night' || game.state.phase === 'dusk' ? game.waves.wave : game.waves.wave + 1, used = game.waves.composition(Math.max(1, w)).lanes;
      for (const id in O.lanes) { if (v && used.includes(id)) O.lanes[id].show(); else O.lanes[id].hide(); } if (game.ui.onLanes) game.ui.onLanes(v, w);
    },
    // ground point under the cursor (or null)
    groundUnderCursor(out) { ray.setFromCamera(mouse, camera); return game.world.raycastGround(ray.ray, out); },
    pickUnderCursor() {
      camera.updateMatrixWorld(); ray.setFromCamera(mouse, camera); const o = ray.ray.origin, m = game.defenders.pick(ray.ray); let a = game.defense.pick(ray.ray); const b = game.enemies.pick(ray.ray);
      // people win over the masonry they stand on or in front of
      const near = m && b ? (o.distanceToSquared(m.position) < o.distanceToSquared(b.position) ? m : b) : m || b; if (!a || !near) return a || near || null; if (near === m && (a.kind === 'wall' || a.kind === 'gate' || a.kind === 'keep')) return m;
      return o.distanceToSquared(a.position) < o.distanceToSquared(near.position) ? a : near;
    },
    setCursor(cx, cy) { const r = canvas.getBoundingClientRect(); cursor.x = cx; cursor.y = cy; mouse.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); cursor.moved = true; cursor.inside = true; },
    // ---- tools: other systems that use the mouse on the battlefield (the army's selection and orders, a rally point ...)
    // addTool({priority, click(c), dragStart(c), drag(c), dragEnd(c), cancel()}) — return true from click/dragStart to keep the event.
    // c = {button 0|2, shift, ctrl, alt, double, x, y, x0, y0 (px), ground() -> Vector3|null, entity() -> whatever is under the cursor}. Highest priority first.
    // LMB drags exist only for tools (marquee, formation line). Tools are not asked while something is being placed or aimed.
    addTool(t) { tools.push(t); tools.sort((p, q) => (q.priority || 0) - (p.priority || 0)); return t; },
    click(shift) {
      if (build.placing) { track(); build.confirm(shift); return; }
      if (build.targeting) { const n = build.targeting; if (!build.groundUnderCursor(hit)) return; if (build.cast(n, hit.clone())) build.cancel(); return; }
      if (!game.state.playing) return; const e = build.pickUnderCursor(); if (e && e !== build.selected) game.audio?.play('uiClick', null, { volume: 0.6 }); build.select(e);
    },
    postInit() {
      O = createOverlays(game);
      canvas.addEventListener('pointermove', (e) => { build.setCursor(e.clientX, e.clientY); cursor.shift = e.shiftKey; });
      addEventListener('pointermove', (e) => { const d = down; if (!d || d.b !== 0) return; if (dragging) { build.setCursor(e.clientX, e.clientY); dragging.drag?.(fill(e, d)); return; } if (d.asked || build.placing || build.targeting || !game.state.playing || Math.hypot(e.clientX - d.x, e.clientY - d.y) <= CLICK_SLOP) return; d.asked = true; fill(e, d); dragging = ask('dragStart'); });
      const dropDrag = () => { if (dragging) { dragging.cancel?.(); dragging = null; } down = null; }; addEventListener('pointercancel', dropDrag); addEventListener('blur', dropDrag);
      canvas.addEventListener('pointerleave', () => { cursor.inside = false; });
      canvas.addEventListener('pointerdown', (e) => { build.setCursor(e.clientX, e.clientY); down = { b: e.button, x: e.clientX, y: e.clientY, t: performance.now() }; });
      addEventListener('pointerup', (e) => {
        const d = down; down = null; if (dragging) { const t = dragging; dragging = null; t.dragEnd?.(fill(e, d)); return; } if (!d || d.b !== e.button || e.target !== canvas || Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_SLOP) return;
        if (game.ui.blocking && game.ui.blocking()) return; if (e.button === 0) {
          fill(e, d); const now = performance.now(); ctx.double = now - lastClick.t < 320 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 8; lastClick = { t: ctx.double ? -1e9 : now, x: e.clientX, y: e.clientY };
          if (!build.placing && !build.targeting && game.state.playing && ask('click')) return; build.click(e.shiftKey);
        } else if (e.button === 2 && performance.now() - d.t < 350) { if (build.cancel()) return; fill(e, d); ctx.double = false; if (game.state.playing && ask('click')) return; build.select(null); }
      });
      // Shift + wheel turns the ghost instead of zooming; browsers may report it on either axis
      addEventListener('wheel', (e) => { if (!build.placing || !e.shiftKey || e.target !== canvas) return; e.preventDefault(); e.stopImmediatePropagation(); build.rotate((e.deltaY || e.deltaX) > 0 ? 1 : -1); }, { capture: true, passive: false });
      bus.on(EV.STATE, ({ to }) => {
        if (to === 'night' && build.placing && !build.allowed(build.placing).ok) { build.cancel(); bus.emit(EV.TOAST, { text: 'Night falls. The scaffolds come down.', tone: 'warn' }); }
        if (to === 'night' || to === 'menu' || to === 'gameover') { if (build.lanesShown) build.toggleLanes(false); } else if (build.lanesShown) build.toggleLanes(true);
        if (to === 'gameover' || to === 'menu') { build.cancel(); build.select(null); }
      });
      const drop = ({ structure }) => { if (structure === build.selected) build.select(null); }; bus.on(EV.STRUCT_DESTROYED, drop); bus.on(EV.STRUCT_SOLD, drop);
      bus.on(EV.STRUCT_UPGRADED, ({ structure }) => { if (structure === build.selected) showSelection(structure); }); bus.on(EV.ENEMY_KILLED, ({ enemy }) => { if (enemy === build.selected) build.select(null); });
    },
    update(dt, rdt) {
      if (held) { const o = held, st = game.defense.spellStatus(o.name); o.t -= dt; if (!st.available || o.t <= 0) held = null; else if (st.ready) { held = null; build.cast(o.name, o.p); } }
      if (!O) return; O.update(rdt); checkT -= rdt;
      if (build.placing) track(); else if (build.targeting) { if (build.groundUnderCursor(hit)) { build.hasPoint = true; build.point.copy(hit); O.setReticle(build.targeting, hit.x, hit.z, SPELLS[build.targeting].radius); } }
      const s = build.selected; if (s) { if (!s.alive && (s.kind === 'enemy' || s.kind === 'siege' || s.kind === 'boss' || s.kind === 'tower' || s.kind === 'trap' || s.kind === 'worker' || s.kind === 'soldier' || s.kind === 'hero' || s.kind === 'ally')) build.select(null); else if (s.velocity || s.kind === 'worker') O.select.u.uC.value.set(s.position.x, s.position.z); }
      if (cursor.moved && !build.placing && !build.targeting && (hoverT -= rdt) <= 0) { hoverT = 0.09; cursor.moved = false; const over = game.state.playing && !(game.ui.blocking && game.ui.blocking()) && !!build.pickUnderCursor(); canvas.style.cursor = over ? 'pointer' : ''; }
    },
    reset() { held = null; dragging = null; down = null; build.cancel(); build.select(null); build.lanesShown = false; canvas.style.cursor = ''; if (O) O.reset(); },
  };
  // spikes lie across the road, towers face away from the keep
  function autoYaw(type, x, z) {
    if (STRUCTURES[type].category !== 'trap') return Math.round(Math.atan2(x, z + 6) / STEP_YAW) * STEP_YAW;
    let best = 1e9, y = 0; for (const id in LANES) { const P = LANES[id].points, r = distToPolyline(x, z, P); if (r.d < best) { best = r.d; const a = P[r.seg], b = P[r.seg + 1]; y = Math.atan2(a[0] - b[0], a[1] - b[1]); } } return y;
  }
  function track() {
    if (cursor.inside && build.groundUnderCursor(hit)) { build.hasPoint = true; build.point.copy(hit); } if (!build.hasPoint) return;
    if (!manualYaw) build.yaw = autoYaw(build.placing, build.point.x, build.point.z); ghost.visible = true; ghost.position.copy(build.point); ghost.rotation.y = build.yaw; validate(false);
  }
  function validate(force) {
    const p = build.point; if (!force && checkT > 0 && Math.hypot(p.x - lastChecked.x, p.z - lastChecked.z) < 0.05) return; checkT = 0.25; lastChecked.x = p.x; lastChecked.z = p.z;
    const d = STRUCTURES[build.placing], c = game.defense.canPlace(build.placing, p.x, p.z); build.valid = c.ok; build.reason = c.ok ? '' : c.reason || 'No room here';
    const cost = game.economy.structCost(build.placing); if (c.ok && !game.economy.canAfford(cost)) { build.valid = false; build.reason = `${game.economy.lacking(cost)} gold short`; } if (ghost.setValid) ghost.setValid(build.valid);
    const r = d.tracks && d.tracks.range ? d.tracks.range.values[0] * game.mods.mul('tower.range') * game.mods.mul(`tower.${build.placing}.range`) : d.radius + 0.4; O.setRange(p.x, p.z, r, build.valid ? TONE.ok : TONE.bad);
  }
  function showSelection(e) {
    if (!O) return; const u = O.select.u, foe = e.team === 'attacker'; u.uColor.value.copy(foe ? TONE.foe : TONE.ok); u.uC.value.set(e.position.x, e.position.z); u.uYaw.value = 0; u.uBox.value = 0; u.uPad.value = 1.3;
    if (e.kind === 'wall') { u.uBox.value = 1; u.uYaw.value = e.def.yaw; u.uHalf.value.set(e.def.length / 2 + 0.3, e.def.thickness / 2 + 1.0); u.uC.value.set(e.def.x, e.def.z); }
    else if (e.kind === 'gate') { u.uBox.value = 1; u.uHalf.value.set(4.6, 1.6); }
    else if (e.kind === 'keep') { u.uBox.value = 1; u.uHalf.value.set(12, 12); }
    else { const r = (e.radius || 0.8) + (foe ? 0.35 : 0.7); u.uHalf.value.set(r, r); }
    O.select.show(); const r = e.kind === 'tower' ? game.defense.range(e) : 0; if (r > 0) O.setRange(e.position.x, e.position.z, r, TONE.ok); else if (!build.placing) O.range.hide();
  }
  return build;
}
