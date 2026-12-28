import { h, button, txt, cls } from './dom.js';
// First-day lesson: five slips of vellum pinned beside the thing they talk about. Each one waits for the deed, or for "Next".
export function createCoach(game, root, ui, hud) {
  const n = h('span', { class: 'cn' }), t = h('p'), next = button('mini', 'Next', 'Next', () => (cur ? drop() : step(i + 1))), skip = button('mini quiet', 'Skip the lesson', 'Skip the lesson', () => end()), el = h('div', { class: 'vellum coach', role: 'status' }, n, t, h('div', { class: 'foot' }, skip, next)), ring = h('div', { class: 'coachring', 'aria-hidden': 'true' }); root.append(ring, el);
  let i = -1, time = 0, pos = 0, cam0 = null; const structs = () => game.defense.structures.length;
  const STEPS = [
    { text: 'Look around. Hold the right mouse button and drag to turn. Scroll to move closer. W, A, S and D walk the field.', on: null, done: () => time > 1.2 && cam0 && (game.camera.position.distanceTo(cam0) > 14) },
    { text: 'Raise an Archer Tower. Click it here, or press 1.', on: () => hud.builds.archer, done: () => game.build.placing === 'archer' || structs() > 0 },
    { text: 'Set it near the front wall, beside the road. The ring on the ground is its reach. Click to build.', on: null, done: () => structs() > 0, undo: () => !game.build.placing && !structs() },
    { text: 'The scouts name every column before it marches. Press L to see the road it will take.', on: () => hud.scout, done: () => game.build.lanesShown },
    { text: 'Spend what is left: soldiers from the plate on the left, another tower, spikes across the road. When you are ready, sound the horn.', on: () => hud.sealB, done: () => game.state.phase !== 'day' },
  ];
  // ---- one-time lessons of the other systems: shown once ever, one at a time, only while nothing else is being taught
  const queue = []; let cur = null, life = 0;
  function lesson(id, text, on = null, opts = {}) { const L = (ui.prefs.lessons ||= {}); if (L[id] || queue.some((q) => q.id === id) || (cur && cur.id === id) || (game.manual && !ui.testCoach)) return false; queue.push({ id, text, on, dur: opts.dur || 16, done: opts.done, until: opts.when }); return true; }
  function drop() { if (!cur) return; (ui.prefs.lessons ||= {})[cur.id] = 1; ui.savePrefs(); cur = null; el.classList.remove('on'); ring.classList.remove('on'); }
  function show(q) { cur = q; life = q.dur; time = 0; txt(n, 'Counsel'); t.innerHTML = q.text; cls(next, 'hide', false); txt(next, 'Understood'); cls(skip, 'hide', true); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); pin(q.on && q.on()); }
  function step(k) { if (cur) cur = null; txt(next, 'Next'); cls(skip, 'hide', false); i = k; time = 0; if (k >= STEPS.length) return end(); cam0 = game.camera.position.clone(); txt(n, `${k + 1} of ${STEPS.length}`); txt(t, STEPS[k].text); cls(next, 'hide', k === STEPS.length - 1); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); locate(); }
  function end() { if (i < 0) return; i = -1; el.classList.remove('on'); ring.classList.remove('on'); ui.prefs.coached = true; ui.savePrefs(); }
  const locate = () => pin(STEPS[i].on && STEPS[i].on());
  function pin(tg) {
    const W = innerWidth, H = innerHeight, b = el.getBoundingClientRect(); const pl = root.querySelector('.armyhud'); let x, y; if (!tg || !tg.offsetParent) { ring.classList.remove('on'); x = 14; y = pl && pl.offsetParent ? pl.getBoundingClientRect().bottom + 12 : H * 0.13; }
    else { const r = tg.getBoundingClientRect(); ring.classList.add('on'); ring.style.cssText = `left:${r.left - 7}px;top:${r.top - 7}px;width:${r.width + 14}px;height:${r.height + 14}px`; x = r.left + r.width / 2 - b.width / 2; y = r.top - b.height - 22; if (pl && pl.contains(tg)) y = pl.getBoundingClientRect().bottom + 12; else if (y < 90) y = r.bottom + 24; const q = pl && pl.offsetParent && !pl.contains(tg) && pl.getBoundingClientRect(); if (q && x < q.right && Math.max(90, y) < q.bottom) { x = r.right + 18; y = r.top; } if (r.left > W * 0.6) { const c = hud.muster.getBoundingClientRect(); x = c.right - b.width; y = c.top - b.height - 14; } }
    el.style.left = Math.round(Math.max(12, Math.min(W - b.width - 12, x))) + 'px'; el.style.top = Math.round(Math.max(90, Math.min(H - b.height - 12, y))) + 'px';
  }
  return { get running() { return i >= 0; }, get teaching() { return cur && cur.id; }, lesson, start() { if (!ui.prefs.coached) step(0); }, step, end, update(rdt) {
    if (i < 0) { if (cur) { time += rdt; life -= rdt; if (!game.state.playing || life <= 0 || (cur.done && time > 0.6 && cur.done())) return drop(); if ((pos -= rdt) <= 0) { pos = 0.3; pin(cur.on && cur.on()); } } else if (queue.length && game.state.playing && !game.cameraCtl.intro) { const k = queue.findIndex((q) => !q.until || q.until()); if (k >= 0) show(queue.splice(k, 1)[0]); } return; } if (!game.state.playing) { i = -1; el.classList.remove('on'); ring.classList.remove('on'); return; } time += rdt; const s = STEPS[i]; if (s.undo && time > 0.4 && s.undo()) return step(i - 1); if (s.done()) return step(i + 1); if (i === STEPS.length - 1 && time > 9 && queue.length) return end(); /* the other lessons belong to the day, not to the night */ if ((pos -= rdt) <= 0) { pos = 0.3; locate(); } }, reset() { i = -1; cur = null; queue.length = 0; el.classList.remove('on'); ring.classList.remove('on'); } };
}
