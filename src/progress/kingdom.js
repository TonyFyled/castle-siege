import { EV } from '@core/events.js';
import { FACTIONS, MAX_ITEMS } from './save.js';
import { NODES, nodeById } from './tree.js';
import { RELICS, relicById, relicBag } from './relicbook.js';
import { ITEMS, itemById, itemBag, canWear, reforgeCost, meltValue, odds, dropChance, PITY, MAX_LEVEL, RARITY } from './itembook.js';
import { CHARTERS, ALTAR2 } from './charters.js';
import { DEEDS, OATHS } from './deedbook.js';
import { DIFFICULTIES, difficultyById, difficultyMods, difficultyOpen, bestOn } from './difficulty.js';
// ============================================================================
// THE KINGDOM — rules of everything permanent: renown, research, charters, relics, equipment, deeds, oaths, difficulty.
// Changes the save only through save.commit, touches the running siege only through game.mods and the public APIs of the other systems.
//   notes(kind, data) tells the pages and the herald what happened: 'renown' 'deed' 'oath' 'relic' 'item' 'open' 'refused'
// ============================================================================
export const NIGHT_PAY = (n) => 8 + 2 * n, HELD_PAY = (n) => 2 + Math.round(n / 2), BOSS_PAY = (n) => 20 + 2 * n, EVENT_PAY = { 2: 6, 3: 12 }, FOUND_PAY = 12, RECORD_PAY = 4;
const HARD = new Set(['storm', 'blizzard', 'quake', 'plague', 'sabotage']), GRAVE = new Set(['bloodmoon', 'arcanestorm', 'eclipse']);
const pickBy = (list, w, rnd) => { let s = 0; for (const x of list) s += w(x); let r = rnd() * s; for (const x of list) if ((r -= w(x)) <= 0) return x; return list[list.length - 1] || null; };

export function createKingdom(game, save, notes) {
  const { bus, mods } = game, D = () => save.data, refuse = (reason) => ({ ok: false, reason }), done = (o = {}) => ({ ok: true, ...o });
  const tally = {}; let run = null, waiting = false, rnd = Math.random;           // tally: what happened since the last write
  const count = (k, n = 1) => { tally[k] = (tally[k] || 0) + n; }, stat = (k) => (D().stats[k] || 0) + (k === 'streak' ? 0 : tally[k] || 0);
  const playing = () => game.state.playing, night = () => game.state.phase === 'night', heroId = () => game.hero?.id || 'warlord';
  const difficulty = () => difficultyById(run ? run.difficulty : D().difficulty);

  // ================================================================ renown
  // flat = paid as written (deeds, salvage); everything earned in the field is multiplied by difficulty and heralds
  function earn(n, why, src = 'other', flat = false) {
    const a = Math.round(flat ? n : n * mods.mul('renown.gain') * difficulty().renown); if (!(a > 0)) return 0;
    save.commit((d) => { d.renown += a; d.earned[src] = (d.earned[src] || 0) + a; d.log.push({ t: Date.now(), n: a, why, src }); });
    if (run) { run.renown += a; run.lines.push({ why, n: a, src }); } bus.emit(EV.RENOWN, { amount: a, total: D().renown, reason: why }); notes('renown', { n: a, why, src }); return a;
  }
  const pay = (d, n, why) => { d.renown -= n; d.log.push({ t: Date.now(), n: -n, why, src: 'spent' }); };

  // ================================================================ facts for conditions
  function facts() {
    const d = D(), st = {}; for (const k in d.stats) st[k] = stat(k); const own = new Set(d.items.map((i) => i.id));
    return { best: Math.max(...DIFFICULTIES.map((q) => d.best[q.id] || 0)), bestOf: d.best, stats: st, deeds: d.deeds, unlocks: d.unlocks, factions: d.factions, relics: Object.keys(d.relics).length, streak: Math.max(d.stats.streak || 0, run ? run.streak : 0), legendary: d.seen.legendary || [...own].some((i) => itemById(i).r === 4) ? 1 : 0, reforged3: d.seen.reforged3 || d.items.some((i) => i.level >= MAX_LEVEL) ? 1 : 0, levels: Object.values(d.research).reduce((a, b) => a + b, 0) };
  }

  // ================================================================ research
  const level = (id) => D().research[id] || 0, reqOk = (n) => n.req.every(([id, l]) => level(id) >= l);
  const research = {
    level, has: (id) => level(id) > 0, nodes: NODES, max: (id) => nodeById(id)?.max || 0,
    cost: (id) => { const n = nodeById(id); return n && level(id) < n.max ? n.cost[level(id)] : null; },
    missing: (id) => (nodeById(id)?.req || []).filter(([q, l]) => level(q) < l),
    status(id) { const n = nodeById(id); if (!n) return 'locked'; if (level(id) >= n.max) return 'owned'; if (!reqOk(n)) return 'locked'; return D().renown >= n.cost[level(id)] ? 'available' : 'poor'; },
    // when does a level bought now begin to work?
    takes(id) { const n = nodeById(id); return !playing() ? 'now' : n.next ? 'next' : night() ? 'dawn' : 'now'; },
    affordable: () => NODES.filter((n) => research.status(n.id) === 'available').length,
    buy(id) {
      const n = nodeById(id); if (!n) return refuse('There is no such study.');
      const r = save.commit((d) => { const l = d.research[id] || 0; if (l >= n.max) return refuse(`${n.name} is mastered.`); const m = research.missing(id); if (m.length) return refuse(`First learn ${m.map(([q, k]) => `${nodeById(q).name}${k > 1 ? ' ' + 'I'.repeat(k) : ''}`).join(' and ')}.`); const c = n.cost[l]; if (d.renown < c) return refuse(`${n.name} costs ${c} renown. You are ${c - d.renown} short.`); pay(d, c, n.name); d.research[id] = l + 1; return done({ level: l + 1, cost: c, takes: research.takes(id) }); });
      if (!r.ok) return r; bus.emit(EV.RESEARCH, { id, level: r.level }); reapply(); check(); return r;
    },
  };
  const strip = (bag) => { const o = {}; for (const k in bag) if (!k.startsWith('unlock.')) o[k] = bag[k]; return o; };

  // ================================================================ charters
  const charter = (kind, id) => CHARTERS[kind]?.find((c) => c.id === (kind === 'formation' ? String(id).toLowerCase().replace(/[^a-z]/g, '') : id)) || null;
  function unlocked(kind, id) {
    const c = charter(kind, id); if (!c) return true; if (c.by) return level(c.by[0]) >= c.by[1]; if (!c.need && !c.cost) return true;
    return c.cost ? !!D().unlocks[`${kind}:${id}`] : c.need(facts()).ok;
  }
  const state = (kind, id) => { const c = charter(kind, id); if (!c || unlocked(kind, id)) return { open: true }; if (c.by) return { open: false, by: c.by, text: `Learn ${nodeById(c.by[0]).name} in the technology tree.` }; const n = c.need ? c.need(facts()) : { ok: true }; return { open: false, need: n, cost: c.cost || 0, ready: n.ok, text: n.ok ? `Ready to be sealed for ${c.cost} renown.` : `${n.text}${n.of > 1 ? ` (${Math.min(n.now, n.of).toLocaleString('en-US')} of ${n.of.toLocaleString('en-US')})` : ''}${c.cost ? `, then ${c.cost} renown` : ''}.` }; };
  function seal(kind, id) {
    const c = charter(kind, id); if (!c || !c.cost) return refuse('There is nothing to seal here.');
    const r = save.commit((d) => { if (unlocked(kind, id)) return refuse('Already yours.'); const n = c.need ? c.need(facts()) : { ok: true }; if (!n.ok) return refuse(`${n.text} first.`); if (d.renown < c.cost) return refuse(`${c.name} costs ${c.cost} renown. You are ${c.cost - d.renown} short.`); pay(d, c.cost, c.name); d.unlocks[`${kind}:${id}`] = 1; return done(); });
    if (r.ok) { notes('open', { kind, id, name: c.name, icon: c.icon }); check(); } return r;
  }

  // ================================================================ relics: two altars, one belt per hero
  const altarOpen = (i) => i === 0 || !!D().unlocks['altar:second'];
  const whereIs = (id) => { const d = D(), a = d.altar.indexOf(id); if (a >= 0) return { altar: a }; for (const h in d.equip) if (d.equip[h].relic === id) return { hero: h }; return null; };
  const active = () => [...D().altar.filter(Boolean), D().equip[heroId()]?.relic].filter(Boolean);
  const quarrel = (id) => { const f = relicById(id)?.foe; return f && whereIs(f) ? `${relicById(id).name} will not share a roof with the ${relicById(f).name}. Take that one down first.` : null; };
  const lift = (d, id) => { d.altar = d.altar.map((r) => (r === id ? null : r)); for (const h in d.equip) if (d.equip[h].relic === id) delete d.equip[h].relic; };
  const relics = {
    all: RELICS, owned: (id) => !!D().relics[id], where: whereIs, active, altarOpen, quarrel,
    place(id, i) {
      const r = save.commit((d) => { if (!d.relics[id]) return refuse('You do not own this relic.'); if (!altarOpen(i)) return refuse('The second altar is still bare stone.'); const q = quarrel(id); if (q) return refuse(q); lift(d, id); d.altar[i] = id; return done({ takes: night() ? 'dawn' : 'now' }); });
      if (r.ok) reapply(); return r;
    },
    remove(id) { save.commit((d) => lift(d, id)); reapply(); return done(); },
    openAltar() { const r = save.commit((d) => { if (altarOpen(1)) return refuse('Already open.'); const n = ALTAR2.need(facts()); if (!n.ok) return refuse(`${n.text} first.`); if (d.renown < ALTAR2.cost) return refuse(`The second altar costs ${ALTAR2.cost} renown. You are ${ALTAR2.cost - d.renown} short.`); pay(d, ALTAR2.cost, 'The second altar'); d.unlocks['altar:second'] = 1; return done(); }); return r; },
    altarState: () => ({ open: altarOpen(1), cost: ALTAR2.cost, need: ALTAR2.need(facts()) }),
    missing: () => RELICS.filter((r) => !D().relics[r.id]),
    wares: (n = 1) => relics.missing().map((r) => [rnd(), r]).sort((a, b) => a[0] - b[0]).slice(0, n).map(([, r]) => ({ id: r.id, name: r.name, icon: r.icon, desc: r.short })),
    give(id, why) { const r = relicById(id); if (!r || D().relics[id]) return null; save.commit((d) => { d.relics[id] = Date.now(); }); if (run) run.relics.push(id); bus.emit(EV.RELIC, { id }); notes('relic', { relic: r, why }); check(); return r; },
  };

  // ================================================================ equipment
  const piece = (uid) => D().items.find((i) => i.uid === uid) || null, wearer = (uid) => { const e = D().equip; for (const h in e) for (const s in e[h]) if (e[h][s] === uid) return h; return null; };
  const items = {
    all: ITEMS, piece, wearer, spares: () => { const best = new Map(), out = []; for (const i of [...D().items].sort((a, b) => (wearer(b.uid) ? 1 : 0) - (wearer(a.uid) ? 1 : 0) || b.level - a.level)) if (best.has(i.id)) { if (!wearer(i.uid)) out.push(i); } else best.set(i.id, i); return out; },
    twin: (uid) => { const p = piece(uid); return p ? D().items.find((i) => i.id === p.id && i.uid !== uid && i.level <= p.level && !wearer(i.uid)) || null : null; },
    wear(hero, uid) {
      const p = piece(uid), it = p && itemById(p.id); if (!it) return refuse('This piece is gone.'); if (!canWear(it, hero)) return refuse(`${it.name} was not made for this hero.`); if (!unlocked('hero', hero)) return refuse('This hero has not come to the castle yet.');
      save.commit((d) => { for (const h in d.equip) for (const s in d.equip[h]) if (d.equip[h][s] === uid) delete d.equip[h][s]; (d.equip[hero] ||= {})[it.slot] = uid; const q = d.items.find((i) => i.uid === uid); if (q) delete q.fresh; });
      bus.emit(EV.EQUIPMENT, { hero, slot: it.slot, item: loadout(hero)[it.slot] }); reapply(); return done({ takes: playing() && night() ? 'dawn' : 'now' });
    },
    bear(hero, id) {                                    // a relic on a hero's belt
      const r = save.commit((d) => { if (!d.relics[id]) return refuse('You do not own this relic.'); if (!unlocked('hero', hero)) return refuse('This hero has not come to the castle yet.'); const q = quarrel(id); if (q) return refuse(q); lift(d, id); (d.equip[hero] ||= {}).relic = id; return done({ takes: playing() && night() ? 'dawn' : 'now' }); });
      if (r.ok) { bus.emit(EV.EQUIPMENT, { hero, slot: 'relic', item: loadout(hero).relic }); reapply(); } return r;
    },
    bare(hero, slot) { save.commit((d) => { if (d.equip[hero]) delete d.equip[hero][slot]; }); bus.emit(EV.EQUIPMENT, { hero, slot, item: null }); reapply(); return done(); },
    reforge(uid, withTwin = false) {
      const r = save.commit((d) => { const p = d.items.find((i) => i.uid === uid); if (!p) return refuse('This piece is gone.'); const it = itemById(p.id), c = reforgeCost(it, p.level); if (c === null) return refuse('It cannot be made any better.'); if (withTwin) { const t = items.twin(uid); if (!t) return refuse('There is no spare twin of it.'); d.items = d.items.filter((i) => i.uid !== t.uid); } else { if (d.renown < c) return refuse(`Reforging costs ${c} renown. You are ${c - d.renown} short.`); pay(d, c, `Reforged ${it.name}`); } p.level++; d.stats.reforged++; if (p.level >= MAX_LEVEL) d.seen.reforged3 = 1; return done({ level: p.level }); });
      if (r.ok) { const h = wearer(uid); if (h) bus.emit(EV.EQUIPMENT, { hero: h, slot: itemById(piece(uid).id).slot, item: loadout(h)[itemById(piece(uid).id).slot] }); reapply(); check(); } return r;
    },
    melt(list) {                                        // uids; worn pieces are never melted
      let sum = 0, n = 0; save.commit((d) => { for (const uid of list) { const p = d.items.find((i) => i.uid === uid); if (!p || wearer(uid)) continue; sum += meltValue(itemById(p.id), p.level); n++; d.items = d.items.filter((i) => i !== p); } d.stats.melted += n; });
      if (!n) return refuse('Nothing here can be melted.'); earn(sum, n > 1 ? `Melted ${n} pieces` : 'Melted a piece', 'salvage', true); return done({ n, renown: sum });
    },
    look: () => save.commit((d) => { for (const i of d.items) delete i.fresh; }),
    fresh: () => D().items.reduce((a, i) => a + (i.fresh ? 1 : 0), 0),
    wares(n = 1, wave = game.waves?.wave || 1) { const out = []; for (let i = 0; i < 12 && out.length < n; i++) { const it = roll({ wave, min: 1 }); if (it && !out.some((o) => o.id === it.id)) out.push({ id: it.id, name: it.name, rarity: it.r, rarityName: RARITY[it.r], icon: it.icon, desc: it.note || it.lore, gold: [60, 110, 190, 320, 520][it.r] }); } return out; },
    odds: (boss) => odds(Math.max(1, game.waves?.wave || 1), boss, difficulty().renown), chance: () => dropChance(D().luck.dry), pity: () => ({ dry: D().luck.dry, plain: D().luck.plain }),
    give(id, why) {
      const it = itemById(id); if (!it) return null; let p = null, melted = 0;
      save.commit((d) => {
        if (d.items.length >= MAX_ITEMS) { const s = items.spares()[0]; if (s) { d.items = d.items.filter((i) => i.uid !== s.uid); melted = meltValue(itemById(s.id), s.level); } else { melted = meltValue(it); return; } }
        p = { uid: d.uid++, id, level: 0, fresh: 1 }; d.items.push(p); d.stats.items++; if (it.r === 4) d.seen.legendary = 1;
      });
      if (melted) earn(melted, 'The armoury was full: a spare was melted', 'salvage', true); if (!p) return null; if (run) run.items.push(id); notes('item', { item: it, uid: p.uid, why }); check(); return { ...p, name: it.name, rarity: it.r };
    },
  };
  function roll({ wave = 1, boss = false, min = 0, rarity = null } = {}) {
    let r = rarity; if (r === null) { const w = odds(wave, boss, difficulty().renown).map((x, i) => (i < min ? 0 : x)); r = pickBy([0, 1, 2, 3, 4], (i) => w[i], rnd); }
    const own = new Set(D().items.map((i) => i.id)), h = heroId(); return pickBy(ITEMS.filter((i) => i.r === r), (i) => (own.has(i.id) ? 1 : 4) * (canWear(i, h) ? 1.6 : i.hero.some((q) => unlocked('hero', q)) ? 1 : 0.35), rnd);
  }
  function find(why, o = {}) {                          // a find with the promise against bad luck
    const plain = D().luck.plain >= PITY.plain, it = roll({ wave: Math.max(1, game.waves.wave), ...o, min: Math.max(o.min || 0, plain ? 2 : 0) }); if (!it) return null;
    save.commit((d) => { d.luck.plain = it.r >= 2 ? 0 : d.luck.plain + 1; d.luck.dry = 0; }); return items.give(it.id, why);
  }
  const face = (uid) => { const p = piece(uid); if (!p) return null; const it = itemById(p.id); return { uid, id: it.id, name: it.name, slot: it.slot, rarity: it.r, level: p.level, look: it.look, desc: it.note || it.lore, power: it.power || null }; };
  function loadout(hero) { const e = D().equip[hero] || {}, r = e.relic && relicById(e.relic); return { weapon: face(e.weapon), armour: face(e.armour), accessory: face(e.accessory), relic: r ? { uid: 'relic:' + r.id, id: r.id, name: r.name, slot: 'relic', rarity: 4, level: 0, look: r.look, desc: r.short, power: r.power || null } : null }; }

  // ================================================================ what all of it does to the running siege
  function apply() {
    waiting = false; for (const p of ['research:', 'relic:', 'equip:', 'realm:']) mods.clearGroup(p); if (!run) return;
    for (const n of NODES) { const l = level(n.id); if (l) mods.set('research:' + n.id, strip(n.fx(l))); }
    const h = heroId(), e = D().equip[h] || {}; for (const id of D().altar) if (id) mods.set('relic:' + id, relicBag(relicById(id), false)); if (e.relic) mods.set('relic:' + e.relic, relicBag(relicById(e.relic), true));
    for (const s of ['weapon', 'armour', 'accessory']) { const p = e[s] && piece(e[s]); if (!p) continue; const it = itemById(p.id), bag = itemBag(it, p.level); if (it.power) bag['hero.' + it.power] = true; mods.set(`equip:${h}:${s}`, bag); }
    const df = difficultyMods(difficulty()); if (Object.keys(df).length) mods.set('realm:difficulty', df); if (run.boon === 'chest') mods.set('realm:boon', { 'gold.start': { add: 100 } });
  }
  // by day at once; in the middle of a night the change waits for the morning
  function reapply() { if (!run) return; if (night()) waiting = true; else apply(); }
  // the numbers of a hero outside a siege (for the hero's own page and the armoury)
  function heroBag(h) { const o = {}, put = (b) => { for (const k in b) { const v = b[k]; if (!k.startsWith('hero.')) continue; o[k] = o[k] === undefined ? v : typeof v === 'number' ? o[k] * v : v === true ? true : { add: o[k].add + v.add }; } }; const e = D().equip[h] || {}; for (const s of ['weapon', 'armour', 'accessory']) { const p = e[s] && piece(e[s]); if (p) put(itemBag(itemById(p.id), p.level)); } for (const id of D().altar) if (id) put(relicBag(relicById(id), false)); if (e.relic) put(relicBag(relicById(e.relic), true)); for (const n of NODES) if (level(n.id)) put(n.fx(level(n.id))); return o; }

  // ================================================================ deeds and oaths
  function check() {
    let more = true; while (more) { more = false; const k = facts(); for (const q of DEEDS) { if (D().deeds[q.id]) continue; const [now, of] = q.at(k); if (now < of) continue; save.commit((d) => { d.deeds[q.id] = Date.now(); }); if (run) run.deeds.push(q.id); earn(q.pay, q.name, 'milestones', true); notes('deed', { deed: q }); more = true; } }
  }
  function swear() { const o = D().oaths; if (o.on.length >= 3) return; save.commit((d) => { while (d.oaths.on.length < 3) { const L = OATHS.filter((q) => !d.oaths.on.some((a) => a.id === q.id) && !d.oaths.last.includes(q.id)); const q = L[Math.floor(rnd() * L.length)] || OATHS.find((x) => !d.oaths.on.some((a) => a.id === x.id)); d.oaths.on.push({ id: q.id, n: 0 }); } }); }
  // nightly settlement: t = what happened since the last one
  function settle(t) {
    const kept = []; save.commit((d) => { for (const a of d.oaths.on) { const q = OATHS.find((x) => x.id === a.id), v = t[q.key] || 0; a.n = Math.min(q.of, q.best ? Math.max(a.n, v) : a.n + v); if (a.n >= q.of) kept.push(q); } if (kept.length) { d.oaths.on = d.oaths.on.filter((a) => !kept.some((q) => q.id === a.id)); d.oaths.done += kept.length; d.oaths.last = [...d.oaths.last, ...kept.map((q) => q.id)].slice(-4); } });
    for (const q of kept) { earn(q.pay, `Oath kept: ${q.name}`, 'challenges'); notes('oath', { oath: q }); } if (kept.length) swear();
  }
  // move the tally into the books
  function book() { const t = { ...tally }; for (const k in tally) delete tally[k]; const f = run ? run.facKills : {}; save.commit((d) => { for (const k in t) if (k in d.stats) d.stats[k] += Math.round(t[k]); for (const id in f) { (d.factions[id] ||= { nights: 0, bosses: 0, kills: 0 }).kills += f[id]; f[id] = 0; } if (run) d.stats.streak = Math.max(d.stats.streak || 0, run.streak); }); return t; }

  // ================================================================ the siege, watched from outside
  const facId = (f) => { const id = typeof f === 'string' ? f : f?.id; return FACTIONS.includes(id) ? id : null; }, facName = (id) => game.factions?.byId?.(id)?.name || { iron: 'The Iron Legion', undead: 'The Undead', orc: 'The Orc Horde', infernal: 'The Infernal Legion' }[id];
  function meet(id) { if (!id || D().factions[id]) return; save.commit((d) => { d.factions[id] = { nights: 0, bosses: 0, kills: 0 }; }); if (game.waves.wave > 1) earn(FOUND_PAY, `First met: ${facName(id)}`, 'factions'); }   // whoever comes on the first night is no discovery
  const slain = new WeakSet();
  // A night may be fought twice when the page was closed in the middle of it. What it paid the first time is noted here, and is not paid again
  const paid = () => { const q = save.bag('siege', { run: 0, night: 0, wave: 0, bosses: 0 }); if (run && q.run !== run.t) Object.assign(q, { run: run.t, night: 0, wave: 0, bosses: 0 }); return q; };
  function bossDead({ enemy, faction }) {
    if (!run || !enemy || slain.has(enemy) || game.waves.isPurged?.(enemy)) return; slain.add(enemy); const w = Math.max(1, game.waves.wave), f = facId(faction) || facId(enemy.faction), first = run.bossWave !== w, q = paid(); run.bossN = first ? 1 : (run.bossN || 1) + 1; run.bossWave = w; count('bosses');
    if (q.wave === w && run.bossN <= q.bosses) return; q.wave = w; q.bosses = run.bossN; if (f) save.commit((d) => { (d.factions[f] ||= { nights: 0, bosses: 0, kills: 0 }).bosses++; });
    earn(BOSS_PAY(w) * (first ? 1 : 0.5), `Felled ${enemy.name || enemy.def?.name || 'a boss'}`, 'bosses');
    // the first victory over each lord always yields his relic; later bosses may leave one you lack, more likely each time they do not
    const own = RELICS.find((r) => r.boss === (f || 'iron')), miss = relics.missing(); if (own && !D().relics[own.id]) relics.give(own.id, `Taken from ${enemy.name || 'the fallen'}`);
    else if (miss.length && first) { if (rnd() < 0.18 + 0.14 * D().luck.boss) { save.commit((d) => { d.luck.boss = 0; }); relics.give(miss[Math.floor(rnd() * miss.length)].id, `Found among the spoils of ${enemy.name || 'the fallen'}`); } else save.commit((d) => { d.luck.boss++; }); }
    if (first) find('Spoils of the fallen', { boss: true }); check();
  }
  function begin({ resumed } = {}) {
    if (resumed) { const { tally: t, ...r } = structuredClone(resumed.run); run = Object.assign({ t: 0, renown: 0, lines: [], items: [], relics: [], deeds: [], nights: 0, streak: 0, lost: 0, bossWave: 0, facKills: {}, events: [], difficulty: 'knight', boon: null }, r, { gifted: true }); for (const k in tally) delete tally[k]; swear(); apply(); return; }
    const d = D(); run = { t: Date.now(), renown: 0, lines: [], items: [], relics: [], deeds: [], nights: 0, streak: 0, lost: 0, bossWave: 0, facKills: {}, events: [], difficulty: difficultyOpen(d.best, difficultyById(d.difficulty)) ? d.difficulty : 'knight', boon: d.boon && unlocked('start', d.boon) ? d.boon : null, gifted: false }; for (const k in tally) delete tally[k];
    save.commit((q) => { q.stats.runs++; }); swear(); apply();
  }
  function gift() {                                     // the chosen start, once the first day has really begun
    if (!run || run.gifted) return; run.gifted = true; const G = game.defense;
    if (run.boon === 'watch') { for (const [x, z] of [[13, 25], [-13, 25], [15, 21], [-15, 21], [18, 18], [-18, 18], [10, 20], [-10, 20]]) if (G.canPlace('archer', x, z).ok && G.place('archer', { x, z }, 0)) break; }
    else if (run.boon === 'masons') G.place('repair', { x: 0, z: 8 }, 0); else if (run.boon === 'oil') { G.setCastleUpgrade('oil', 1); } else if (run.boon === 'guard') { const sq = game.army?.spawnSquad?.('sword', 4, { free: true, name: 'The Old Guard' }); if (!sq) { game.economy.addGold(60, 'boon'); } }
  }
  function nightWon({ wave, held, faction }) {
    if (!run) return; run.nights = wave; run.streak = held ? run.streak + 1 : 0; count('nights'); if (held) count('held'); if (!run.lost) count('whole'); run.lost = 0; const q = paid(); if (q.night >= wave) { run.events.length = 0; settle(book()); return; } q.night = wave; const towers = game.defense.structures.filter((s) => s.alive && s.kind === 'tower').length; if (wave >= 3 && towers <= 4) count('few'); tally.purse = game.economy.gold;
    earn(NIGHT_PAY(wave) + (held ? HELD_PAY(wave) : 0), held ? `Night ${wave}, no wall breached` : `Night ${wave} survived`, 'nights');
    const f = facId(faction) || facId(game.factions?.forWave?.(wave)), df = run.difficulty, was = Math.max(...DIFFICULTIES.map((q) => D().best[q.id] || 0));
    save.commit((d) => { d.best[df] = Math.max(d.best[df] || 0, wave); if (f) (d.factions[f] ||= { nights: 0, bosses: 0, kills: 0 }).nights++; }); if (wave > was && wave > 1) earn(RECORD_PAY + Math.floor(wave / 3), `Longest siege yet: ${wave} nights`, 'milestones');
    for (const e of run.events.splice(0)) { count('events'); earn(EVENT_PAY[e.tier] || 6, `Lived through ${e.name}`, 'events'); if (e.id === 'blizzard' && !D().relics.frozenSoul) relics.give('frozenSoul', 'Left behind by the blizzard'); if (e.id === 'eclipse' && !D().relics.phoenixFeather) relics.give('phoenixFeather', 'It fell when the sun came back'); }
    if (run.streak >= 5 && !D().relics.guardiansSigil) relics.give('guardiansSigil', 'Five nights, and nobody came through'); if (wave >= 12 && !D().relics.phoenixFeather) relics.give('phoenixFeather', 'Twelve dawns were enough to be noticed');
    if (run.bossWave !== wave) { if (rnd() < dropChance(D().luck.dry)) find('Found on the field at dawn'); else save.commit((d) => { d.luck.dry++; }); }
    settle(book()); check();
  }
  function ended({ reason }) {
    if (!run) return; const W = game.waves;
    // the siege waits behind the title: nothing is over, and what the last hours brought is written down with it
    if (reason === 'paused') { const r = run; for (const k in tally) delete tally[k]; save.flush(); notes('ended', { run: r, reason }); run = null; K.last = r; return; }
    // a lost night still counts for what was done in it: up to half its pay, by the share of the host that fell
    if (reason === 'defeat' && W.wave > run.nights && W.total > 0) { const f = Math.min(1, W.killed / W.total); if (f > 0) earn(Math.max(1, NIGHT_PAY(W.wave) * 0.5 * f), `Stood through part of night ${W.wave}`, 'nights'); }
    if (reason === 'defeat') count('defeats'); const st = game.economy.stats; settle(book()); check(); const r = run;
    save.commit((d) => { d.runs.push({ t: r.t, nights: r.nights, kills: st.kills, renown: r.renown, hero: heroId(), difficulty: r.difficulty, end: reason === 'defeat' ? 'defeat' : 'abandoned' }); }); notes('ended', { run: r, reason }); run = null; K.last = r;
  }
  const K = {
    count, research, relics, items, unlocked, state, seal, loadout, facts, earn, roll, find, heroBag, apply, reapply, check, stat, tally, last: null, get run() { return run; }, get waiting() { return waiting; }, get difficulty() { return difficulty(); }, heroId, difficultyOpen: (d) => difficultyOpen(D().best, d), bestOn: (id) => bestOn(D().best, id),
    seed(fn) { rnd = fn || Math.random; },
    setDifficulty(id) { const d = DIFFICULTIES.find((q) => q.id === id); if (!d) return refuse('No such difficulty.'); if (!difficultyOpen(D().best, d)) return refuse(`Survive ${d.need.night} nights as ${difficultyById(d.need.on).name} first.`); save.commit((q) => { q.difficulty = id; }); return done(); },
    setBoon(id) { if (id && !unlocked('start', id)) return refuse('This gift has not been sealed yet.'); save.commit((d) => { d.boon = id || null; }); return done(); },
    setBanner(id) { if (!unlocked('banner', id)) return refuse('These colours are not yours yet.'); save.commit((d) => { d.banner = id; }); return done(); },
    // rewards from events and other systems. true or {rarity} = a fair random one; a relic when all are owned becomes renown
    grant({ renown = 0, relic = null, item = null } = {}, why = 'A gift') {
      const out = { renown: 0, relic: null, item: null }; if (relic) { const id = relic === true ? relics.wares(1)[0]?.id : relic, r = id && relics.give(id, why); if (r) out.relic = { id: r.id, name: r.name, icon: r.icon }; else renown += 40; }
      if (item) out.item = typeof item === 'string' ? items.give(item, why) : find(why, item === true ? { min: 1 } : { rarity: item.rarity ?? null, min: item.min || 0 }); if (renown > 0) out.renown = earn(renown, why, 'events'); return out;
    },
    adopted() { reapply(); },
    listen() {
      bus.on(EV.RUN_START, begin); bus.on(EV.RUN_ENDED, ended); bus.on(EV.DAY, ({ day }) => { if (day === 1) gift(); }); bus.on(EV.STATE, ({ to }) => { if (waiting && to !== 'night') apply(); }); bus.on(EV.RESET, () => { run = null; waiting = false; });
      bus.on(EV.HERO_SELECTED, () => run && apply()); bus.on(EV.WAVE_DONE, nightWon); bus.on(EV.BOSS_DEAD, bossDead); bus.on(EV.FBOSS_DEAD, bossDead); bus.on(EV.INVASION, ({ faction }) => run && meet(facId(faction)));
      bus.on(EV.ENEMY_KILLED, ({ enemy, source }) => { if (!run || !playing() || game.waves.isPurged?.(enemy)) return; count('kills'); const f = facId(enemy.faction); if (f) run.facKills[f] = (run.facKills[f] || 0) + 1; if (!source) return; if (source.kind === 'hero') count('heroKills'); else if (source.type === 'mage') count('spellKills'); else if (source.type === 'cannon') count('cannonKills'); });
      bus.on(EV.DAMAGE, (e) => { if (run && e.mult > 1 && e.target.team === 'attacker') tally.weakHits = (tally.weakHits || 0) + 1; });
      bus.on(EV.GOLD, ({ delta, reason }) => { if (run && delta > 0 && reason !== 'sell' && reason !== 'start' && reason !== 'reset') count('gold', delta); });
      bus.on(EV.STRUCT_PLACED, () => run && playing() && count('built')); bus.on(EV.STRUCT_DESTROYED, ({ structure }) => { if (run && structure.kind === 'tower') { count('towersLost'); run.lost++; } }); bus.on(EV.WALL_BREACH, () => run && count('breaches')); bus.on(EV.GATE_BREACH, () => run && count('breaches'));
      bus.on(EV.SPELL_CAST, ({ spell }) => { if (!run) return; count('spells'); if (spell === 'meteor') count('meteors'); }); bus.on(EV.UNIT_RECRUITED, () => run && count('recruited')); bus.on(EV.UNIT_DIED, () => run && count('fallen'));
      bus.on(EV.HERO_DOWN, () => run && count('heroFalls')); bus.on(EV.HERO_ABILITY, ({ slot }) => { if (!run) return; count('abilities'); if (slot === 'f') count('ultimates'); });
      bus.on(EV.EVENT_START, ({ event }) => { if (!run || !event) return; const tier = event.tier || (GRAVE.has(event.id) ? 3 : HARD.has(event.id) ? 2 : 1); if (tier >= 2 && !run.events.some((e) => e.id === event.id)) run.events.push({ id: event.id, tier, name: 'the ' + (event.name || event.id).replace(/^the /i, '') }); });
      check(); swear();
    },
    // ---- a siege that is closed and continued
    keep: () => ({ ...structuredClone(run), tally: { ...tally } }), restore(r) { for (const k in tally) delete tally[k]; Object.assign(tally, r.tally); },
    // a siege that waited and was given up for a new one
    bury(s) { const r = s.run, t = r.tally || {}; save.commit((d) => { for (const k in t) if (k in d.stats && k !== 'streak') d.stats[k] += Math.round(t[k]) || 0; d.runs.push({ t: r.t, nights: r.nights || 0, kills: s.stats?.kills || 0, renown: r.renown || 0, hero: s.hero?.id || 'warlord', difficulty: difficultyById(r.difficulty).id, end: 'abandoned' }); }); },
    flush() { if (run && Object.keys(tally).length) book(); save.flush(); },
    fixedUpdate(h) { if (run) tally.seconds = (tally.seconds || 0) + h; },
  };
  return K;
}
