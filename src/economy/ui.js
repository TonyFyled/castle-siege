import css from './ui.css';
import { EV } from '@core/events.js';
import { h, txt, html, cls, bakeTextures, installTooltip, hideTip, refreshTip, setClickSound, num } from './ui/dom.js';
import { createHud } from './ui/hud.js';
import { createPanel } from './ui/panel.js';
import { createMarkers } from './ui/markers.js';
import { createMinimap } from './ui/minimap.js';
import { createMenus } from './ui/menus.js';
import { createCoach } from './ui/coach.js';
import { icon, seal, foeIcon, addIcon, DEFS } from './ui/icons.js';
import * as dom from './ui/dom.js';
// ============================================================================
// UI ROOT — assembles the war ledger, owns the keyboard, toasts, banners, preferences and pause bookkeeping.
// ============================================================================
const STORE = 'cs_prefs', DEFAULTS = { quality: null, master: 0.8, music: 0.6, sfx: 0.9, shake: 1, fps: false, coached: false, best: 0 };
const BUILD_KEYS = { Digit1: 'archer', Digit2: 'cannon', Digit3: 'mage', Digit4: 'spikes', Digit5: 'repair', Numpad1: 'archer', Numpad2: 'cannon', Numpad3: 'mage', Numpad4: 'spikes', Numpad5: 'repair', Digit6: 'ballista', Digit7: 'beacon', Numpad6: 'ballista', Numpad7: 'beacon' };

export function createUI(game) {
  const { bus } = game; let root, hud, panel, markers, map, menus, coach, toasts, banner, bT, bS, fps, hint, bannerT = 0, userPause = false, tipT = 0, fpsT = 0, unlocked = false; const recent = new Map(), hot = new Map(), late = [], line = []; let left = null, stack, fitT = 0;
  const prefs = { ...DEFAULTS, ...load() }; prefs.quality = game.autoQuality ? 'auto' : game.quality.level;
  const ui = {
    // ======================================================================== for the other systems (call from postInit on; see docs/expansion/CONTRACTS.md §5)
    dom, icon, seal, foeIcon, addIcon,
    css(id, text) { const k = 'cs-x-' + id; let s = document.getElementById(k); if (!s) document.head.append((s = h('style', { id: k }))); s.textContent = text; },
    slot: (name) => hud.slots[name], addDock: (o) => hud.addDock(o),
    // full-screen pages. While one is open a running siege is paused and the battlefield gets no input. Esc or ui.back() returns
    addPage: (name, el, label, opts) => menus.add(name, el, label, opts), openPage(name) { if (game.state.playing) game.build.cancel(); menus.open(name); }, closePage: () => menus.close(), back: () => menus.back(), get page() { return menus && menus.active; },
    addTitleItem: (label, fn, sub) => menus.addTitleItem(label, fn, sub), setGate: (page) => menus.setGate(page), begin: () => menus.begin(true),
    addGuide: (title, prose, rows) => menus.addGuide(title, prose, rows),
    addPanel: (kind, fn) => panel.addKind(kind, fn),
    // a hotkey while a siege is running, also in hero mode when the hero does not use the key. fn(event) may return false to let the key do what it did before
    addKey(code, fn) { if (hot.has(code)) console.warn('hotkey taken', code); hot.set(code, fn); },
    // the space under the treasury belongs to one panel at a time: claiming it closes the previous owner's panel
    claimLeft(id, close) { if (left && left.id !== id) { const c = left.close; left = null; c(); } left = { id, close }; }, releaseLeft(id) { if (left && left.id === id) left = null; }, get leftOwner() { return left && left.id; },
    word: (pos, text, tone, dur) => markers && markers.word(pos, text, tone, dur),
    lesson: (id, text, on, opts) => coach && coach.lesson(id, text, on, opts),
    heroMode(on) { cls(root, 'heromode', on); hideTip(); hud.refresh(); },
    prefs, testVisible: false, get panel() { return panel; }, get menus() { return menus; }, get hud() { return hud; }, get coach() { return coach; }, get root() { return root; },
    savePrefs() { try { localStorage.setItem(STORE, JSON.stringify(prefs)); } catch { /* private mode */ } },
    applyAudio() { const A = game.audio; if (!A || !A.setVolume) return; A.setVolume('master', prefs.master); A.setVolume('music', prefs.music); A.setVolume('effects', prefs.sfx); A.setVolume('ambience', prefs.sfx); },
    applyShake() { if (game.cameraCtl) game.cameraCtl.shakeScale = prefs.shake; }, applyFps() { cls(fps, 'on', prefs.fps); },
    // is a full-screen page open?
    blocking: () => !!(menus && menus.active),
    focus(pos, dist) { const c = game.cameraCtl; if (!c || c.free) return; if (c.mode !== 'strategic') c.setMode('strategic'); c.focus(pos, dist || undefined); },
    startNight() { if (!game.state.playing) return; if (game.state.phase === 'night' || game.state.phase === 'dusk') return ui.toast('The horn has already sounded.', 'info'); if (game.waves.startNextWave() && userPause) ui.togglePause(); },
    cycleSpeed() { if (!game.state.playing) return; game.speed = game.speed >= 3 ? 1 : game.speed + 1; hud.refresh(); },
    togglePause() { if (!game.state.playing) return; userPause = !userPause; syncPause(); hud.refresh(); },
    openMenu() { if (game.state.playing) { game.build.cancel(); menus.open('pause'); } },
    showGameOver() { menus.fillChronicle(); menus.open('over', { root: true }); game.audio?.play('defeat', null); },
    onPage(name) { cls(root, 'paged', !!name); hideTip(); syncPause(); if (hud) hud.refresh(); },
    onLanes(on, wave) { markers.setLanes(on, wave); hud.refresh(); },
    toast(text, tone = 'info') {
      const now = performance.now(); if (now - (recent.get(text) || -1e9) < 1600) return; recent.set(text, now); if (recent.size > 40) recent.clear();
      const el = h('div', { class: 'toast ' + tone, role: tone === 'danger' ? 'alert' : 'status' }, h('i', { html: icon(tone === 'gold' ? 'gold' : tone === 'danger' ? 'wall' : tone === 'warn' ? 'shield' : 'horn') }), h('span', null, text)); line.push({ el, life: 3000 + text.length * 32, urgent: tone === 'danger', at: now }); arrange();
    },
    banner(title, sub = '', tone = '') { txt(bT, title); txt(bS, sub); banner.className = 'banner ' + tone; void banner.offsetWidth; banner.classList.add('on'); bannerT = 3.6; },
    postInit() {
      const host = document.getElementById('ui'); if (!document.getElementById('cs-style')) document.head.append(h('style', { id: 'cs-style' }, css));
      host.replaceChildren(); root = h('div', { class: 'cs', html: DEFS }); host.append(root); bakeTextures(root); setClickSound(() => game.audio?.play('uiClick', null, { volume: 0.6 }));
      markers = createMarkers(game, root, ui); hud = createHud(game, root, ui); map = createMinimap(game, root, ui); panel = createPanel(game, root, ui);
      toasts = h('div', { class: 'toasts' }); stack = h('div', { class: 'rstack' }, hud.slots.side, toasts); bT = h('b'); bS = h('span'); banner = h('div', { class: 'banner', role: 'status' }, bT, bS); fps = h('div', { class: 'fps' }); hint = h('div', { class: 'cinehint', html: '<kbd>Space</kbd> Return to command' });
      root.append(fps, stack, banner, hint); coach = createCoach(game, root, ui, hud); menus = createMenus(game, root, ui); installTooltip(root);
      root.addEventListener('pointerover', (e) => { const b = e.target.closest && e.target.closest('button'); if (b && !b.contains(e.relatedTarget)) game.audio?.play('uiHover', null, { volume: 0.25 }); });
      root.addEventListener('contextmenu', (e) => e.preventDefault()); root.addEventListener('dragstart', (e) => e.preventDefault());
      addEventListener('keydown', onKey, { capture: true }); addEventListener('pointerdown', unlock, { capture: true });
      bus.on(EV.TOAST, (e) => ui.toast(e.text, e.tone)); bus.on(EV.STATE, onState); bus.on(EV.WAVE_START, ({ wave, boss }) => { if (!boss) return; const p = game.waves.preview(wave); ui.banner(p.bossTitle || (wave % 10 === 0 ? 'The Warlord marches' : 'An ogre marches'), p.bossSub || 'Keep him slowed, keep him burning', 'dread'); });
      bus.on(EV.WAVE_END, ({ wave, bonus, held }) => ui.banner(`Night ${wave} is broken`, `${num(bonus)} gold${held ? ', and no wall was breached' : ''}`)); bus.on(EV.BOSS_DEAD, (d) => { const e = d && (d.enemy || d.boss); ui.toast(e && e.name ? `${e.name} is down.` : 'The ogre is down.', 'gold'); }); bus.on(EV.STRUCT_DESTROYED, ({ structure }) => { if (structure.kind === 'tower') ui.toast(`${structure.def.name} destroyed.`, 'danger'); });
      bus.on(EV.CAMERA_MODE, ({ mode }) => cls(root, 'cine', mode === 'cinematic')); bus.on(EV.PAUSE, () => hud.refresh());
      ui.applyFps(); setPhase('menu'); menus.open('title', { root: true });
      if (game.manual) { const f = game.debug.frame; game.debug.frame = () => { const free = !!(game.cameraCtl && game.cameraCtl.free) && !ui.testVisible; root.style.visibility = free ? 'hidden' : ''; f(); }; }
    },
    update(_, rdt) {
      if (!root) return; if ((fitT -= rdt) <= 0) { fitT = 0.2; arrange(); } if (rdt > 0 && !ui._applied) { ui._applied = true; ui.applyAudio(); ui.applyShake(); }
      hud.update(rdt); markers.update(rdt); map.update(rdt); panel.update(rdt); coach.update(rdt); if (bannerT > 0 && (bannerT -= rdt) <= 0) banner.classList.remove('on'); if ((tipT -= rdt) <= 0) { tipT = 0.4; refreshTip(); }
      if (prefs.fps && (fpsT -= rdt) <= 0) { fpsT = 0.5; txt(fps, `${Math.round(1000 / Math.max(1, game.frameMs))} fps`); }
    },
    reset() { if (!root) return; userPause = false; menus.close(); hud.reset(); panel.reset(); markers.reset(); coach.reset(); toasts.replaceChildren(); line.length = 0; cls(root, 'crowded', false); banner.classList.remove('on'); bannerT = 0; recent.clear(); left = null; cls(root, 'heromode', false); hideTip(); },
  };
  // The right-hand column holds notices, short messages and the forecast. Messages wait until there is room above the forecast (urgent ones never wait);
  // if the notices alone need its place, the forecast steps aside until they are gone.
  function arrange() {
    if (!stack) return; const call = hud.muster, floor = call.classList.contains('on') ? hud.scout.getBoundingClientRect().top - 6 : innerHeight - 90, side = hud.slots.side.getBoundingClientRect();
    cls(root, 'crowded', side.height > 1 && side.bottom > floor); const limit = root.classList.contains('crowded') ? hud.sealB.getBoundingClientRect().top - 6 : floor, now = performance.now();
    while (line.length) {
      const m = line.find((l) => l.urgent) || line[0], room = limit - stack.getBoundingClientRect().bottom; if (!m.urgent && now - m.at > 9000) { line.splice(line.indexOf(m), 1); continue; }
      if (toasts.childElementCount > 3 || (room < 34 && toasts.childElementCount)) { const old = m.urgent && [...toasts.children].find((c) => !c.classList.contains('danger')); if (!old) { if (m.urgent && toasts.childElementCount > 3) toasts.firstChild.remove(); else if (!m.urgent) return; } else old.remove(); } else if (room < 34 && !m.urgent) return;
      line.splice(line.indexOf(m), 1); toasts.append(m.el); setTimeout(() => { m.el.classList.add('bye'); setTimeout(() => m.el.remove(), 400); }, m.life);
    }
  }
  function unlock() { if (!unlocked) { unlocked = true; game.audio?.unlock?.(); } }
  function syncPause() { if (game.state.playing) game.setPaused(userPause || !!menus.active); else if (game.paused) game.setPaused(false); }
  function setPhase(p) { root.dataset.phase = p; }
  function onState({ from, to }) {
    setPhase(to); if (to === 'menu') { userPause = false; if (menus.active && menus.active !== 'title') menus.close(); menus.open('title', { root: true }); return; } if (to === 'gameover') { menus.close(); userPause = false; ui.banner('The keep falls', '', 'dread'); return; }
    if (from === 'menu') { if (menus.active) menus.close(); userPause = false; if (game.state.continued) ui.banner(`Day ${game.state.day}`, 'Everything stands as you left it'); else { ui.banner('Day one', 'Raise your defences before dusk'); if (!game.manual || ui.testCoach) coach.start(); } }
    if (to === 'dusk') ui.banner(`Night ${game.waves.wave}`, 'Dusk falls. Man the walls.'); hud.refresh();
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return; unlock(); const c = e.code;
    if (menus.active) { // a page is open: nothing reaches the battlefield
      if (menus.key(e)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      if (c === 'Escape') { e.preventDefault(); menus.back(); } else if (c === 'Tab') menus.trap(e); else if ((c === 'ArrowDown' || c === 'ArrowUp') && document.activeElement?.type !== 'range') { e.preventDefault(); menus.arrows(c === 'ArrowDown' ? 1 : -1); } else if (c === 'KeyH' && menus.active === 'guide') menus.back();
      e.stopImmediatePropagation(); return;
    }
    const f = document.activeElement; if ((c === 'Space' || c === 'Enter') && f && f.tagName === 'BUTTON' && root.contains(f)) { e.stopImmediatePropagation(); return; }
    if (!game.state.playing) return; const B = game.build; if (hot.has(c)) { if (e.repeat) return; const used = hot.get(c)(e); hud.refresh(); if (used !== false) return; } if (game.input.mode === 'hero' && c !== 'Escape' && !['Tab', 'KeyP', 'KeyH', 'KeyM', 'KeyN', 'KeyL'].includes(c)) return; if (c === 'BracketLeft') return B.rotate(-1); if (c === 'BracketRight') return B.rotate(1); if (c === 'Tab') { e.preventDefault(); if (!e.repeat) ui.cycleSpeed(); return; } if (e.repeat) return;
    if (BUILD_KEYS[c]) { if (B.known(BUILD_KEYS[c])) B.begin(BUILD_KEYS[c]); hud.refresh(); return; }
    switch (c) {
      case 'Escape': e.preventDefault(); if (B.cancel()) break; if (game.cameraCtl?.intro) { game.cameraCtl.stop(); break; } if (left && left.id !== 'ledger') { const f = left.close; left = null; f(); break; } if (game.cameraCtl?.mode === 'cinematic') { game.cameraCtl.setMode('strategic'); break; } if (panel.castleOpen) { panel.close(); break; } if (B.selected) { B.select(null); break; } ui.openMenu(); break;
      case 'KeyQ': B.aim('lightning'); break; case 'KeyE': B.aim('frost'); break; case 'KeyR': B.aim('meteor'); break; case 'KeyT': B.oil(); break;
      case 'KeyN': ui.startNight(); break; case 'KeyP': ui.togglePause(); break; case 'KeyH': B.cancel(); menus.open('guide'); break; case 'KeyL': B.toggleLanes(); break; case 'KeyC': panel.toggleCastle(); break;
      case 'KeyM': { const A = game.audio; if (A?.toggleMute) { A.toggleMute(); ui.toast(A.muted ? 'Sound off.' : 'Sound on.', 'info'); } break; } default: return;
    } hud.refresh();
  }
  function load() { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } } void html;
  return ui;
}
