import { h, button, cls, txt, num } from './dom.js';
import { icon, seal, RULE } from './icons.js';
import { wordmark } from './lettering.js';
// ============================================================================
// FULL-SCREEN PAGES — title, pause, settings, control guide, chronicle (game over). One open at a time, with a way back.
// ============================================================================
const KEYS = [
  ['The field', [['Right drag', 'Turn the view'], ['Scroll', 'Move closer or farther'], ['W A S D', 'Walk the field'], ['Middle drag', 'Slide the view'], ['Z X', 'Swing left and right'], ['F', 'Inspect what is selected'], ['Space', 'Cinematic view']]],
  ['Building', [['1', 'Archer Tower'], ['2', 'Cannon Tower'], ['3', 'Mage Tower'], ['4', 'Spike Barrier'], ['5', 'Hire a repair crew'], ['6 7', 'Ballista Tower, Holy Beacon, once researched'], ['[ ]', 'Turn before placing'], ['Shift', 'Hold to place several'], ['C', 'Castle ledger']]],
  ['Battle', [['Q', 'Chain Lightning'], ['E', 'Frost Nova, then click'], ['R', 'Meteor Strike, then click'], ['T', 'Pour boiling oil'], ['N', 'Sound the horn'], ['L', 'Show enemy lanes']]],
  ['Command', [['Tab', 'Speed 1×, 2×, 3×'], ['P', 'Pause'], ['H', 'This guide'], ['M', 'Mute'], ['Esc', 'Cancel, close, menu']]],
];
export function createMenus(game, root, ui) {
  const prefs = ui.prefs; let active = null, back = null, lastFocus = null; const pages = {};
  const layer = h('div', { class: 'pages' }), hooks = {}; root.append(layer);
  const page = (name, el, label) => { el.classList.add('page'); el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label); el.inert = true; layer.append(el); pages[name] = el; return el; };
  const item = (label, fn, sub) => button('mitem', label, `<span>${label}</span>${sub ? `<small>${sub}</small>` : ''}`, fn);
  // ---- title
  const begin = button('sealb grand', 'Begin the siege', `${seal('castle')}<span><b>Begin the siege</b><small>Night one waits beyond the hills</small></span>`, () => M.begin());
  const extra = h('div', { class: 'mlist' }); let gate = null;
  // a siege that was closed waits here: then the red seal goes on with it, and a new one asks first
  const siege = () => game.progress?.siege, go = button('sealb grand hide', 'Continue the siege', `${seal('castle')}<span><b>Continue the siege</b><small></small></span>`, () => { if (siege()?.resume()) return; game.audio?.play('uiDeny'); refresh(); }), anew = item('Begin a new siege', () => M.open('anew')), lostNote = h('p', { class: 'title-note', role: 'alert' }); anew.classList.add('hide');
  const held = (s) => `Day ${s.day}. ${s.nights ? `${num(s.nights)} ${s.nights === 1 ? 'night' : 'nights'} held, ` : ''}${num(s.gold)} gold in the chest`;
  function refresh() { const s = siege()?.saved || null; cls(go, 'hide', !s); cls(begin, 'hide', !!s); cls(anew, 'hide', !s); go.toggleAttribute('data-first', !!s); begin.toggleAttribute('data-first', !s); if (s) txt(go.querySelector('small'), held(s)); txt(lostNote, siege()?.notice || ''); return s; }
  page('title', h('div', { class: 'title' }, h('div', { class: 'shade' }), h('div', { class: 'tcol' }, h('h1', { html: wordmark(['CASTLE', 'SIEGE']) }), h('p', { class: 'strap' }, 'Build by day. Hold the walls by night.'), go, begin, lostNote, h('nav', { class: 'mlist' }, anew, extra, item('How to play', () => M.open('guide')), item('Settings', () => M.open('settings'))))), 'Castle Siege');
  hooks.title = { onOpen: refresh };
  // ---- a new siege while one waits
  const waits = h('p', { class: 'note' }); page('anew', h('div', { class: 'veil' }, h('div', { class: 'plate board' }, h('h2', null, 'Give up the siege?'), h('div', { class: 'orn', html: RULE }), waits, h('nav', { class: 'mlist' }, item('Keep it', () => M.open('title', { root: true })), item('Begin a new siege', () => M.begin(), 'Day one. The other siege is lost')))), 'Give up the siege?');
  hooks.anew = { onOpen() { const s = refresh(); txt(waits, s ? `One siege waits for you. ${held(s)}. Only one can be kept.` : 'No siege waits for you any more.'); } };
  // ---- pause
  let leave; page('pause', h('div', { class: 'veil' }, h('div', { class: 'plate board' }, h('h2', null, 'The siege waits'), h('div', { class: 'orn', html: RULE }), h('nav', { class: 'mlist' }, item('Resume', () => M.close()), item('How to play', () => M.open('guide')), item('Settings', () => M.open('settings')), item('Start over', () => { M.close(); game.state.restart(); }, 'Day one, empty purse'), (leave = item('Leave for the title', () => { M.close(); game.state.toMenu(); }, ' '))))), 'Paused');
  hooks.pause = { onOpen() { const s = siege(), by = game.state.phase; txt(leave.querySelector('small'), !s?.on || s.lost ? 'This siege ends here' : by === 'day' || by === 'dawn' ? 'The siege waits for you there' : s.saved ? 'The siege waits. Tonight will be fought again' : 'This siege ends here'); } };
  // ---- settings
  const radio = (label, key, opts, apply) => { const g = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label }); const bs = opts.map(([v, t]) => { const b = button('', t, t, () => { prefs[key] = v; ui.savePrefs(); sync(); apply(v); }, { role: 'radio' }); b._v = v; g.append(b); return b; }); const sync = () => bs.forEach((b) => { const on = b._v === prefs[key]; cls(b, 'on', on); b.setAttribute('aria-checked', on); }); syncs.push(sync); return h('div', { class: 'set' }, h('span', null, label), g); };
  const syncs = []; let sid = 0;
  const slider = (label, key, apply) => { const id = 'cs-s' + ++sid, i = h('input', { type: 'range', min: 0, max: 100, step: 1, id }), o = h('output', { for: id }); const sync = () => { i.value = Math.round(prefs[key] * 100); i.style.setProperty('--v', i.value + '%'); txt(o, i.value); }; i.addEventListener('input', () => { prefs[key] = i.value / 100; i.style.setProperty('--v', i.value + '%'); txt(o, i.value); apply(prefs[key]); }); i.addEventListener('change', () => ui.savePrefs()); syncs.push(sync); return h('div', { class: 'set' }, h('label', { for: id }, label), i, o); };
  const toggle = (label, key, apply) => { const b = button('tog', label, '<i></i><span></span>', () => { prefs[key] = !prefs[key]; ui.savePrefs(); sync(); apply(prefs[key]); }, { role: 'switch' }); const sync = () => { cls(b, 'on', prefs[key]); b.setAttribute('aria-checked', !!prefs[key]); txt(b.lastChild, prefs[key] ? 'On' : 'Off'); }; syncs.push(sync); return h('div', { class: 'set' }, h('span', null, label), b); };
  page('settings', h('div', { class: 'veil' }, h('div', { class: 'plate board broad' }, h('h2', null, 'Settings'), h('div', { class: 'orn', html: RULE }),
    radio('Quality', 'quality', [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']], (v) => game.chooseQuality(v)), slider('Master volume', 'master', () => ui.applyAudio()), slider('Music', 'music', () => ui.applyAudio()), slider('Effects', 'sfx', () => ui.applyAudio()),
    slider('Camera shake', 'shake', () => ui.applyShake()), toggle('Show frames per second', 'fps', () => ui.applyFps()), h('div', { class: 'foot' }, item('Done', () => M.back())))), 'Settings');
  // ---- guide
  const keysEl = h('div', { class: 'keys' }), proseEl = h('div', { class: 'prose' }); const keyRows = (rows) => h('dl', null, rows.map(([k, d]) => h('div', null, h('dt', { html: k.split(' ').length > 1 && k.length <= 7 ? k.split(' ').map((q) => `<kbd>${q}</kbd>`).join('') : `<kbd>${k}</kbd>` }), h('dd', null, d))));
  page('guide', h('div', { class: 'veil' }, h('div', { class: 'vellum book' }, h('h2', null, h('span', { class: 'cap' }, 'H'), 'ow to hold a castle'),
    h('div', { class: 'cols scroll' }, h('div', { class: 'gcol' }, h('p', null, 'By day, spend your gold. Towers need open ground inside the walls or close before them. Click a tower to improve its reach, its pace and its strength.'), h('p', null, 'When you are ready, sound the horn. The host marches at nightfall, and the scouts will have told you which walls it wants.'), h('p', null, 'A broken wall is an open door. Repair crews mend stone through the night; by day you may pay to mend it at once.'), h('p', null, 'Mage Towers cast for themselves. Turn that off and you choose the moment. Every fifth night an ogre comes. When the keep falls, the siege is over.'), proseEl),
      keysEl), h('div', { class: 'foot' }, item('Close the book', () => M.back())))), 'How to play');
  for (const [t, rows] of KEYS) keysEl.append(h('section', null, h('h3', null, t), keyRows(rows)));
  // ---- chronicle
  const rows = {}, row = (k, label) => h('div', null, h('dt', null, label), (rows[k] = h('dd'))), epi = h('p', { class: 'sub' }), best = h('p', { class: 'best' });
  page('over', h('div', { class: 'veil deep' }, h('div', { class: 'vellum chronicle' }, h('h2', null, h('span', { class: 'cap' }, 'T'), 'he keep has fallen'), epi, h('dl', null, row('nights', 'Nights survived'), row('kills', 'Foes slain'), row('bosses', 'Bosses felled'), row('goldEarned', 'Gold earned'), row('built', 'Works raised')), best,
    h('div', { class: 'foot' }, button('sealb', 'Restart the siege', `${seal('shield')}<span><b>Raise it again</b><small>Restart from day one</small></span>`, () => { M.close(); game.state.restart(); }, { 'data-first': '' }), item('Return to the title', () => { M.close(); game.state.toMenu(); })))), 'The keep has fallen');

  const overExtra = h('div', { class: 'overextra' }); pages.over.querySelector('.best').after(overExtra);
  const M = {
    pages, refresh, get active() { return active; }, get backTo() { return back; }, overExtra,
    // the title's red seal: straight into the siege, or first through a chosen page (hero selection). The page calls M.begin(true) when the player has decided
    begin(done = false) { if (gate && !done) { M.open(gate); back = 'title'; return; } M.close(); game.state.startGame(); },
    setGate(name) { gate = name; },
    // a page may use keys itself: addPage(name, el, label, { onKey(event) -> true when used })
    key(e) { return !!(active && hooks[active]?.onKey?.(e)); },
    // register a page: el fills the screen (class 'veil' centres its child). opts {label, onOpen(), onClose()}
    add(name, el, label, opts = {}) { page(name, el, label); hooks[name] = opts; return el; },
    addTitleItem(label, fn, sub) { extra.append(item(label, fn, sub)); }, item,
    // guide: a paragraph list under its own heading, and a block of keys
    addGuide(title, prose = [], rows = null) { if (prose.length) proseEl.append(h('h3', null, title), ...prose.map((p) => h('p', null, p))); if (rows) keysEl.append(h('section', null, h('h3', null, title), keyRows(rows))); },
    open(name, opt = {}) { if (active === name) return; const from = active; if (from) { pages[from].classList.remove('on'); pages[from].inert = true; hooks[from]?.onClose?.(); } else lastFocus = document.activeElement; back = opt.root ? null : from || back; if (!opt.root && !from) back = null; else if (!opt.root) back = from; active = name; const p = pages[name]; p.inert = false; p.classList.add('on'); prefs.quality = game.autoQuality ? 'auto' : game.quality.level; for (const s of syncs) s(); hooks[name]?.onOpen?.(); ui.onPage(name); requestAnimationFrame(() => { const f = (p.querySelector('[data-first]') || p.querySelector('button')); if (f && active === name) f.focus({ preventScroll: true }); }); },
    close() { if (!active) return; const was = active; pages[active].classList.remove('on'); pages[active].inert = true; active = null; hooks[was]?.onClose?.(); back = null; if (lastFocus && lastFocus !== document.body && lastFocus.isConnected && lastFocus.blur) lastFocus.blur(); game.canvas.focus({ preventScroll: true }); ui.onPage(null); },
    back() { if (back) { const b = back; back = null; const cur = active; pages[cur].classList.remove('on'); pages[cur].inert = true; active = null; hooks[cur]?.onClose?.(); M.open(b, { root: true }); } else if (active !== 'title' && active !== 'over') M.close(); },
    fillChronicle() { const s = game.economy.stats; for (const k in rows) txt(rows[k], num(s[k])); const n = s.nights; txt(epi, n === 0 ? 'It did not see a single dawn.' : n === 1 ? 'It saw one dawn, and not the next.' : `It stood for ${num(n)} nights. On the next, the stones gave way.`); const rec = Math.max(prefs.best || 0, n), fresh = n > (prefs.best || 0); prefs.best = rec; ui.savePrefs(); txt(best, n && fresh ? 'Your longest siege yet.' : rec ? `Your longest siege: ${rec} ${rec === 1 ? 'night' : 'nights'}.` : ''); },
    trap(e) { const f = [...pages[active].querySelectorAll('button,input,[tabindex="0"]')].filter((q) => q.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } },
    arrows(d) { const f = [...pages[active].querySelectorAll('.mitem,.sealb')].filter((q) => q.offsetParent), i = f.indexOf(document.activeElement); if (i >= 0) f[(i + d + f.length) % f.length].focus(); },
  };
  void icon; return M;
}
