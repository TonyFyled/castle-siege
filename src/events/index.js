import { EV } from '@core/events.js';
import { clamp, makeRng } from '@core/utils.js';
import { BOOK, IDS, CLASH, MIX, WEATHER, strengthen, tell } from './book.js';
import { createSkies } from './skies.js';
import { createQuake } from './quake.js';
import { createKingdom } from './kingdom.js';
import { createPeople } from './people.js';
import { createEventsUI } from './ui.js';
import { defineSounds } from './sounds.js';
// ============================================================================
// EVENTS MANAGER — chooses what happens (weighted, seeded, never impossible), announces it, runs it, and takes every trace of it away again.
//   events.active            [{ id, name, icon, tier, left, dur, effects, note, choices … }]
//   events.trigger(id, { force, quiet })  start one; without force the usual rules apply        events.end(id)   events.is(id)
//   events.weather           'clear' | 'rain' | 'storm' | 'fog' | 'blizzard' | 'bloodmoon' | 'arcanestorm' | 'eclipse'
//   events.forecast()        what the scouts expect for the coming night: [{ id, name, icon, text }]
//   events.seed = n          same seed, same choices: same nights
// Each morning the day and the night after it are planned at once, so the forecast is always true. The bus carries EVENT_START / EVENT_END / EVENT_CHOICE.
// Handlers (skies, quake, kingdom) offer begin(e), step(e, h), stop(e) and undo their own work; mods live under 'event:<id>'.
// ============================================================================
const LIMIT = { squire: 1, knight: 2, king: 3, legend: 4 }, NIGHTLY = new Set(['dusk', 'night']);

export async function createEvents(game) {
  const { bus, mods } = game; defineSounds(game); const people = createPeople(game), handlers = {}, parts = [], active = [], past = [], boons = new Map(), lastAt = new Map(); let seed = 1, plan = null, planned = 0, dry = 0, uid = 0,  dayT = 0, nightT = 0, ui = null;
  const diff = () => game.progress?.difficulty || {}, freq = () => clamp(diff().events ?? 1, 0.4, 2), limit = () => LIMIT[diff().id] || 2, combos = () => diff().allowCombos ?? limit() > 2;
  const coming = () => (game.waves?.wave || 0) + (game.waves?.active || game.state?.phase === 'dusk' ? 0 : 1), faction = (n) => game.waves?.preview?.(n)?.faction || game.factions?.forWave?.(n)?.id || null;
  const find = (id) => { for (let i = 0; i < active.length; i++) if (active[i].id === id) return active[i]; return null; };
  const clash = (a, b) => a === b || CLASH[a]?.includes(b) || CLASH[b]?.includes(a) || (BOOK[a].group === 'sky' && BOOK[b].group === 'sky' && !MIX[a]?.includes(b));
  // things a story needs before it can be told
  function needs(id) { if (id === 'deserters' || id === 'plague') return (game.army?.units?.length || 0) >= 3 || game.defense.structures.filter((s) => s.kind === 'tower' && s.alive).length >= 2; if (id === 'caravan' || id === 'supplies' || id === 'reinforcements') return !game.world.gate.breached; return true; }

  const events = {
    active, past, people, handlers, get seed() { return seed; }, set seed(v) { seed = v >>> 0 || 1; plan = null; planned = 0; }, get plan() { return plan; }, get ui() { return ui; },
    get weather() { for (const e of active) if (BOOK[e.id].group === 'sky') return e.id; return 'clear'; },
    is: (id) => !!find(id), get: find, book: BOOK,
    allowed(id, n = coming()) { const b = BOOK[id]; if (!b || n < b.from || active.length >= limit() || (lastAt.has(id) && n - lastAt.get(id) < b.gap) || !needs(id)) return false; for (const e of active) if (clash(id, e.id) || (!combos() && BOOK[e.id].group === b.group)) return false; return true; },
    trigger(id, { force = false, quiet = false, mild = 1 } = {}) {
      const b = BOOK[id]; if (!b || !game.state?.playing || find(id)) return false; if (!force && !events.allowed(id)) return false;
      // two skies cannot hang over one castle: a forced one pushes the other away
      if (force && b.group === 'sky') for (const o of [...active]) if (clash(id, o.id)) finish(o, false);
      const power = clamp(freq(), 0.7, 1.6) * mild, bag = b.mods ? strengthen(b.mods, power) : null, night = b.group === 'sky';
      const e = { uid: ++uid, id, name: b.name, icon: b.icon, tier: b.tier, tone: b.tone, say: b.say, dur: b.dur, left: b.dur, power, night, dawn: !!b.rare, bag, effects: bag ? tell(bag) : [], note: '', hint: '', outcome: '', choices: null, chosen: null, hold: false, clock: null, rng: makeRng((seed * 131 + coming() * 7919 + IDS.indexOf(id) * 104729 + uid * 13) >>> 0), age: 0, t: 0, over: false, survived: false, quiet, data: {} };
      active.push(e); lastAt.set(id, coming()); if (bag) mods.set('event:' + id, bag); handlers[id].begin(e); if (b.rare) dry = 0; bus.emit(EV.EVENT_START, { event: e }); if (!quiet) ui?.announce(e); return true;
    },
    end(id) { const e = find(id); if (!e) return false; finish(e, true); return true; },
    // what an event leaves behind until the next dawn: good or bad, its own chip, its own mods
    boons, boon(id, o) { boons.set(id, { id, ...o, effects: tell(o.mods) }); mods.set('event:after:' + id, o.mods); ui?.refresh(); },
    // an event whose numbers change on the way
    rebag(e, bag) { e.bag = bag; e.effects = tell(bag); mods.set('event:' + e.id, bag); ui?.refresh(); }, changed(e) { ui?.changed(e); },
    // a decision on a card; the handler says what follows
    choose(id, key) { const e = find(id), c = e?.choices?.find((q) => q.key === key); if (!c || c.off?.()) return false; if (c.cost && !game.economy.spend(c.cost(), 'event')) { game.audio.play('uiDeny'); return false; } e.chosen = key; e.choices = c.stay ? e.choices.filter((q) => q !== c) : null; bus.emit(EV.EVENT_CHOICE, { event: e, choice: key }); c.run(); ui?.refresh(); return true; },
    forecast() { if (!plan || plan.n !== coming()) return []; const out = []; for (const s of plan.sky) if (!s.done) out.push({ id: s.id, name: BOOK[s.id].name, icon: BOOK[s.id].icon, text: BOOK[s.id].omen }); if (plan.quake && !plan.quake.done) out.push({ id: 'quake', name: 'Restless earth', icon: BOOK.quake.icon, text: BOOK.quake.omen }); return out; },
    // the odds as they stand for night n, as plain numbers (guide page, tests, balance)
    odds(n = coming()) { const f = freq(), out = { sky: n < 2 ? 0 : clamp((n === 2 ? 0.35 : 0.46) * f, 0, 0.8), rare: n < 6 ? 0 : clamp((0.12 + dry * 0.035) * f, 0, 0.5), day: n < 2 ? 0 : clamp((n === 2 ? 0.5 : 0.62) * f, 0, 0.9), quake: n < BOOK.quake.from || !ready('quake', n) ? 0 : clamp(0.1 * f, 0, 0.25) }; return out; },
    // ---- a siege that is closed and continued. What has begun and not yet paid begins once more, with the same dice; a caravan that has unloaded is gone
    keep(fresh) {
      const again = fresh ? [] : active.filter((e) => e.data.stage !== 'market'), last = [...lastAt].filter(([id]) => !again.some((e) => e.id === id)), log = [...active.filter((e) => !again.includes(e)).map((e) => ({ ...record(e, true, game.waves.wave + (fresh ? 0 : 1)), ...(e.data.paid ? { outcome: `${e.data.paid} gold delivered.` } : null) })), ...past].slice(0, 24), o = { seed, dry, uid: again.length ? Math.min(...again.map((e) => e.uid)) - 1 : uid, last, past: log }; if (fresh || !plan) return o;
      const p = structuredClone(plan); for (const e of again) { const b = BOOK[e.id].group === 'sky', L = b ? p.sky : p.day; let s = L.find((q) => q.id === e.id); if (!s) L.push((s = { id: e.id })); s.done = false; s.at = dayT + 1.5; if (b) s.start = 'day'; } return { ...o, plan: p, planned, dayT, boons: [...boons.values()].map(({ effects, ...b }) => b) };
    },
    restore(o) {
      if (!o) return; seed = o.seed >>> 0 || 1; dry = o.dry || 0; uid = o.uid || 0; lastAt.clear(); for (const [id, n] of o.last || []) if (BOOK[id]) lastAt.set(id, n); past.length = 0; for (const e of o.past || []) if (BOOK[e.id]) past.push(e); plan = null; planned = 0;
      if (o.plan) { const known = (s) => !!BOOK[s.id]; plan = { n: o.plan.n, sky: (o.plan.sky || []).filter(known), day: (o.plan.day || []).filter(known), quake: o.plan.quake || null }; planned = o.planned || 0; dayT = o.dayT || 0; } for (const b of o.boons || []) if (b.id && b.mods) events.boon(b.id, b);
    },
    planFor, fixedUpdate, update(dt, rdt) { people.update(dt); for (const p of parts) p.draw?.(dt); ui?.update(dt, rdt); },
    get parts() { return parts; }, get drawCalls() { let n = game.world.air?.drawCalls || 0; for (const p of [people, ...parts]) for (const m of p.meshes?.() || []) if (m.visible && m.count !== 0) n += m.castShadow ? 2 : 1; return n; },
    postInit() {
      parts.push(createSkies(game, events), createQuake(game, events), createKingdom(game, events, people)); for (const p of parts) Object.assign(handlers, p.handlers); people.postInit(); ui = createEventsUI(game, events);
      bus.on(EV.RUN_START, ({ resumed }) => { if (resumed) return; seed = game.manual ? 1 : 1 + ((Math.random() * 1e9) | 0); plan = null; planned = 0; });
      bus.on(EV.DAY, ({ resumed }) => { if (resumed) { ui.refresh(); return; } dayT = 0; for (const id of [...boons.keys()]) { boons.delete(id); mods.clear('event:after:' + id); } for (const p of parts) p.dawn?.(); for (const e of [...active]) if (e.night) finish(e, true); makePlan(); });
      bus.on(EV.STATE, ({ to }) => { if (to === 'dusk') { nightT = 0; for (const e of [...active]) handlers[e.id].dusk?.(e); if (plan) for (const s of plan.sky) if (!s.done && s.start === 'dusk') launch(s); } else if (to === 'dawn') { for (const e of [...active]) if (e.night || e.id === 'quake') e.left = Math.min(e.left, 3); } else if (to === 'gameover') for (const e of [...active]) finish(e, false); });
    },
    reset() { while (active.length) finish(active[active.length - 1], false, true); mods.clearGroup('event:'); boons.clear(); past.length = 0; lastAt.clear(); plan = null; planned = 0; dry = 0; uid = 0; dayT = nightT = 0; people.reset(); for (const p of parts) p.reset?.(); ui?.reset(); },
  };

  // ---- choosing ----------------------------------------------------------------
  function ready(id, n) { return n >= BOOK[id].from && !(lastAt.has(id) && n - lastAt.get(id) < BOOK[id].gap); }
  function draw(rng, group, n, f, rare) {
    const L = []; let sum = 0; for (const id of IDS) { const b = BOOK[id]; if (b.group !== group || !!b.rare !== !!rare || !ready(id, n) || !needs(id)) continue; const w = b.weight * (b.fit?.[f] || 1) * (n - (lastAt.get(id) ?? n - 9) > 4 ? 1.25 : 1); L.push(id, w); sum += w; } if (!L.length) return null; let r = rng() * sum; for (let i = 0; i < L.length; i += 2) if ((r -= L[i + 1]) <= 0) return L[i]; return L[L.length - 2];
  }
  function planFor(n) {
    const rng = makeRng((seed * 2654435761 + n * 40503) >>> 0), o = events.odds(n), f = faction(n), p = { n, sky: [], day: [], quake: null }; for (let i = 0; i < 3; i++) rng(); const boss = !!game.waves?.preview?.(n)?.boss;
    const a = rng(), b = rng(), c = rng(), d = rng(), e = rng(), g = rng();
    let sky = a < o.rare ? draw(rng, 'sky', n, f, true) : null; if (!sky && b < o.sky) sky = draw(rng, 'sky', n, f, false); if (sky) p.sky.push({ id: sky, start: BOOK[sky].rare || c < 0.62 ? 'dusk' : 'day', at: 5 + 14 * d, mild: n < 3 ? 0.6 : 1 });
    if (sky && combos() && MIX[sky] && g < 0.3) { const m = MIX[sky].find((q) => ready(q, n) && !BOOK[q].rare); if (m) p.sky.push({ id: m, start: 'dusk', at: 0, mild: 0.8 }); }
    if (e < o.day) { const id = draw(rng, 'day', n, f, false); if (id) p.day.push({ id, at: 4 + 6 * rng() }); if (id && combos() && rng() < 0.35) { const two = draw(rng, 'day', n, f, false); if (two && two !== id && !clash(two, id)) p.day.push({ id: two, at: 30 + 14 * rng() }); } }
    // the earth never shakes on a boss night or under a rare sky: one catastrophe is enough
    if (!boss && !(sky && BOOK[sky].rare) && rng() < o.quake) p.quake = { id: 'quake', at: 14 + 34 * rng() }; return p;
  }
  function makePlan() { const n = coming(); if (planned === n) return; planned = n; plan = planFor(n); if (n >= 6) dry++; ui?.refresh(); }
  function launch(s) { s.done = true; events.trigger(s.id, { mild: s.mild || 1 }); }

  // ---- running -----------------------------------------------------------------
  const record = (e, survived, night) => ({ id: e.id, name: e.name, icon: e.icon, night, outcome: e.outcome || (survived ? BOOK[e.id].group === 'day' ? 'It is over.' : 'Weathered.' : 'Cut short.') });
  function finish(e, survived, hard = false) {
    const i = active.indexOf(e); if (i < 0) return; active.splice(i, 1); e.over = true; e.survived = survived; e.choices = null; mods.clear('event:' + e.id); handlers[e.id].stop(e, hard); past.unshift(record(e, survived, coming() - (game.state.phase === 'day' ? 1 : 0))); if (past.length > 24) past.pop();
    if (!hard) { bus.emit(EV.EVENT_END, { event: e }); ui?.farewell(e); }
  }
  function fixedUpdate(h) {
    const st = game.state; if (!st.playing) return; const night = NIGHTLY.has(st.phase); if (st.phase === 'day') { dayT += h; if (plan && plan.n === coming()) { for (const s of plan.sky) if (!s.done && s.start === 'day' && dayT > s.at) launch(s); for (const s of plan.day) if (!s.done && dayT > s.at) launch(s); } } else if (st.phase === 'night') { nightT += h; if (plan?.quake && !plan.quake.done && nightT > plan.quake.at) launch(plan.quake); }
    people.fixedUpdate(h); for (const p of parts) p.step?.(h);
    for (let i = active.length - 1; i >= 0; i--) { const e = active[i]; if (!e) continue; e.age += h; handlers[e.id].step?.(e, h); if (e.over) continue; if (e.hold || (e.night && !night && st.phase !== 'dawn')) continue; e.left -= h; if (e.left <= 0) { e.left = 0; if (handlers[e.id].timeout) { handlers[e.id].timeout(e); if (e.over || e.left > 0) continue; } finish(e, true); } }
  }
  events.finish = finish; return events;
}
export { WEATHER };
