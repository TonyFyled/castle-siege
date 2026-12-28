import * as THREE from 'three';
import { STRUCTURES, SPELLS } from '@core/config.js';
import { EV } from '@core/events.js';
import { killReward } from '@core/config.js';
import { h, txt, html, cls, button, num } from './dom.js';
import { icon, foeIcon } from './icons.js';
import { nameOf } from './panel.js';
// ============================================================================
// WORLD-ANCHORED UI — ghost plate, lane pennants, wall alarms and gold floats. All pooled; only transforms change per frame.
// ============================================================================
const v = new THREE.Vector3(), ALARMS = 4, FLOATS = 14;
export function createMarkers(game, root, ui) {
  const layer = h('div', { class: 'markers' }); root.append(layer); const W = () => innerWidth, H = () => innerHeight;
  const project = (p, up = 0) => { v.set(p.x, p.y + up, p.z).project(game.camera); return v.z < 1 && v.z > -1; };
  const place = (el, x, y) => { const s = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (el._p !== s) { el._p = s; el.style.transform = s; } };
  // ---- ghost plate
  const gName = h('b'), gCost = h('span', { class: 'gc' }), gWhy = h('p'), gKeys = h('div', { class: 'gk' }), plate = h('div', { class: 'ghostplate' }, h('div', null, gName, gCost), gWhy, gKeys); layer.append(plate);
  const PLACE_KEYS = '<span><kbd>Click</kbd>Place</span><span><kbd>[</kbd><kbd>]</kbd>Turn</span><span><kbd>Shift</kbd>Place more</span><span><kbd>Esc</kbd>Cancel</span>', AIM_KEYS = '<span><kbd>Click</kbd>Cast</span><span><kbd>Esc</kbd>Cancel</span>';
  // ---- lane pennants
  const pennants = {}; for (const id of ['center', 'left', 'right', 'farLeft', 'farRight']) { const el = h('div', { class: 'pennant' }); layer.append(el); pennants[id] = { el, on: false, i: -1 }; }
  // ---- alarms
  const alarms = Array.from({ length: ALARMS }, () => { const o = { target: null, t: 0, hard: false }; o.el = button('alarm', 'Look at the wall under attack', '<i class="dir"></i><span class="as"></span><b></b>', () => { if (o.target) { ui.focus(o.target.position, 60); game.build.select(o.target); o.t = Math.min(o.t, 1); } }); o.dir = o.el.querySelector('.dir'); o.ic = o.el.querySelector('.as'); o.tx = o.el.querySelector('b'); layer.append(o.el); return o; });
  const last = new Map(), soak = new Map();
  // Alarms never lie on a plate of the HUD nor on each other: the boxes of all plates are measured four times a second, and only while an alarm is up.
  const PLATES = '.clock,.under>*,.tr,.rstack>:not(.slot),.slot>*,.map,.plate.realm,.plate.shelf'; let boxes = [], boxT = 0; const taken = [];
  function measure() { boxes = []; for (const e of root.querySelectorAll(PLATES)) { const r = e.getBoundingClientRect(); if (r.width > 20 && r.height > 8 && r.height < H() * 0.7 && getComputedStyle(e).visibility !== 'hidden') boxes.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 6]); } for (const a of alarms) if (a.target) { a.w = a.el.offsetWidth; a.em = a.ic.offsetWidth / 2.5; } }
  const spot = { x: 0, y: 0, flip: false };
  function clear(a, x, y) {
    const em = a.em || 14, w = a.w || 120, up = em * 1.25, down = em * 1.35, X0 = 8, X1 = W() - 8, Y0 = 60, Y1 = H() - 120; const flip = (spot.flip = x - em * 1.4 + w > X1), lx = flip ? w - em * 1.1 : em * 1.4, rx = flip ? em * 1.1 : w - em * 1.4;
    const free = (p, q) => { for (const L of [boxes, taken]) for (const b of L) if (p - lx < b[2] && p + rx > b[0] && q - up < b[3] && q + down > b[1]) return false; return true; };
    if (!free(x, y)) {                                                                    // the nearest free spot: straight up, down or aside first, then any corner between plates
      const xs = [x], ys = [y]; for (const L of [boxes, taken]) for (const b of L) { for (const p of [b[0] - rx - 1, b[2] + lx + 1]) if (p - lx >= X0 && p + rx <= X1) xs.push(p); for (const q of [b[1] - down - 1, b[3] + up + 1]) if (q - up >= Y0 && q + down <= Y1) ys.push(q); }
      let bx = x, by = y, bd = Infinity; const test = (p, q) => { const d = (p - x) ** 2 + (q - y) ** 2; if (d < bd && free(p, q)) { bd = d; bx = p; by = q; } }; for (const p of xs) test(p, y); for (const q of ys) test(x, q); if (bd === Infinity) for (const p of xs) for (const q of ys) test(p, q); x = bx; y = by;
    }
    taken.push([x - lx - 4, y - up - 4, x + rx + 4, y + down + 4]); spot.x = x; spot.y = y; spot.dx = flip ? em * 2.5 - w : 0; return spot;
  }
  function alarm(t, text, hard) {
    let a = alarms.find((q) => q.target === t) || alarms.find((q) => q.target && q.text === text) || alarms.find((q) => !q.target) || (hard && alarms.reduce((m, q) => (q.t < m.t ? q : m))); if (!a) return; if (a.target === t && a.hard && !hard) return;
    a.target = t; a.text = text; a.hard = hard; a.t = hard ? 9 : 5; txt(a.tx, text); html(a.ic, icon(t.kind === 'tower' ? t.type : t.kind)); cls(a.el, 'hard', hard); a.el.classList.add('on'); boxT = 0; a.el.setAttribute('aria-label', `${text}. Look`);
  }
  // ---- gold floats
  const floats = Array.from({ length: FLOATS }, () => { const el = h('div', { class: 'goldfloat' }); layer.append(el); return { el, t: 0, p: new THREE.Vector3() }; }); let fi = 0, fgap = 0, laneT = 0;
  // ---- combat words: "Weak", "Resists", damage of a hero's blow ... a fixed pool, oldest reused first
  const WORDS = 26, words = Array.from({ length: WORDS }, () => { const el = h('div', { class: 'cword' }); layer.append(el); return { el, t: 0, dur: 1, p: new THREE.Vector3() }; }); let wi = 0, wgap = 0; const told = new WeakMap();
  function word(p, text, tone = '', dur = 0.9) { const w = words[wi++ % WORDS]; w.p.copy(p); w.p.x += (Math.random() - 0.5) * 0.7; w.t = w.dur = dur; txt(w.el, text); w.el.className = 'cword on ' + tone; w.el.style.opacity = '1'; }
  const { bus } = game;
  bus.on(EV.DAMAGE, ({ target: t, mult: m, cls: c }) => { if (!m || t.team !== 'attacker' || (m > 0.8 && m < 1.2) || wgap > 0 || !t.alive) return; const now = game.time; if (now - (told.get(t) ?? -9) < 1.4 || t.position.distanceToSquared(game.camera.position) > 12000) return; told.set(t, now); wgap = 0.09; v.copy(t.position); v.y += (t.height || 2) + 0.5; word(v.clone(), m > 1 ? 'Weak' : m <= 0.05 ? 'Immune' : 'Resists', (m > 1 ? 'weak ' : 'resist ') + (c || '')); });
  bus.on(EV.ENEMY_KILLED, ({ enemy }) => { if (fgap > 0 && !enemy.boss) return; if (game.waves.isPurged(enemy) || !game.state.playing) return; fgap = 0.07; const f = floats[fi++ % FLOATS]; f.p.copy(enemy.position); f.p.y += enemy.height; f.t = 1.1; txt(f.el, `+${num(Math.max(1, killReward(enemy.def.gold, game.waves.wave) * game.mods.mul('gold.kill') * game.mods.mul('gold.gain')))}`); f.el.classList.add('on'); });
  bus.on(EV.DAMAGE, ({ target: t, amount }) => { const k = t.kind; if (k !== 'wall' && k !== 'gate' && k !== 'keep') return; const s = (soak.get(t) || 0) + amount; soak.set(t, s); if (s < t.maxHp * 0.035) return; soak.set(t, 0); const now = game.realTime; if (now - (last.get(t) ?? -99) < 11) return; last.set(t, now); alarm(t, k === 'keep' ? 'The keep is struck' : `${nameOf(t)} attacked`, k === 'keep'); });
  bus.on(EV.WALL_BREACH, ({ wall }) => { alarm(wall, `${nameOf(wall)} breached`, true); ui.toast(`The ${nameOf(wall).toLowerCase()} is breached.`, 'danger'); }); bus.on(EV.GATE_BREACH, ({ gate }) => { alarm(gate, 'The gate is down', true); ui.toast('The gate is down. They are in the courtyard.', 'danger'); });
  bus.on(EV.WALL_REPAIRED, ({ wall }) => ui.toast(`The ${nameOf(wall).toLowerCase()} stands again.`, 'info')); bus.on(EV.GATE_REPAIRED, () => ui.toast('The gate is hung again.', 'info'));
  const O = {
    word,
    setLanes(on, wave) { const p = on ? game.waves.preview(Math.max(1, wave)) : null; for (const id in pennants) { const q = pennants[id], l = p && p.lanes.find((x) => x.id === id); q.on = !!l; cls(q.el, 'on', q.on); if (l) html(q.el, `<b>${l.name}</b><span>${l.types.map((t) => `<i>${foeIcon(t.type)}${t.count}</i>`).join('')}</span>`); } },
    update(rdt) {
      const B = game.build, type = B.placing, aim = B.targeting, show = (type || aim) && B.hasPoint && B.cursor.inside; cls(plate, 'on', show); fgap -= rdt; wgap -= rdt; for (const w of words) { if (w.t <= 0) continue; w.t -= rdt; if (w.t <= 0) { w.el.className = 'cword'; continue; } w.p.y += rdt * 1.5; if (project(w.p)) { place(w.el, (v.x * 0.5 + 0.5) * W(), (-v.y * 0.5 + 0.5) * H()); w.el.style.opacity = Math.min(1, (w.t / w.dur) * 2.2).toFixed(2); } else w.el.style.opacity = '0'; }
      if (show) { const d = type ? STRUCTURES[type] : SPELLS[aim]; txt(gName, d.name); txt(gCost, type ? game.economy.structCost(type) : ''); txt(gWhy, type && !B.valid ? B.reason : ''); cls(gWhy, 'on', type && !B.valid); html(gKeys, type ? PLACE_KEYS : AIM_KEYS); const w = plate.offsetWidth, x = B.cursor.x + 30 + w > W() - 10 ? B.cursor.x - w - 30 : B.cursor.x + 30; place(plate, x, Math.max(80, Math.min(H() - 190, B.cursor.y + 18))); }
      if (B.lanesShown && B.overlays) {
        const pick = (laneT -= rdt) <= 0; if (pick) laneT = 0.25;
        for (const id in pennants) {
          const q = pennants[id]; if (!q.on) continue; const M = B.overlays.lanes[id].marks; const inside = (i) => project(M[i]) && Math.abs(v.x) < 0.8 && v.y < 0.7 && v.y > -0.6;
          if (pick && !(q.i >= 0 && inside(q.i))) { q.i = -1; for (let k = 0; k <= 14; k++) { const i = 5 + (k & 1 ? (k + 1) >> 1 : -(k >> 1)); if (i >= 0 && i <= 12 && inside(i)) { q.i = i; break; } } }     // the visible spot closest to mid-lane
          const ok = q.i >= 0 && project(M[q.i]); cls(q.el, 'off', !ok); if (ok) place(q.el, (v.x * 0.5 + 0.5) * W(), (-v.y * 0.5 + 0.5) * H());
        }
      }
      taken.length = 0; if (alarms.some((a) => a.target) && (boxT -= rdt) <= 0) { boxT = 0.25; measure(); }
      for (const a of alarms) {
        if (!a.target) continue; a.t -= rdt; if (a.t <= 0 || !game.state.playing) { a.target = null; a.el.classList.remove('on'); continue; }
        const front = project(a.target.position, 9); let sx = v.x, sy = v.y; if (!front) { sx = -sx; sy = -sy; const m = Math.max(Math.abs(sx), Math.abs(sy), 1e-3); sx /= m; sy /= m; sx *= 1.6; sy *= 1.6; } const X = (sx * 0.5 + 0.5) * W(), Y = (-sy * 0.5 + 0.5) * H(), q = clear(a, Math.max(96, Math.min(W() - 96, X)), Math.max(112, Math.min(H() - 176, Y))), x = q.x, y = q.y, out = Math.abs(X - x) + Math.abs(Y - y) > 2;
        cls(a.el, 'edge', out); cls(a.el, 'flip', q.flip); place(a.el, x + q.dx, y); const r = out ? Math.atan2(Y - y, X - x) : Math.PI / 2, s = `rotate(${(r * 57.2958).toFixed(0)}deg)`; if (a.dir._r !== s) { a.dir._r = s; a.dir.style.transform = s; }
      }
      for (const f of floats) { if (f.t <= 0) continue; f.t -= rdt; if (f.t <= 0) { f.el.classList.remove('on'); continue; } f.p.y += rdt * 2.4; if (project(f.p)) { place(f.el, (v.x * 0.5 + 0.5) * W(), (-v.y * 0.5 + 0.5) * H()); f.el.style.opacity = Math.min(1, f.t * 2).toFixed(2); } }
    },
    reset() { for (const w of words) { w.t = 0; w.el.className = 'cword'; } for (const a of alarms) { a.target = null; a.t = 0; a.el.classList.remove('on'); } for (const f of floats) { f.t = 0; f.el.classList.remove('on'); } last.clear(); soak.clear(); O.setLanes(false); },
  };
  return O;
}
