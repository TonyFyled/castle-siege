import { CHARTERS } from '../charters.js';
import { DEEDS, OATHS } from '../deedbook.js';
import { DIFFICULTIES } from '../difficulty.js';
import { num, plural, when, span } from '../words.js';
// ============================================================================
// THE HALLS OF THE REALM — charters (what must be earned), deeds and oaths, the chronicle, and the archive where the save is kept.
// Each hall is { el, refresh() }: rebuilt from the kingdom whenever it is shown or something changes.
// ============================================================================
const KINDS = [['hero', 'Heroes', 'Four who may answer your call.'], ['class', 'Soldiers', 'Who may be recruited in the yard.'], ['structure', 'Works', 'Plans for towers nobody has built in living memory.'], ['formation', 'Formations', 'What the sergeants have drilled.'], ['start', 'Gifts for the first day', 'Choose one. It waits for you at the start of every siege.'], ['banner', 'Colours', 'Dyed into every banner on the walls.']];
const SOURCE = { nights: 'Nights survived', bosses: 'Bosses felled', milestones: 'Deeds and records', challenges: 'Oaths kept', factions: 'Banners first seen', events: 'Hard weather, hard days', salvage: 'Melted in the forge', other: 'Gifts' };
const FACTION = { iron: ['The Iron Legion', 'brute'], undead: ['The Undead', 'skull'], orc: ['The Orc Horde', 'ogre'], infernal: ['The Infernal Legion', 'meteor'] };

export function createCharters(game, P, save, ui, act) {
  const { h, button } = ui.dom, K = P.kingdom, el = h('div', { class: 'pg-hall scroll' });
  function card(kind, c) {
    const s = K.state(kind, c.id), chosen = kind === 'start' ? save.data.boon === c.id : kind === 'banner' ? save.data.banner === c.id : false, pick = s.open && (kind === 'start' || kind === 'banner'); let foot;
    if (s.open) foot = pick ? button('btn' + (chosen ? ' quiet' : ''), chosen ? `${c.name}, chosen` : `Choose ${c.name}`, chosen ? 'Chosen' : 'Choose', () => act(kind === 'start' ? K.setBoon(chosen ? null : c.id) : K.setBanner(c.id), () => { if (kind === 'banner') P.heraldry.apply(); })) : h('span', { class: 'pg-yours' }, 'Yours');
    else if (s.ready && s.cost) { const poor = P.renown < s.cost; foot = button('btn', `Seal ${c.name} for ${s.cost} renown`, `Seal for ${s.cost}${ui.icon('renown')}`, () => act(K.seal(kind, c.id))); if (poor) foot.setAttribute('aria-disabled', 'true'); }
    else foot = s.cost ? h('span', { class: 'pg-price', html: `then ${s.cost}${ui.icon('renown')}` }) : null;
    const cond = s.open ? null : h('div', { class: 'pg-cond' }, h('span', null, s.by ? s.text : s.ready ? 'The deed is done. It wants only your seal.' : s.need.text), !s.by && !s.ready && s.need.of > 1 ? h('i', { class: 'pg-bar', role: 'img', 'aria-label': `${num(Math.min(s.need.now, s.need.of))} of ${num(s.need.of)}` }, h('i', { style: `transform:scaleX(${Math.min(1, s.need.now / s.need.of)})` })) : null, !s.by && !s.ready && s.need.of > 1 ? h('small', null, `${num(Math.min(s.need.now, s.need.of))} of ${num(s.need.of)}`) : null);
    const face = kind === 'banner' ? h('i', { class: 'pg-cloth', style: `--a:#${c.cloth.toString(16).padStart(6, '0')};--b:#${c.trim.toString(16).padStart(6, '0')}`, html: '<svg viewBox="0 0 24 34" aria-hidden="true"><path class="a" d="M2 1h20v31l-10-6-10 6z"/><path class="b" d="M4.4 1v26.4M19.6 1v26.4M7.6 16.6v-6h1.8v1.4h1.7v-1.4h1.8v1.4h1.7v-1.4h1.8v6z"/></svg>' }) : h('i', { class: `pg-roundel${s.open ? ' known' : ''}`, html: ui.icon(c.icon) });
    return h('article', { class: `pg-charter pg-is-${kind}${s.open ? ' open' : s.ready ? ' ready' : ''}${chosen ? ' chosen' : ''}` }, face, h('div', null, h('h4', null, c.name), h('p', null, c.line), cond), h('footer', null, foot));
  }
  return { el, refresh() { const y = el.scrollTop; el.replaceChildren(...KINDS.map(([k, name, line]) => h('section', { class: 'pg-kind pg-is-' + k }, h('h3', null, name, h('small', null, line)), h('div', { class: 'pg-cards' }, CHARTERS[k].map((c) => card(k, c)))))); el.scrollTop = y; } };
}

export function createDeeds(game, P, save, ui) {
  const { h } = ui.dom, K = P.kingdom, el = h('div', { class: 'pg-hall scroll' });
  return { el, refresh() {
    const d = save.data, k = K.facts(), y = el.scrollTop, bar = (a, b) => h('i', { class: 'pg-bar' }, h('i', { style: `transform:scaleX(${Math.min(1, a / b)})` }));
    const oaths = d.oaths.on.map((o) => { const q = OATHS.find((x) => x.id === o.id); return h('article', { class: 'pg-oath' }, h('h4', null, q.name), h('p', null, q.line.replace('{of}', num(q.of))), bar(o.n, q.of), h('footer', null, h('small', null, `${num(Math.min(o.n, q.of))} of ${num(q.of)}`), h('b', { html: `${q.pay}${ui.icon('renown')}` }))); });
    const deeds = DEEDS.map((q) => { const got = d.deeds[q.id], [now, of] = q.at(k); return h('article', { class: 'pg-deed' + (got ? ' got' : '') }, h('i', { class: 'pg-medal', html: ui.icon(q.icon) }), h('div', null, h('h4', null, q.name), h('p', null, q.line), got ? h('small', null, when(got)) : of > 1 ? h('div', { class: 'pg-way' }, bar(now, of), h('small', null, `${num(Math.min(now, of))} of ${num(of)}`)) : null), h('b', { html: `${q.pay}${ui.icon('renown')}` })); });
    el.replaceChildren(h('section', { class: 'pg-kind' }, h('h3', null, 'Oaths', h('small', null, d.oaths.done ? `Three at a time. ${plural(d.oaths.done, 'oath')} kept so far.` : 'Three at a time. A kept oath makes room for another, and they count across sieges.')), h('div', { class: 'pg-oaths' }, oaths)), h('section', { class: 'pg-kind' }, h('h3', null, 'Deeds', h('small', null, `${Object.keys(d.deeds).length} of ${DEEDS.length} written in the book.`)), h('div', { class: 'pg-deeds' }, deeds))); el.scrollTop = y;
  } };
}

export function createChronicle(game, P, save, ui) {
  const { h } = ui.dom, K = P.kingdom, el = h('div', { class: 'pg-hall pg-chron scroll' });
  const dl = (rows) => h('dl', null, rows.map(([a, b]) => h('div', null, h('dt', null, a), h('dd', null, b))));
  return { el, refresh() {
    const d = save.data, s = K.stat, total = Object.values(d.earned).reduce((a, b) => a + b, 0), most = Math.max(1, ...Object.values(d.earned));
    const best = DIFFICULTIES.map((q) => [q.name, d.best[q.id] ? plural(d.best[q.id], 'night') : 'none']);
    const met = Object.keys(FACTION).map((f) => { const q = d.factions[f]; return h('div', { class: 'pg-foe' + (q ? '' : ' un') }, h('i', { html: ui.icon(FACTION[f][1]) }), h('b', null, q ? FACTION[f][0] : 'Not yet seen'), h('small', null, q ? `${plural(q.nights, 'night')} survived, ${num(q.kills)} slain, ${plural(q.bosses, 'lord')} felled` : 'They are out there.')); });
    const runs = d.runs.length ? h('table', null, h('thead', null, h('tr', null, ['Siege', 'Hero', 'Nights', 'Slain', 'Renown'].map((t) => h('th', null, t)))), h('tbody', null, [...d.runs].reverse().slice(0, 8).map((r) => h('tr', null, h('td', null, `${when(r.t).replace(/ \d{4}$/, '')}, ${DIFFICULTIES.find((q) => q.id === r.difficulty).name}`), h('td', null, r.hero ? CHARTERS.hero.find((c) => c.id === r.hero).name.replace('The ', '') : ''), h('td', null, r.nights), h('td', null, num(r.kills)), h('td', null, num(r.renown)))))) : h('p', { class: 'pg-none' }, 'No siege has ended yet. The first page is still white.');
    el.replaceChildren(
      h('section', { class: 'pg-kind' }, h('h3', null, 'Longest sieges'), dl(best), h('h3', null, 'Who came'), h('div', { class: 'pg-foes' }, met)),
      h('section', { class: 'pg-kind' }, h('h3', null, 'The realm in numbers'), dl([['Sieges begun', num(s('runs'))], ['Nights survived', num(s('nights'))], ['Nights without a breach', num(s('held'))], ['Most of those in a row', num(Math.max(d.stats.streak, K.run ? K.run.streak : 0))], ['Foes slain', num(s('kills'))], ['By the heroes themselves', num(s('heroKills'))], ['Bosses felled', num(s('bosses'))], ['Gold earned', num(s('gold'))], ['Works raised', num(s('built'))], ['Towers lost', num(s('towersLost'))], ['Walls and gates broken', num(s('breaches'))], ['Spells cast', num(s('spells'))], ['Soldiers recruited', num(s('recruited'))], ['Soldiers fallen', num(s('fallen'))], ['Pieces found', num(s('items'))], ['Time on the walls', span(s('seconds'))]])),
      h('section', { class: 'pg-kind' }, h('h3', null, 'Where renown came from', h('small', null, `${num(total)} in all`)), h('div', { class: 'pg-src' }, Object.keys(SOURCE).filter((k) => d.earned[k] || k === 'nights').map((k) => h('div', null, h('span', null, SOURCE[k]), h('i', { class: 'pg-bar' }, h('i', { style: `transform:scaleX(${d.earned[k] / most})` })), h('b', null, num(d.earned[k]))))), h('h3', null, 'Last entries'), h('div', { class: 'pg-ledger' }, d.log.length ? [...d.log].reverse().slice(0, 7).map((e) => h('div', { class: e.n < 0 ? 'out' : '' }, h('span', null, e.why), h('b', null, `${e.n > 0 ? '+' : '−'}${num(Math.abs(e.n))}`))) : h('p', { class: 'pg-none' }, 'Nothing written yet.')), h('h3', null, 'The last sieges'), runs));
  } };
}

// ---- where the kingdom is kept: state of the save, letters (export and import), the kingdom before this one, and beginning anew
export function createArchive(game, P, save, ui) {
  const { h, button, txt } = ui.dom, el = h('div', { class: 'pg-hall pg-arch scroll' }), out = h('textarea', { readonly: true, rows: 5, 'aria-label': 'Your kingdom as a letter', spellcheck: 'false' }), into = h('textarea', { rows: 5, 'aria-label': 'Paste a letter here', placeholder: 'Paste a letter here. It begins with CASTLE-SIEGE.', spellcheck: 'false' }), seen = h('div', { class: 'pg-seen', role: 'status' }), told = h('p', { class: 'pg-told', role: 'status' }), word = h('input', { type: 'text', 'aria-label': 'Type FORGET to begin anew', placeholder: 'FORGET', maxlength: 12, autocomplete: 'off' });
  const say = (t) => txt(told, t); let letter = null; const settings = () => ({ prefs: { ...ui.prefs }, quality: choice() });
  const choice = () => { try { return localStorage.getItem('cs_quality_choice'); } catch { return null; } };
  const brief = (d) => `${num(d.renown)} renown, ${plural(Object.values(d.research).reduce((a, b) => a + b, 0), 'level')} of technology, ${plural(Object.keys(d.relics).length, 'relic')}, ${plural(d.items.length, 'piece')} of equipment, longest siege ${plural(Math.max(0, ...Object.values(d.best)), 'night')}`;
  const copy = button('btn', 'Copy the letter', 'Copy', async () => { out.select(); let ok = false; try { await navigator.clipboard.writeText(out.value); ok = true; } catch { ok = document.execCommand?.('copy'); } say(ok ? 'The letter is copied. Keep it somewhere safe.' : 'Your browser would not copy it. Select the text and copy it by hand.'); });
  const file = button('btn quiet', 'Save the letter as a file', 'Save as file', () => { const a = h('a', { href: URL.createObjectURL(new Blob([out.value], { type: 'text/plain' })), download: 'castle-siege-kingdom.txt' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); say('The letter is saved among your downloads.'); });
  into.addEventListener('input', read); word.addEventListener('input', () => sync());
  function read() { const t = into.value.trim(); letter = null; if (!t) return seen.replaceChildren(); const r = save.unpack(t); if (!r.ok) return seen.replaceChildren(h('p', { class: 'bad' }, r.why)); letter = r; seen.replaceChildren(h('p', null, `This letter holds ${brief(r.data)}.`), button('btn', 'Take this kingdom', 'Let it take the place of mine', () => { apply(r); })); }
  function apply(r) { if (game.state.running) return say('Finish or leave the siege first. A kingdom cannot be exchanged under fire.'); save.replace(r.data); if (r.prefs) { Object.assign(ui.prefs, r.prefs); ui.savePrefs(); ui.applyAudio(); ui.applyShake(); ui.applyFps(); } if (r.quality) game.chooseQuality(r.quality); into.value = ''; letter = null; seen.replaceChildren(); refresh(); say('Done. The kingdom you had before is kept below, in case you miss it.'); }
  const forget = button('btn', 'Begin anew', 'Begin anew', () => { if (word.value.trim().toUpperCase() !== 'FORGET') return say('Type FORGET first. It is meant to be a little inconvenient.'); if (game.state.running) return say('Finish or leave the siege first.'); save.reset(); word.value = ''; refresh(); say('A new kingdom, and nothing in it. The old one is kept below until you begin anew again.'); });
  const sync = () => forget.setAttribute('aria-disabled', word.value.trim().toUpperCase() !== 'FORGET'); const status = h('div'), before = h('div');
  function refresh() {
    const d = save.data, s = save.state; out.value = save.pack(settings()); sync(); const p = save.previous();
    status.replaceChildren(h('p', { class: 'pg-state ' + s, html: `${ui.icon(s === 'ok' ? 'strongbox' : 'lock')}<span>${s === 'ok' ? 'Your kingdom is written down in this browser after every change.' : s === 'full' ? 'The browser’s store is full, so nothing new is written down. Copy the letter to keep your kingdom.' : 'This browser keeps nothing (a private window, perhaps). Your kingdom lives until you close the page. Copy the letter to keep it.'}</span>` }), h('dl', null, h('div', null, h('dt', null, 'Founded'), h('dd', null, when(d.founded))), h('div', null, h('dt', null, 'Holds'), h('dd', null, brief(d)))));
    before.replaceChildren(...(p ? [h('p', null, `Kept from before: ${brief(p)}.`), button('btn quiet', 'Return to the kingdom from before', 'Return to it', () => { if (game.state.running) return say('Finish or leave the siege first.'); save.replace(p); refresh(); say('Welcome back. The two kingdoms have changed places.'); })] : [h('p', { class: 'pg-none' }, 'Nothing. This is the first kingdom.')]));
  }
  el.append(h('section', { class: 'pg-kind' }, h('h3', null, 'This kingdom'), status, told, h('h3', null, 'The kingdom before'), before, h('h3', null, 'Begin anew'), h('p', null, 'Everything is forgotten: renown, technology, relics, equipment, heroes. Type FORGET if you mean it.'), h('div', { class: 'pg-row' }, word, forget)),
    h('section', { class: 'pg-kind' }, h('h3', null, 'Send it as a letter'), h('p', null, 'All of it as text, settings included. Paste it into another browser to go on there.'), out, h('div', { class: 'pg-row' }, copy, file), h('h3', null, 'Receive a letter'), into, seen));
  return { el, refresh, say };
}
