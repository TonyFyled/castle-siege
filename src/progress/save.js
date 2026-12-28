import { DIFFICULTIES } from './difficulty.js';
import { NODES } from './tree.js';
import { RELICS } from './relicbook.js';
import { ITEMS, SLOTS, MAX_LEVEL } from './itembook.js';
import { BANNERS, BOONS } from './charters.js';
import { DEEDS, OATHS } from './deedbook.js';
// ============================================================================
// THE KINGDOM'S MEMORY — everything that outlives a siege, under one localStorage key.
//  · every change goes through commit(fn): take in what another tab may have written, change, write. Nothing is lost between tabs
//  · each field is checked on its own when it is read; a bad one falls back to its default and the rest survives
//  · an unreadable save is set aside (never overwritten silently) and the last good copy takes its place
//  · without storage (private mode) the same object simply lives in memory until the page closes
// ============================================================================
export const VERSION = 1, KEY = 'cs_kingdom', BACKUP = 'cs_kingdom_backup', DAMAGED = 'cs_kingdom_damaged', PREVIOUS = 'cs_kingdom_previous';
export const SOURCES = ['nights', 'bosses', 'milestones', 'challenges', 'factions', 'events', 'salvage', 'other'];
export const STATS = ['runs', 'defeats', 'nights', 'held', 'kills', 'bosses', 'gold', 'built', 'towersLost', 'breaches', 'spells', 'meteors', 'streak', 'recruited', 'fallen', 'heroKills', 'heroFalls', 'abilities', 'ultimates', 'events', 'items', 'melted', 'reforged', 'raised', 'seconds', 'weakHits'];
export const HEROES = ['warlord', 'archmage', 'ranger', 'paladin'], FACTIONS = ['iron', 'undead', 'orc', 'infernal'];
export const MAX_ITEMS = 80, LOG = 60, RUNS = 12;
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo = 0, hi = 1e9) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : null);

export function blank() {
  return {
    v: VERSION, rev: 0, id: Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36), founded: Date.now(), at: Date.now(),
    renown: 0, earned: Object.fromEntries(SOURCES.map((k) => [k, 0])), log: [], research: {}, unlocks: {}, heroes: {}, relics: {}, altar: [null, null], items: [], uid: 1,
    equip: {}, luck: { dry: 0, plain: 0, boss: 0 }, difficulty: 'knight', boon: null, banner: 'crimson', best: Object.fromEntries(DIFFICULTIES.map((d) => [d.id, 0])),
    stats: Object.fromEntries(STATS.map((k) => [k, 0])), factions: {}, deeds: {}, oaths: { on: [], done: 0, last: [] }, runs: [], seen: {}, bags: {},
  };
}
// ---- one check per field: returns the clean value, or undefined when the stored one is unusable
const table = (keys, lo, hi) => (v, def) => { if (!isObj(v)) return undefined; const o = { ...def }; for (const k of keys) { const n = int(v[k], lo, hi); if (n !== null) o[k] = n; } return o; };
const text = (v, n = 90) => (typeof v === 'string' ? v.slice(0, n) : '');
const opt = (v, ...a) => int(v, ...a) ?? undefined;
const CHECK = {
  id: (v) => (typeof v === 'string' && v.length < 40 ? v : undefined), founded: (v) => opt(v, 0, 1e14), at: (v) => opt(v, 0, 1e14), rev: (v) => opt(v),
  renown: (v) => opt(v), uid: (v) => opt(v, 1), earned: table(SOURCES), stats: table(STATS), best: table(DIFFICULTIES.map((d) => d.id), 0, 9999), luck: table(['dry', 'plain', 'boss'], 0, 99),
  log: (v) => (Array.isArray(v) ? v.filter(isObj).slice(-LOG).map((e) => ({ t: int(e.t, 0, 1e14) || 0, n: int(e.n, -1e9) || 0, why: text(e.why), src: SOURCES.includes(e.src) || e.src === 'spent' ? e.src : 'other' })) : undefined),
  research: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const n of NODES) { const l = int(v[n.id], 0, n.max); if (l) o[n.id] = l; } return o; },
  unlocks: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const k in v) if (v[k] && /^(hero|class|structure|formation|start|banner|altar):\w+$/.test(k)) o[k] = 1; return o; },
  heroes: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const id of HEROES) if (isObj(v[id])) o[id] = sheet(v[id]); return o; },
  relics: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const r of RELICS) if (v[r.id]) o[r.id] = int(v[r.id], 1, 1e14) || 1; return o; },
  altar: (v) => (Array.isArray(v) ? [0, 1].map((i) => (RELICS.some((r) => r.id === v[i]) ? v[i] : null)) : undefined),
  items: (v) => { if (!Array.isArray(v)) return undefined; const seen = new Set(), o = []; for (const i of v) { if (!isObj(i) || !ITEMS.some((d) => d.id === i.id)) continue; const uid = int(i.uid, 1); if (!uid || seen.has(uid) || o.length >= MAX_ITEMS) continue; seen.add(uid); o.push({ uid, id: i.id, level: int(i.level, 0, MAX_LEVEL) || 0, ...(i.fresh ? { fresh: 1 } : {}) }); } return o; },
  equip: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const id of HEROES) if (isObj(v[id])) { o[id] = {}; for (const s of SLOTS) if (s === 'relic' ? typeof v[id][s] === 'string' : int(v[id][s], 1)) o[id][s] = v[id][s]; } return o; },
  difficulty: (v) => (DIFFICULTIES.some((d) => d.id === v) ? v : undefined), boon: (v) => (v === null || BOONS.some((b) => b.id === v) ? v : undefined), banner: (v) => (BANNERS.some((b) => b.id === v) ? v : undefined),
  factions: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const f of FACTIONS) if (isObj(v[f])) o[f] = { nights: int(v[f].nights) || 0, bosses: int(v[f].bosses) || 0, kills: int(v[f].kills) || 0 }; return o; },
  deeds: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const d of DEEDS) if (v[d.id]) o[d.id] = int(v[d.id], 1, 1e14) || 1; return o; },
  oaths: (v) => { if (!isObj(v)) return undefined; const ok = (q) => isObj(q) && OATHS.some((d) => d.id === q.id); return { on: (Array.isArray(v.on) ? v.on : []).filter(ok).slice(0, 3).map((q) => ({ id: q.id, n: int(q.n) || 0 })), done: int(v.done) || 0, last: (Array.isArray(v.last) ? v.last : []).filter((q) => typeof q === 'string').slice(-4) }; },
  runs: (v) => (Array.isArray(v) ? v.filter(isObj).slice(-RUNS).map((r) => ({ t: int(r.t, 0, 1e14) || 0, nights: int(r.nights, 0, 9999) || 0, kills: int(r.kills) || 0, renown: int(r.renown) || 0, hero: HEROES.includes(r.hero) ? r.hero : null, difficulty: DIFFICULTIES.some((d) => d.id === r.difficulty) ? r.difficulty : 'knight', end: r.end === 'abandoned' ? 'abandoned' : 'defeat' })) : undefined),
  seen: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const k in v) if (v[k] && k.length < 40) o[k] = 1; return o; },
  bags: (v) => { if (!isObj(v)) return undefined; const o = {}; for (const k in v) if (isObj(v[k]) && k.length < 40) o[k] = v[k]; return o; },
};
// a hero's sheet: the four fields of the contract are checked, simple extras of the heroes' own are kept
function sheet(v) {
  const o = { level: int(v.level, 1, 999) || 1, xp: typeof v.xp === 'number' && Number.isFinite(v.xp) && v.xp >= 0 ? v.xp : 0, points: int(v.points, 0, 999) || 0, skills: {} };
  for (const k in v) if (!(k in o) && ['string', 'number', 'boolean'].includes(typeof v[k])) o[k] = v[k];
  if (isObj(v.skills)) for (const k in v.skills) { if (v.skills[k] === true) o.skills[k] = true; else { const n = int(v.skills[k], 0, 99); if (n) o.skills[k] = n; } } return o;
}
// a raw object of any age → a sound kingdom. repairs lists the fields that had to be reset
export function sound(raw) {
  const out = blank(), repairs = [];
  for (const k in CHECK) { if (raw[k] === undefined) continue; let v; try { v = CHECK[k](raw[k], out[k]); } catch { v = undefined; } if (v === undefined) repairs.push(k); else out[k] = v; }
  // what the fields say about each other: numbers never reused, one place per piece, nothing worn that is not owned
  for (const i of out.items) out.uid = Math.max(out.uid, i.uid + 1); const placed = new Set();
  for (const id in out.equip) for (const s of SLOTS) { const u = out.equip[id][s]; if (u === undefined) continue; const it = s === 'relic' ? out.relics[u] : out.items.find((i) => i.uid === u && ITEMS.find((d) => d.id === i.id).slot === s); if (!it || placed.has(u)) delete out.equip[id][s]; else placed.add(u); }
  out.altar = out.altar.map((r) => { if (!r || !out.relics[r] || placed.has(r)) return null; placed.add(r); return r; }); return { data: out, repairs };
}
// ---- older saves: each step lifts a save by one version. Version 0 is the game before the kingdom, which only remembered the longest siege (in cs_prefs)
const LIFT = { 0: (o) => ({ ...o, v: 1 }) };
export function lift(raw) { let o = raw, v = int(raw.v) ?? 0; while (v < VERSION) { o = LIFT[v](o); v++; } return o; }

export function createSave({ onChange, onAdopt }) {
  let store = null, state = 'ok'; try { store = window.localStorage; store.setItem('__cs_probe', '1'); store.removeItem('__cs_probe'); } catch (e) { state = store && /quota|full/i.test(`${e?.name} ${e?.message}`) ? 'full' : 'none'; }
  const get = (k) => { try { return store ? store.getItem(k) : null; } catch { return null; } }, drop = (k) => { try { store?.removeItem(k); } catch { /* nothing to do */ } };
  const put = (k, s) => { if (!store || state === 'none') return false; try { store.setItem(k, s); return true; } catch { return false; } };
  const parse = (s) => { try { const o = JSON.parse(s); return isObj(o) ? o : null; } catch { return null; } };
  let last = null, D = null, notice = null, sent = '', depth = 0; const own = () => JSON.stringify([D.bags, D.heroes]);
  function read() {                                    // once, when the page loads
    const raw = get(KEY); last = raw;
    if (raw === null) { const p = parse(get('cs_prefs') || ''); return sound(lift({ best: { knight: (p && int(p.best, 0, 999)) || 0 } })).data; }
    const o = parse(raw);
    if (!o) {
      put(DAMAGED, raw); const b = parse(get(BACKUP) || '');
      if (b) { const { data } = sound(lift(b)); notice = { kind: 'restored', at: data.at }; return data; } notice = { kind: 'lost' }; return blank();
    }
    const newer = (int(o.v) ?? 0) > VERSION, { data, repairs } = sound(lift(o)); if (newer || repairs.length) { put(DAMAGED, raw); notice = newer ? { kind: 'newer' } : { kind: 'repaired', fields: repairs }; } else put(BACKUP, raw); return data;
  }
  // copy b into a without replacing the objects other systems hold on to
  function fill(a, b) { for (const k of Object.keys(a)) if (!(k in b)) delete a[k]; for (const k in b) if (isObj(b[k]) && isObj(a[k])) fill(a[k], b[k]); else a[k] = b[k]; return a; }
  // keys both tabs know: mine wins; keys only the other one knows are kept
  function join(mine, theirs) { const o = { ...theirs }; for (const k in mine) o[k] = isObj(mine[k]) && isObj(theirs[k]) ? join(mine[k], theirs[k]) : mine[k]; return o; }
  const rank = (q) => (q.level || 1) * 1e7 + (q.xp || 0);
  function adopt() {
    const raw = get(KEY); if (raw === last || raw === null) return false; const o = parse(raw); if (!o) return false; last = raw; if ((int(o.v) ?? 0) > VERSION) put(DAMAGED, raw);      // written by a newer game in another tab: kept whole, aside
    const { data } = sound(lift(o)), same = data.id === D.id, heroes = same ? { ...data.heroes } : data.heroes;
    if (same) for (const id in D.heroes) if (!heroes[id] || rank(D.heroes[id]) >= rank(heroes[id])) heroes[id] = D.heroes[id];      // a hero never loses levels
    const h = structuredClone(heroes), b = structuredClone(same ? join(D.bags, data.bags) : data.bags); for (const k in data) if (k !== 'bags' && k !== 'heroes') D[k] = data[k]; fill(D.heroes, h); fill(D.bags, b); onAdopt?.(); return true;
  }
  function write() {
    D.v = VERSION; D.rev++; D.at = Date.now(); if (D.log.length > LOG) D.log.splice(0, D.log.length - LOG); if (D.runs.length > RUNS) D.runs.splice(0, D.runs.length - RUNS); sent = own(); if (state === 'none') return false;
    const s = JSON.stringify(D); let ok = put(KEY, s); if (!ok) { for (const k of [BACKUP, PREVIOUS, DAMAGED]) drop(k); ok = put(KEY, s); }      // copies are worth less than the kingdom itself
    if (ok) last = s; state = ok ? 'ok' : 'full'; return ok;
  }
  const S = {
    get data() { return D; }, get state() { return state; }, get notice() { return notice; }, clearNotice() { notice = null; },
    commit(fn) { if (depth) return fn(D); depth++; let r; try { adopt(); r = fn(D); } finally { depth--; } write(); onChange?.(); return r; },
    // bags and hero sheets are changed in place by their owners: written only when something really differs
    flush() { if (own() !== sent) S.commit(() => {}); },
    hero: (id) => (D.heroes[id] ||= sheet({})),
    bag(key, defaults = {}) { const b = (D.bags[key] ||= {}); for (const k in defaults) { const d = defaults[k], v = b[k]; if (v === undefined || v === null || typeof v !== typeof d || Array.isArray(v) !== Array.isArray(d)) b[k] = structuredClone(d); } return b; },
    // ---- letters: a kingdom as text. Prefix, checksum, then the save itself in base64
    pack(extra = {}) { const u = new TextEncoder().encode(JSON.stringify({ kingdom: D, ...extra })); let s = ''; for (let i = 0; i < u.length; i += 4096) s += String.fromCharCode(...u.subarray(i, i + 4096)); const b = btoa(s); return `CASTLE-SIEGE.${sum(b)}.${b}`; },
    unpack(t) {
      const m = String(t).replace(/\s+/g, '').match(/^CASTLE-SIEGE\.([0-9a-z]+)\.([A-Za-z0-9+/=]+)$/); if (!m) return { ok: false, why: 'This is not a kingdom letter. It begins with CASTLE-SIEGE.' };
      if (sum(m[2]) !== m[1]) return { ok: false, why: 'The letter is incomplete, or was changed on the way. Copy all of it and try again.' };
      try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)))); if (!isObj(o.kingdom)) throw new Error('empty'); return { ok: true, data: sound(lift(o.kingdom)).data, prefs: isObj(o.prefs) ? o.prefs : null, quality: typeof o.quality === 'string' ? o.quality : null }; } catch { return { ok: false, why: 'The letter could not be read.' }; }
    },
    // another kingdom takes the place of this one; this one is kept as the previous kingdom
    replace(data) { adopt(); put(PREVIOUS, JSON.stringify(D)); const rev = D.rev, h = structuredClone(data.heroes), b = structuredClone(data.bags); for (const k in data) if (k !== 'heroes' && k !== 'bags') D[k] = data[k]; fill(D.heroes, h); fill(D.bags, b); D.rev = rev; write(); onAdopt?.(); onChange?.(); },
    reset() { S.replace(blank()); },
    previous() { const o = parse(get(PREVIOUS) || ''); return o ? sound(lift(o)).data : null; }, damaged: () => get(DAMAGED),
  };
  D = read(); sent = own();
  addEventListener('storage', (e) => { if (e.key === KEY && e.newValue && adopt()) onChange?.(); });
  addEventListener('pagehide', () => S.flush()); document.addEventListener('visibilitychange', () => { if (document.hidden) S.flush(); });
  return S;
}
function sum(s) { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) a = Math.imul(a ^ s.charCodeAt(i), 0x01000193); return (a >>> 0).toString(36); }
