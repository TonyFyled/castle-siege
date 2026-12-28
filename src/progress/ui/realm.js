import css from './realm.css';
import { EV } from '@core/events.js';
import { ENGRAVINGS } from './engravings.js';
import { createTree } from './tree.js';
import { createCharters, createDeeds, createChronicle, createArchive } from './halls.js';
import { createEquipment, createVault } from './armoury.js';
import { createTidings } from './tidings.js';
import { DIFFICULTIES } from '../difficulty.js';
import { BOONS } from '../charters.js';
import { SLOTS, SLOT_NAME, itemById } from '../itembook.js';
import { relicById } from '../relicbook.js';
import { num, plural } from '../words.js';
// ============================================================================
// THE REALM'S PAGES — assembles them, gives them keys, dock buttons and doors from the title and the pause menu.
// ============================================================================
export function defineSounds(audio) {
  if (!audio?.define) return;
  // a brass stamp pressed into warm wax
  audio.define('sealPress', (k) => { const d = k.buf(0.7); k.tone(d, { dur: 0.3, f0: 96, f1: 44, sweep: 22, decay: 0.07, g: 1.2 }); k.burst(d, { dur: 0.12, f0: 900, f1: 160, decay: 0.03, g: 0.9 }); k.burst(d, { at: 0.1, dur: 0.3, type: 'bp', f0: 500, f1: 240, q: 1.2, a: 0.06, decay: 0.09, g: 0.35, flutter: 0.6 }); k.modes(d, 0.004, k.METAL(740, 0.05), 0.12); return k.finish(d, 0.85, 34); }, { gain: 0.7, reverb: 0.12 });
  // gold leaf running up a drawn line: a lute climbing, with a little glass above it
  audio.define('goldRun', (k) => { const d = k.buf(2.2), N = [293.7, 370, 440, 587.3, 740, 880]; N.forEach((f, i) => { k.mix(d, k.pluck(f, 1.2, { bright: 0.55, damp: 0.995 }), 0.06 + i * 0.085, 0.55 - i * 0.03); k.modes(d, 0.09 + i * 0.085, [[f * 4.02, 0.12, 0.1], [f * 6.1, 0.07, 0.05]], 0.8); }); return k.finish(d, 0.7, 120); }, { gain: 0.5, reverb: 0.4 });
  // something old set down on stone
  audio.define('relicSet', (k) => { const d = k.buf(3.4); k.tone(d, { dur: 0.6, f0: 84, f1: 40, sweep: 14, decay: 0.14, g: 1.1 }); k.burst(d, { dur: 0.2, f0: 1500, f1: 200, decay: 0.04, g: 0.6 }); for (const [f, t, g] of [[220, 0.12, 0.5], [277.2, 0.2, 0.36], [329.6, 0.3, 0.34], [659.3, 0.42, 0.16]]) { k.tone(d, { at: t, dur: 2.8, f0: f, a: 0.35, decay: 0.9, g, vib: 0.003, vibHz: 4.6 }); k.tone(d, { at: t, dur: 2.6, f0: f * 2.003, a: 0.45, decay: 0.7, g: g * 0.3 }); } k.modes(d, 0.12, k.METAL(880, 0.5), 0.13); return k.finish(d, 0.75, 34); }, { gain: 0.6, reverb: 0.5 });
}

export function createRealm(game, P, save, K, powers, heraldry) {
  const { ui, bus } = game, { h, button, txt, cls } = ui.dom; for (const k in ENGRAVINGS) ui.addIcon(k, ENGRAVINGS[k]); ui.css('progress', css);
  let tab = 'tree', arm = 'equip', shown = -1, hold = false, kept = save.state; const purses = [], live = new Set(), whispers = [];
  const whisper = (t, bad = true) => { for (const w of whispers) { txt(w, t); w.classList.remove('say'); void w.offsetWidth; w.classList.add('say'); cls(w, 'bad', bad); } };
  // one way for every button: do it, or say why not
  const act = (r, then) => { if (!r.ok) { game.audio?.play('uiDeny', null, { volume: 0.7 }); whisper(r.reason); return; } then?.(r); whisper(r.takes === 'dawn' ? 'It takes hold at dawn.' : '', false); refresh(); };
  const purse = () => { const n = h('b'), e = h('div', { class: 'pg-purse', role: 'img' }, h('i', { html: ui.icon('renown') }), n, h('small', null, 'renown')); purses.push([e, n]); return e; };
  function sheet(cl, title, sub, tabs, onTab) { const bar = h('nav', { class: 'tabs', role: 'tablist' }), body = h('div', { class: 'body' }), line = h('p', { class: 'pg-whisper', role: 'status' }), hint = h('p', { class: 'pg-hint' }); whispers.push(line); const B = tabs.map(([id, name]) => { const b = button('', name, name, () => onTab(id), { role: 'tab' }); bar.append(b); return [id, b]; }); const s = h('div', { class: `vellum sheet ${cl}` }, h('header', null, h('h2', null, title), h('p', null, sub), purse(), bar), body, h('div', { class: 'foot' }, hint, line, ui.menus.item('Close', () => ui.back()))); return { veil: h('div', { class: 'veil' }, s), body, hint, mark: (id) => { for (const [k, b] of B) { cls(b, 'on', k === id); b.setAttribute('aria-selected', k === id); b.toggleAttribute('data-first', k === id && k !== 'tree'); } }, badge: (id, n) => { const b = B.find(([k]) => k === id)[1]; b.dataset.n = n || ''; } }; }

  // ================================================================ the realm
  const tree = createTree(game, P, ui, {}), HALL = { tree, charters: createCharters(game, P, save, ui, act), deeds: createDeeds(game, P, save, ui), chronicle: createChronicle(game, P, save, ui), archive: createArchive(game, P, save, ui) };
  const HINT = { tree: '<i class="g"></i>known <i class="c"></i>can be learned <i class="p"></i>not yet open. Arrows move, Enter learns, the wheel comes closer.', charters: 'A charter opens when its deed is done and its renown is paid.', deeds: 'Deeds are written once. Oaths come again.', chronicle: 'Counted across every siege since the first stone.', archive: '' };
  const realm = sheet('progress-sheet progress-realm', 'The Realm', 'What the castle remembers when the walls are gone', [['tree', 'Technology'], ['charters', 'Charters'], ['deeds', 'Deeds'], ['chronicle', 'Chronicle'], ['archive', 'Archive']], (t) => turn(t));
  const next = h('section', { class: 'pg-kind pg-nextsiege' }, h('h3', null, 'The next siege', h('small', null, 'How hard it will be. The harder the siege, the more is told of it.')), picker(false));
  function turn(t) { if (!HALL[t]) return; tab = t; realm.mark(t); realm.body.replaceChildren(HALL[t].el); realm.hint.innerHTML = HINT[t]; if (t === 'tree') tree.open(); else HALL[t].refresh(); if (t === 'charters') HALL[t].el.prepend(next); whisper('', false); refreshHead(); }
  ui.addPage('realm', realm.veil, 'The realm', { onOpen: () => turn(tab), onKey: (e) => { if (e.code === 'KeyK' && !typing()) { ui.back(); return true; } return tab === 'tree' && !typing() ? tree.key(e) : false; } });

  // ================================================================ the armoury
  const equip = createEquipment(game, P, save, ui, act), vault = createVault(game, P, save, ui, act), ARM = { equip, vault };
  const armoury = sheet('progress-sheet progress-armoury', 'The Armoury', 'What the heroes carry, and what the castle guards', [['equip', 'Equipment'], ['vault', 'Relics']], (t) => rack(t));
  function rack(t) { arm = t; armoury.mark(t); armoury.body.replaceChildren(ARM[t].el); armoury.hint.innerHTML = t === 'equip' ? 'Double-click or press E to put a piece on.' : 'A relic works from an altar, or on the belt of the hero who fights.'; ARM[t].refresh(); whisper('', false); refreshHead(); }
  ui.addPage('armoury', armoury.veil, 'The armoury', { onOpen: () => { equip.open(); rack(arm); }, onClose: () => { equip.close(); }, onKey: (e) => { if (e.code === 'KeyI') { ui.back(); return true; } return ARM[arm].key(e); } });
  const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  // open a page at a certain place; the way back leads to where the player came from
  function go(where, what) { if (where === 'vault' || where === 'equip') { arm = where; if (where === 'vault') vault.show(what); else { ui.openPage('armoury'); equip.show(what); equip.refresh(); return; } ui.openPage('armoury'); } else { tab = where; ui.openPage('realm'); } }

  // ================================================================ keeping everything current
  function refreshHead() { const c = Object.entries({ hero: 1, start: 1, banner: 1 }).reduce((n, [k]) => n + ready(k), 0); realm.badge('tree', P.research.affordable()); realm.badge('charters', c); armoury.badge('vault', ''); count(); }
  const ready = (k) => (k === 'hero' ? ['ranger', 'paladin', 'archmage'] : k === 'start' ? BOONS.map((b) => b.id) : []).filter((id) => { const s = K.state(k, id); return !s.open && s.ready && P.renown >= s.cost; }).length;
  function count(jump = false) { const to = P.renown; if (shown < 0 || jump) shown = to; for (const [e, n] of purses) { txt(n, num(shown)); e.setAttribute('aria-label', `${num(to)} renown`); } }
  function refresh() { if (ui.page === 'realm') { if (tab === 'tree') tree.refresh(); else { HALL[tab].refresh(); if (tab === 'charters') { HALL.charters.el.prepend(next); } } } else if (ui.page === 'armoury') ARM[arm].refresh(); refreshHead(); for (const f of live) f(); title(); }
  // a widget that lives on somebody else's page: refreshed as long as it is in the document
  function widget(el, fill) { let seen = false; const f = () => { if (!el.isConnected) { if (seen) live.delete(f); return; } seen = true; fill(); }; live.add(f); fill(); return el; }

  // ---- how hard, and with what gift
  function picker(gift = true) {
    const el = h('div', { class: 'progress-picker' }); return widget(el, () => { const d = save.data, held = el.contains(document.activeElement) ? document.activeElement.dataset.id : null; const row = h('div', { class: 'pg-diffs', role: 'radiogroup', 'aria-label': 'Difficulty' }, DIFFICULTIES.map((q) => { const open = K.difficultyOpen(q), on = d.difficulty === q.id, b = button(`pg-diff${on ? ' on' : ''}${open ? '' : ' shut'}`, q.name, `${ui.icon(open ? q.icon : 'lock')}<b>${q.name}</b><small>${open ? q.line : `Survive ${q.need.night} nights as ${DIFFICULTIES.find((x) => x.id === q.need.on).name}`}</small><em>${ui.icon('renown')}×${q.renown}</em>`, () => { const r = K.setDifficulty(q.id); if (!r.ok) { whisper(r.reason); game.audio?.play('uiDeny', null, { volume: 0.6 }); } }, { role: 'radio' }); b.setAttribute('aria-checked', on); b.dataset.id = q.id; if (!open) b.setAttribute('aria-disabled', 'true'); ui.dom.tip(b, () => `<h4>${q.name}</h4>${q.enemyHp === 1 ? 'The enemy as he is.' : `Enemies ${q.enemyHp > 1 ? '+' : '−'}${Math.round(Math.abs(q.enemyHp - 1) * 100)}% health, ${q.enemyDamage > 1 ? '+' : '−'}${Math.round(Math.abs(q.enemyDamage - 1) * 100)}% damage.`}<br>${q.events < 1 ? 'Fewer evil days.' : q.events > 1 ? 'More evil days, and they come together.' : 'Evil days as they fall.'}<br>Renown ×${q.renown}${q.gold !== 1 ? `, gold ${q.gold > 1 ? '+' : '−'}${Math.round(Math.abs(q.gold - 1) * 100)}%` : ''}`); return b; }));
      const mine = BOONS.filter((b) => K.unlocked('start', b.id)); const gifts = gift && mine.length ? h('div', { class: 'pg-gifts', role: 'radiogroup', 'aria-label': 'Gift for the first day' }, h('span', null, 'First day'), [null, ...mine].map((b) => { const on = (d.boon || null) === (b ? b.id : null), e = button(on ? 'on' : '', b ? b.name : 'No gift', b ? `${ui.icon(b.icon)}<span>${b.name}</span>` : '<span>No gift</span>', () => K.setBoon(b ? b.id : null), { role: 'radio' }); e.setAttribute('aria-checked', on); e.dataset.id = b ? b.id : 'none'; if (b) ui.dom.tip(e, () => b.line); return e; })) : null;
      el.replaceChildren(...[row, gifts].filter(Boolean)); if (held) el.querySelector(`[data-id="${held}"]`)?.focus({ preventScroll: true }); });
  }
  // ---- the four places of a hero, as a strip for the hero page. A click opens the armoury there and comes back
  function strip(hero) { const el = h('div', { class: 'progress-strip' }); return widget(el, () => { const lo = P.loadout(hero); el.replaceChildren(...SLOTS.map((s) => { const p = lo[s], b = button(`pg-seat small ${s}${p ? ' r' + p.rarity : ' bare'}`, `${SLOT_NAME[s]}: ${p ? p.name : 'empty'}`, `<i class="pg-gem"></i>${ui.icon(p ? (s === 'relic' ? relicById(p.id) : itemById(p.id)).icon : { weapon: 'iGreatsword', armour: 'iPlate', accessory: 'iRing', relic: 'rSigil' }[s])}<span><small>${SLOT_NAME[s]}</small><b>${p ? p.name : 'Empty'}</b></span>`, () => go('equip', hero)); if (p) ui.dom.tip(b, () => `<h4>${p.name}</h4>${p.desc}`); return b; })); }); }
  // ---- what still stands between the player and a charter, or the seal that opens it
  function unlockButton(kind, id) { const el = h('div', { class: 'progress-unlock' }); return widget(el, () => { const s = K.state(kind, id); if (s.open) return el.replaceChildren(); if (s.ready && s.cost) { const b = button('btn', `Seal for ${s.cost} renown`, `Seal for ${s.cost}${ui.icon('renown')}`, () => { const r = K.seal(kind, id); if (!r.ok) { txt(say, r.reason); game.audio?.play('uiDeny', null, { volume: 0.6 }); } }), say = h('small', { role: 'status' }, P.renown < s.cost ? `${num(s.cost - P.renown)} renown short.` : 'The deed is done.'); if (P.renown < s.cost) b.setAttribute('aria-disabled', 'true'); return el.replaceChildren(b, say); } el.replaceChildren(h('span', { html: ui.icon('lock') }), h('small', null, s.text)); }); }

  // ================================================================ doors
  const talk = createTidings(game, P, save, ui, go); ui.slot('side').append(talk.side); ui.menus.pages.title.parentElement.append(talk.shown);
  ui.addTitleItem('The realm', () => go('tree'), ' '); const door = [...ui.menus.pages.title.querySelectorAll('.mitem')].find((b) => b.textContent.startsWith('The realm')), doorSub = door && door.querySelector('small'); ui.addTitleItem('The armoury', () => go('equip'));
  const warn = h('p', { class: 'progress-warn', role: 'alert' }); ui.menus.pages.title.querySelector('.tcol')?.append(warn);
  { const list = ui.menus.pages.pause.querySelector('.mlist'), a = ui.menus.item('The realm', () => go(tab)), b = ui.menus.item('The armoury', () => go(arm)); list.firstElementChild ? list.firstElementChild.after(a, b) : list.append(a, b); }
  function title() { if (doorSub) { const g = talk.goal(); doorSub.textContent = P.renown || Object.keys(save.data.deeds).length ? `${num(P.renown)} renown. ${g.text}` : 'Renown, technology, charters'; } const n = save.notice, s = save.state; warn.replaceChildren(); let t = ''; if (n) t = n.kind === 'restored' ? 'Your saved kingdom could not be read. The last good copy took its place, and the damaged one is kept aside.' : n.kind === 'lost' ? 'Your saved kingdom could not be read, and there was no copy. A new one begins; the damaged one is kept aside.' : n.kind === 'newer' ? 'This kingdom was written by a newer version of the game. What could be read is here; the original is kept aside.' : `Part of the saved kingdom was damaged and has been set right: ${n.fields.join(', ')}. The rest is as you left it.`; else if (s === 'none') t = 'This browser keeps nothing: the kingdom lasts until you close the page. The Archive in the realm can write it as a letter.'; else if (s === 'full') t = 'The browser’s store is full: new deeds are not being written down. The Archive in the realm can write your kingdom as a letter.'; if (t) warn.append(h('span', { html: ui.icon('strongbox') }), h('span', null, t), n ? button('mini', 'Understood', 'Understood', () => { save.clearNotice(); title(); }) : ''); }
  ui.addDock({ id: 'realm', icon: 'renown', label: 'The realm', key: 'K', order: 30, tip: () => `<p>${num(P.renown)} renown. Technology, charters, deeds.</p>`, run: () => go(tab), badge: () => (K.waiting ? '' : P.research.affordable() || '') });
  ui.addDock({ id: 'armoury', icon: 'iShield', label: 'The armoury', key: 'I', order: 40, tip: () => `<p>${plural(save.data.items.length, 'piece')} of equipment, ${plural(Object.keys(save.data.relics).length, 'relic')}.</p>`, run: () => go(arm, arm === 'equip' ? K.heroId() : undefined), badge: () => P.items.fresh() || '' });
  ui.addDock({ id: 'raise', icon: 'rBook', label: 'Raise the fallen', order: 45, show: () => powers.raisesMost > 0, tip: () => `<p>The Grimoire calls up to five of the fallen to fight for you until dawn. ${plural(powers.raisesLeft, 'rising')} left tonight.</p>`, run: () => { const r = powers.raise(); if (!r.ok) { ui.toast(r.reason, 'warn'); game.audio?.play('uiDeny', null, { volume: 0.6 }); } }, badge: () => powers.raisesLeft || '' });
  ui.addKey('KeyK', () => go(tab)); ui.addKey('KeyI', () => go(arm, arm === 'equip' ? K.heroId() : undefined));
  ui.addGuide('The realm', ['The castle falls sooner or later. The realm does not forget: every night survived, every boss and every deed earns renown, and what you learn with it stays.', 'Press K for the technology tree, the charters and the chronicle. Press I for the armoury, where heroes are dressed and relics stand on their altars. By day a new study works at once; at night it waits for the dawn.'], [['K', 'The realm: technology, charters, deeds'], ['I', 'The armoury and the relics']]);
  const R = {
    tell: talk.tell, tidings: talk, go, turn, rack, tree, equip, vault, whisper, halls: HALL, act, difficultyPicker: () => picker(true), loadoutStrip: strip, unlockButton,
    get tab() { return tab; },
    listen() { bus.on(EV.PROGRESS, () => { hold = true; }); bus.on(EV.RENOWN, () => { hold = true; }); bus.on(EV.DAY, ({ day }) => { if (day === 2) ui.lesson('progress-renown', 'The night is written down, and the realm has heard of it. Press K to spend renown on what will outlast these walls.', () => document.querySelector('.d-realm'), { when: () => P.research.affordable() > 0 }); }); ui.realm = R; title(); },
    // many changes may come in one step: pages are redrawn once per frame
    update(dt, real) { talk.update(real); if (save.state !== kept) { kept = save.state; if (kept === 'full' && game.state.playing) ui.toast('The browser’s store is full. Your kingdom is no longer written down: see the Archive in the realm (K).', 'warn'); title(); } if (hold) { hold = false; refresh(); } if (shown !== P.renown && shown >= 0) { const d = P.renown - shown, s = Math.sign(d) * Math.max(1, Math.ceil(Math.abs(d) * Math.min(1, real * 7))); shown = Math.abs(s) >= Math.abs(d) ? P.renown : shown + s; count(); } },
    reset() { talk.reset(); }, heraldry,
  };
  return R;
}
