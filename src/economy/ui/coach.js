import { h, button, txt, cls } from './dom.js';
// First-day lesson: five slips of vellum pinned beside the thing they talk about. Each one waits for the deed, or for "Next".
export function createCoach(game, root, ui, hud) {
  const n = h('span', { class: 'cn' }), t = h('p'), next = button('mini', 'Next', 'Next', () => step(i + 1)), skip = button('mini quiet', 'Skip the lesson', 'Skip the lesson', () => end()), el = h('div', { class: 'vellum coach', role: 'status' }, n, t, h('div', { class: 'foot' }, skip, next)), ring = h('div', { class: 'coachring', 'aria-hidden': 'true' }); root.append(ring, el);
  let i = -1, time = 0, pos = 0, cam0 = null; const structs = () => game.defense.structures.length;
  const STEPS = [
    { text: 'Look around. Hold the right mouse button and drag to turn. Scroll to move closer. W, A, S and D walk the field.', on: null, done: () => time > 1.2 && cam0 && (game.camera.position.distanceTo(cam0) > 14) },
    { text: 'Raise an Archer Tower. Click it here, or press 1.', on: () => hud.builds.archer, done: () => game.build.placing === 'archer' || structs() > 0 },
    { text: 'Set it near the front wall, beside the road. The ring on the ground is its reach. Click to build.', on: null, done: () => structs() > 0, undo: () => !game.build.placing && !structs() },
    { text: 'The scouts name every column before it marches. Press L to see the road it will take.', on: () => hud.scout, done: () => game.build.lanesShown },
    { text: 'Spend what is left: another tower, spikes across the road. When you are ready, sound the horn.', on: () => hud.sealB, done: () => game.state.phase !== 'day' },
  ];
  function step(k) { i = k; time = 0; if (k >= STEPS.length) return end(); cam0 = game.camera.position.clone(); txt(n, `${k + 1} of ${STEPS.length}`); txt(t, STEPS[k].text); cls(next, 'hide', k === STEPS.length - 1); el.classList.remove('on'); void el.offsetWidth; el.classList.add('on'); locate(); }
  function end() { if (i < 0) return; i = -1; el.classList.remove('on'); ring.classList.remove('on'); ui.prefs.coached = true; ui.savePrefs(); }
  function locate() {
    const tg = STEPS[i].on && STEPS[i].on(), W = innerWidth, H = innerHeight, b = el.getBoundingClientRect(); let x, y; if (!tg || !tg.offsetParent) { ring.classList.remove('on'); x = 14; y = H * 0.13; }
    else { const r = tg.getBoundingClientRect(); ring.classList.add('on'); ring.style.cssText = `left:${r.left - 7}px;top:${r.top - 7}px;width:${r.width + 14}px;height:${r.height + 14}px`; x = r.left + r.width / 2 - b.width / 2; y = r.top - b.height - 22; if (r.left > W * 0.6) { const c = hud.muster.getBoundingClientRect(); x = c.right - b.width; y = c.top - b.height - 14; } }
    el.style.left = Math.round(Math.max(12, Math.min(W - b.width - 12, x))) + 'px'; el.style.top = Math.round(Math.max(90, Math.min(H - b.height - 12, y))) + 'px';
  }
  return { get running() { return i >= 0; }, start() { if (!ui.prefs.coached) step(0); }, step, end, update(rdt) { if (i < 0) return; if (!game.state.playing) { i = -1; el.classList.remove('on'); ring.classList.remove('on'); return; } time += rdt; const s = STEPS[i]; if (s.undo && time > 0.4 && s.undo()) return step(i - 1); if (s.done()) return step(i + 1); if ((pos -= rdt) <= 0) { pos = 0.3; locate(); } }, reset() { i = -1; el.classList.remove('on'); ring.classList.remove('on'); } };
}
