import { RARITY, SLOT_NAME } from '../itembook.js';
import { relicById } from '../relicbook.js';
import { describe, num, plural } from '../words.js';
import { NODES } from '../tree.js';
import { CHARTERS } from '../charters.js';
import { DEEDS } from '../deedbook.js';
// ============================================================================
// TIDINGS — how the kingdom speaks up: small cards beside the battlefield, the unveiling of a relic at a quiet moment,
// and the reckoning under the chronicle when a siege is over.
// ============================================================================
export function createTidings(game, P, save, ui, go) {
  const { h, button } = ui.dom, K = P.kingdom, side = h('div', { class: 'progress-cards', role: 'status' }), medals = new Map(), shown = h('div', { class: 'progress-cards inpage', role: 'status' }), found = []; let purse = null, wait = 0, calm = 0, closing = null;
  const hex = (n) => '#' + n.toString(16).padStart(6, '0');
  function card(cl, icon, title, line, extra, life = 6500) {
    const host = ui.page || !game.state.playing ? shown : side, c = h('div', { class: 'pg-card ' + cl }, h('i', { html: ui.icon(icon) }), h('div', null, h('b', null, title), line ? h('p', null, line) : null, extra || null)); host.append(c); while (host.childElementCount > 3) host.firstChild.remove();
    setTimeout(() => { c.classList.add('bye'); setTimeout(() => c.remove(), 420); }, life); return c;
  }
  // renown arrives in several pieces at once: they are told as one card
  function renown({ n, why, src }) { if (src === 'salvage') return card('pg-coin', 'renown', `+${num(n)} renown`, why, null, 3600); if (!purse) purse = { n: 0, lines: [] }; purse.n += n; purse.lines.push([why, n]); wait = 0.7; }
  // a deed or an oath that was kept stands in the same list, with its medal in front
  function tellPurse() { const p = purse; purse = null; const top = [...p.lines].sort((a, b) => (medals.has(b[0]) ? 1 : 0) - (medals.has(a[0]) ? 1 : 0)), L = top.slice(0, 5); card('pg-coin', 'renown', `+${num(p.n)} renown`, null, h('ul', null, L.map(([w, n]) => h('li', { class: medals.has(w) ? 'pg-won' : '' }, medals.has(w) ? h('i', { html: ui.icon(medals.get(w)) }) : null, h('span', null, w), h('em', null, `+${n}`))), p.lines.length > 5 ? h('li', null, h('span', null, `and ${p.lines.length - 5} more`)) : null), 5200 + L.length * 1000); medals.clear(); }
  const T = {
    side, shown, get waiting() { return found.length; },
    tell(kind, d) {
      if (kind === 'renown') renown(d); else if (kind === 'deed') medals.set(d.deed.name, d.deed.icon); else if (kind === 'oath') medals.set(`Oath kept: ${d.oath.name}`, 'quill');
      else if (kind === 'item') { if (!game.state.running && ui.page) return; const it = d.item; card(`item r${it.r}`, it.icon, it.name, `${RARITY[it.r]} ${SLOT_NAME[it.slot].toLowerCase()}. ${d.why}.`, null, 7000 + it.r * 900); if (it.r >= 3) game.audio?.play('relicSet', null, { volume: 0.5, pitch: 1.2 }); else game.audio?.play('coin', null, { volume: 0.5 }); ui.lesson('progress-item', 'Something was lying on the field. The armoury holds it: press I.', () => document.querySelector('.d-armoury'), { when: () => game.state.building }); }
      else if (kind === 'relic') { found.push(d.relic.id); const c = card('relic', d.relic.icon, d.relic.name, `A relic. ${d.why}.`, null, 9000); c.style.setProperty('--g', hex(d.relic.look.glow)); game.audio?.play('relicSet', null, { volume: 0.9 }); if (game.state.playing) ui.banner(d.relic.name, 'A relic is yours'); }
      else if (kind === 'open') { card('deed', d.icon || 'quill', d.name, 'Sealed, and yours.'); game.audio?.play('sealPress', null, { volume: 0.8 }); }
      else if (kind === 'ended') { fill(d.run, d.reason); purse = null; medals.clear(); if (d.reason === 'abandoned' && (d.run.renown > 0 || d.run.nights)) closing = d.run; }
    },
    update(dt) {
      // a siege that was left is told once the new page (title or next siege) stands
      if (closing) { const r = closing; closing = null; card('pg-coin', 'renown', `The siege is written down: +${num(r.renown)} renown`, `${plural(r.nights, 'night')} survived.${r.items.length ? ` ${plural(r.items.length, 'piece')} found.` : ''}`, null, 8000); }
      if (wait > 0 && (wait -= dt) <= 0) { if (purse) tellPurse(); }
      // a relic is unveiled by day, when nothing else asks for attention
      if (found.length && game.state.phase === 'day' && !ui.page && !game.cameraCtl?.intro && !game.hero?.controlling && (!game.manual || T.ceremony)) { if ((calm += dt) > 1.6) { calm = 0; unveil(found.shift()); } } else calm = 0;
    },
    ceremony: false, unveil, recap: null, goal,
    reset() { side.replaceChildren(); shown.replaceChildren(); purse = null; medals.clear(); wait = 0; found.length = 0; },
  };
  // ================================================================ a relic is unveiled
  const stage = h('div', { class: 'progress-unveil' }), page = h('div', { class: 'veil progress-deep' }, stage);
  function unveil(id) {
    const r = relicById(id), free = [0, 1].find((i) => P.relics.altarOpen(i) && !save.data.altar[i]), q = P.relics.quarrel(id), rows = (t, bag, c) => h('div', { class: c }, h('h4', null, t), h('dl', { class: 'pg-gain' }, describe(bag).map((x) => h('div', null, h('dt', null, x.label), h('dd', null, h('b', null, x.value))))));
    const place = button('sealb', 'Place it on the altar', `${ui.seal('altar')}<span><b>Place it on the altar</b><small>${game.state.playing ? 'It wakes at once' : 'It wakes with the next siege'}</small></span>`, () => { const a = P.relics.place(id, free); if (a.ok) game.audio?.play('relicSet', null, { volume: 0.9 }); ui.closePage(); }); if (free === undefined || q) place.classList.add('hide'); else place.setAttribute('data-first', '');
    stage.style.setProperty('--g', hex(r.look.glow)); stage.replaceChildren(...[h('div', { class: 'pg-rays', 'aria-hidden': 'true' }), h('div', { class: 'pg-idol', html: ui.icon(r.icon) }), h('p', { class: 'pg-pre' }, 'A relic is yours'), h('h2', null, r.name), h('p', { class: 'pg-text' }, r.lore), h('div', { class: 'pg-two' }, rows('It gives', r.fx, 'gives'), rows('It takes', r.price, 'takes')), q ? h('p', { class: 'pg-foeof' }, q) : r.foe ? h('p', { class: 'pg-foeof' }, `It will not share a roof with the ${relicById(r.foe).name}.`) : null, h('div', { class: 'pg-choice' }, place, h('div', { class: 'mlist' }, ui.menus.item('See the vault', () => go('vault', id)), ui.menus.item('Leave it in the vault', () => ui.closePage())))].filter(Boolean));
    game.audio?.play('relicSet', null, { volume: 1 }); ui.openPage('relicfound');
  }
  ui.addPage('relicfound', page, 'A relic is yours');
  // ================================================================ the reckoning
  // what is nearest: something to buy now, or the smallest step to the next charter
  function goal() {
    const n = NODES.filter((q) => P.research.status(q.id) === 'available').sort((a, b) => P.research.cost(b.id) - P.research.cost(a.id))[0], ready = Object.entries(CHARTERS).flatMap(([k, L]) => L.filter((c) => c.cost).map((c) => [k, c, K.state(k, c.id)])).filter(([, , s]) => !s.open);
    const seal = ready.find(([, c, s]) => s.ready && P.renown >= c.cost); if (seal) return { text: `${seal[1].name} waits for your seal.`, go: 'charters' }; if (n) return { text: `You can learn ${n.name}.`, go: 'tree' };
    const first = NODES.filter((q) => P.research.status(q.id) === 'poor').sort((a, b) => P.research.cost(a.id) - P.research.cost(b.id))[0]; const hero = ready.find(([k]) => k === 'hero'); if (hero && !hero[2].ready) return { text: `${hero[2].need.text}, and ${hero[1].name.replace('The ', 'the ')} will hear of you.`, go: 'charters' }; return first ? { text: `${num(P.research.cost(first.id) - P.renown)} renown more for ${first.name}.`, go: 'tree' } : { text: 'The realm is as strong as it will ever be.', go: 'chronicle' };
  }
  function fill(run, reason) {
    T.recap = run; const box = ui.menus.overExtra; if (!box) return; box.querySelector('.progress-recap')?.remove(); if (reason !== 'defeat') return;
    const by = new Map(); for (const l of run.lines) { const key = l.src === 'nights' ? 'Nights survived' : l.src === 'milestones' ? 'Deeds and records' : l.src === 'events' ? 'Hard days' : l.src === 'salvage' ? 'Melted in the forge' : l.src === 'challenges' ? 'Oaths kept' : l.src === 'factions' ? 'Banners first seen' : l.src === 'bosses' ? 'Bosses felled' : l.why; by.set(key, (by.get(key) || 0) + l.n); }
    const g = goal(), loot = [...run.relics.map((id) => { const r = relicById(id); return h('i', { class: 'pg-face r4', title: r.name, style: `--g:${hex(r.look.glow)}`, html: ui.icon(r.icon) }); }), ...run.items.map((id) => { const it = P.items.all.find((q) => q.id === id); return h('i', { class: `pg-face r${it.r}`, title: it.name, html: ui.icon(it.icon) }); })].slice(0, 9);
    box.append(h('div', { class: 'progress-recap' }, h('div', { class: 'pg-sum' }, h('i', { html: ui.icon('renown') }), h('b', null, `+${num(run.renown)}`), h('span', null, `renown, ${num(P.renown)} in all`)), by.size ? h('ul', null, [...by].map(([k, n]) => h('li', null, h('span', null, k), h('em', null, `+${n}`)))) : h('p', { class: 'pg-none' }, 'Survive a night, and the realm will hear of it.'), loot.length ? h('div', { class: 'pg-loot' }, loot) : null, run.deeds.length ? h('p', { class: 'pg-done' }, `Written in the book: ${run.deeds.map((id) => DEEDS.find((d) => d.id === id).name).join(', ')}.`) : null, h('div', { class: 'pg-next' }, h('span', null, g.text), button('btn quiet', 'Go to the realm', 'To the realm', () => go(g.go)))));
  }
  return T;
}
