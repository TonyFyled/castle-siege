import { CASTLE_UPGRADES, STRUCTURES } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp } from '@core/utils.js';
import { killReward } from '@core/config.js';
import { h, txt, cls, sty, attr, num, button } from './dom.js';
import { icon, foeIcon } from './icons.js';
import { stageName } from './hud.js';
// ============================================================================
// LEDGER PANEL (left side) — whatever is selected: towers, traps, walls, gate, keep, foes, masons, and the castle ledger.
// ============================================================================
const FOE_NOTE = {
  infantry: 'Steady footmen. They hack at the gate and raise ladders.', archer: 'Shoots at your bowmen and towers from beyond the ditch.', mage: 'Hurls fire, raises skeletons and shields the engines. Kill him first.',
  skeleton: 'Brittle, quick, and there is always another.', brute: 'Plate from crown to heel. Arrows glance off; cannon and sorcery do not.', ram: 'Oak and iron on wheels. It wants the gate and nothing else.', catapult: 'Batters walls from far outside bowshot. Slow to turn, slow to flee.', ogre: 'Walls are kindling to him. Keep him slowed, keep him burning.',
};
const STATE = { idle: 'Waiting', forming: 'Forming ranks', approaching: 'Advancing', attacking: 'Attacking', climbing: 'On the ladders', casting: 'Casting', staggered: 'Reeling', retreating: 'Fleeing', dead: 'Slain' };
const SIDE = { 'front-left': 'South-west wall', 'front-right': 'South-east wall', left: 'West wall', right: 'East wall', 'back-left': 'North-west wall', 'back-right': 'North-east wall', back: 'North wall' };
export const nameOf = (e) => (e.kind === 'wall' ? SIDE[e.def.side] || 'Curtain wall' : e.kind === 'gate' ? 'Main gate' : e.kind === 'keep' ? 'The Keep' : e.name || e.def.name);
const TRACK_ICON = { range: 'range', rate: 'rate', damage: 'damage', cooldown: 'cooldown', power: 'power', speed: 'speed' };
export const fmt = (type, k, v) => ((type === 'cannon' || type === 'ballista' || type === 'beacon') && k === 'rate' ? `${(1 / v).toFixed(1)} s` : k === 'rate' ? `${v.toFixed(2)}/s` : k === 'cooldown' ? `${Math.round(v * 100)}%` : k === 'power' ? `×${+v.toFixed(2)}` : k === 'range' ? `${Math.round(v)} m` : k === 'speed' ? `${+v.toFixed(1)}/s` : Math.round(v * 10) / 10);
const pips = (l, n = 3) => `<span class="pips">${Array.from({ length: n }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span>`;
const coin = icon('gold', 'coin');

export function createPanel(game, root, ui) {
  const el = h('aside', { class: 'plate ledger', 'aria-label': 'Selection' }); root.append(el); let live = [], cur = null, tick = 0; const eco = game.economy;
  const buyBtn = (label, cost, run, enabled = () => true) => { const b = button('buy', `${label}, ${cost()} gold`, '<span></span>', run); live.push(() => { const c = cost(); if (c == null) { txt(b.firstChild, 'Mastered'); attr(b, 'aria-disabled', true); cls(b, 'done', true); return; } b.firstChild.innerHTML !== `${coin}${c}` && (b.firstChild.innerHTML = `${coin}${c}`); const ok = enabled(); cls(b, 'poor', !eco.canAfford(c)); cls(b, 'off', !ok); attr(b, 'aria-disabled', !ok); attr(b, 'aria-label', `${label}, ${c} gold`); }); return b; };
  // one upgrade line: icon, label, level pips, value now -> next, price
  function track(ic, label, level, now, next, cost, run, note) {
    const lv = h('span', { class: 'lv' }), val = h('span', { class: 'val' }), row = h('div', { class: 'track' }, h('span', { class: 'tic', html: icon(ic) }), h('div', { class: 'tl' }, h('b', null, label), lv), val, buyBtn(`Improve ${label}`, cost, () => { if (run()) update(); }));
    if (note) row.append(h('p', null, note)); live.push(() => { const l = level(); if (lv._l !== l) { lv._l = l; lv.innerHTML = pips(l); const n = next(); val.innerHTML = `${now()}${n != null ? `<i>→</i><b>${n}</b>` : ''}`; } }); return row;
  }
  function health(t, label = 'Strength') { const f = h('i', { class: 'fill' }), n = h('span', { class: 'hn' }), b = h('div', { class: 'health' }, h('span', { class: 'hl' }, label), n, h('span', { class: 'bar' }, f)); live.push(() => { const v = clamp(t.hp / t.maxHp); sty(f, 'transform', `scaleX(${v.toFixed(3)})`); txt(n, `${num(Math.max(0, t.hp))} / ${num(t.maxHp)}`); cls(b, 'low', v < 0.35); }); return b; }
  const facts = (list) => h('dl', null, list.map(([k, f]) => { const d = h('dd'); live.push(() => txt(d, f())); return h('div', null, h('dt', null, k), d); }));
  function repairRow(t) { const b = button('wide repairb', 'Repair', `${icon('repair')}<span></span>`, () => { if (eco.repair(t)) update(); }), s = b.querySelector('span'); live.push(() => { const c = eco.repairCost(t), day = game.state.building; txt(s, !c ? 'In good repair' : day ? `Repair now for ${c} gold` : 'Repairs for coin resume at dawn'); cls(b, 'off', !c || !day); cls(b, 'poor', !!c && day && !eco.canAfford(c)); attr(b, 'aria-disabled', !c || !day); }); return b; }
  const castleTrack = (k, ic) => { const U = CASTLE_UPGRADES[k], L = () => game.defense.upgrades[k] || 0, show = (v) => (k === 'oil' ? (v ? `${v} dmg` : 'None') : `×${v}`); return track(ic, U.name, L, () => show(U.values[L()]), () => (L() < 3 ? show(U.values[L() + 1]) : null), () => eco.castleCost(k), () => eco.buyCastle(k), U.desc); };
  const crewTrack = (c, i) => { const T = STRUCTURES.repair.tracks.speed; return track('repair', `Crew ${i + 1}`, () => c.levels.speed, () => fmt('repair', 'speed', T.values[c.levels.speed]), () => (c.levels.speed < 3 ? fmt('repair', 'speed', T.values[c.levels.speed + 1]) : null), () => eco.upgradeCost(c, 'speed'), () => eco.upgrade(c, 'speed')); };
  // what research, relics and weather do to this tower's numbers right now
  // what the levels alone do not say
  const EXTRA = {
    ballista: (e) => [['Armour ignored', () => `${Math.round(e.def.pen * 100)}%`], ['Against giants', () => `×${e.def.bigGame}`]],
    beacon: (e) => [['Blessed ground', () => `${Math.round(D().towers.blessing(e))} m`], ['Heals troops', () => `${(e.def.heal * D().stat(e, 'power')).toFixed(1)}/s`], ['Mends stone', () => `${(e.def.mend * D().stat(e, 'power')).toFixed(1)}/s`]],
  }, D = () => game.defense, ward = (key) => (game.mods.flag('castle.barrier') ? [['Arcane ward', () => `${Math.round(D().barrier.share(key) * 100)}%`]] : []);
  const eff = (s, k) => { const v = s.def.tracks[k].values[s.levels[k]]; return v ? game.defense.stat(s, k) / v : 1; };
  function head(ic, title, sub) { return h('header', null, h('span', { class: 'crest', html: ic }), h('div', null, h('h3', null, title), sub ? h('p', null, sub) : null), button('x', 'Close', icon('close'), () => (cur === 'castle' ? P.close() : game.build.select(null)))); }
  let armed = 0; const kinds = {};
  function sellRow(s) { const b = button('wide sellb', 'Sell', `${icon('sell')}<span></span>`, () => { if (armed > 0) { armed = 0; eco.sell(s); } else { armed = 2.6; update(); } }), t = b.querySelector('span'); live.push(() => { const v = eco.sellValue(s); txt(t, armed > 0 ? `Click again to sell for ${v}` : `Sell for ${v} gold`); cls(b, 'armed', armed > 0); }); return b; }
  function build(e) {
    live = []; armed = 0; el.replaceChildren(); if (!e) { el.classList.remove('on'); return; } const D = game.defense; const body = [];
    if (e === 'castle') {
      body.push(head(icon('castle'), 'Castle ledger', 'Works that serve the whole fortress'), castleTrack('walls', 'wall'), castleTrack('gate', 'gate'), castleTrack('oil', 'oil'));
      const b = button('wide repairb', 'Repair everything', `${icon('repair')}<span></span>`, () => { if (eco.repairAll()) update(); }), s = b.querySelector('span'); live.push(() => { const c = eco.repairAllCost(), day = game.state.building; txt(s, !c ? 'Castle and towers are whole' : day ? `Repair everything for ${c} gold` : 'Repairs for coin resume at dawn'); cls(b, 'off', !c || !day); attr(b, 'aria-disabled', !c || !day); }); body.push(b);
      const crews = D.crews; body.push(h('h4', { class: 'sect' }, crews.length ? 'Repair crews' : 'No repair crews yet')); if (crews.length) crews.forEach((c, i) => body.push(crewTrack(c, i))); else body.push(h('p', { class: 'note' }, 'Hire masons from the shelf below, or press 5. They mend walls by night as well as by day.'));
    } else if (e.kind === 'tower') {
      const T = e.def.tracks; body.push(head(icon(e.type), e.def.name, e.def.desc), health(e), facts([['Kills', () => num(e.kills || 0)], ['Worth', () => `${num(eco.invested(e))} gold`], ...(EXTRA[e.type]?.(e) || [])]));
      for (const k in T) body.push(track(TRACK_ICON[k], T[k].label, () => e.levels[k], () => fmt(e.type, k, T[k].values[e.levels[k]] * eff(e, k)), () => (e.levels[k] < 3 ? fmt(e.type, k, T[k].values[e.levels[k] + 1] * eff(e, k)) : null), () => eco.upgradeCost(e, k), () => eco.upgrade(e, k)));
      const r = repairRow(e); live.push(() => cls(r, 'hide', e.maxHp - e.hp < 1)); body.push(r, sellRow(e));
    } else if (e.kind === 'trap') body.push(head(icon('spikes'), e.def.name, e.def.desc), health(e, 'Stakes'), facts([['Wounds', () => `${e.def.contactDamage} a step`], ['Blows left', () => num(e.uses ?? e.usesLeft ?? Math.ceil((e.hp / e.maxHp) * e.def.uses))]]), sellRow(e));
    else if (e.kind === 'wall') body.push(head(icon('wall'), nameOf(e), `Section ${e.index + 1} of ${game.world.walls.length}`), health(e), facts([['State', () => stageName(e)]]), repairRow(e), castleTrack('walls', 'wall'));
    else if (e.kind === 'gate') body.push(head(icon('gate'), 'Main gate', 'Oak, iron, and the weakest stretch of the wall'), health(e), facts([['State', () => stageName(e)], ...ward('gate')]), repairRow(e), castleTrack('gate', 'gate'), castleTrack('oil', 'oil'));
    else if (e.kind === 'keep') body.push(head(icon('keep'), 'The Keep', 'If it falls, the siege is lost'), health(e), ...(ward('keep').length ? [facts(ward('keep'))] : []), repairRow(e), button('wide', 'Open the castle ledger', `${icon('castle')}<span>Open the castle ledger</span>`, () => P.toggleCastle()));
    else if (e.kind === 'worker') { const c = e.crew || e, i = Math.max(0, D.crews.indexOf(c)); body.push(head(icon('repair'), `Repair crew ${i + 1}`, STRUCTURES.repair.desc)); if (c.levels) body.push(crewTrack(c, i)); }
    else if (kinds[e.kind]) body.push(...kinds[e.kind](e, kit));
    else if (e.team !== 'attacker') { el.classList.remove('on'); return; }
    else body.push(head(foeIcon(e.type), nameOf(e), e.def.note || FOE_NOTE[e.type] || ''), health(e, 'Life'), facts([['Now', () => (e.state === 'idle' && !e.alive ? 'Slain' : STATE[e.state] || 'Advancing')], ['Armour', () => (e.armor > 0.01 ? `${Math.round(e.armor * 100)}%` : 'None')], ['Bounty', () => num(killReward(e.def.gold, game.waves.wave))]]), ...(kinds.foe ? kinds.foe(e, kit) : []));
    el.append(...body); cls(el, 'foe', e !== 'castle' && e.team === 'attacker'); el.classList.add('on'); update();
  }
  function update() { for (const f of live) f(); }
  // helpers handed to entity panels of other systems; live(fn) registers a refresh that runs about seven times a second
  const kit = { head, health, facts, track, buyBtn, live: (f) => live.push(f), refresh: () => update() };
  const P = {
    el, kit,
    // addKind('hero', (entity, kit) => [elements]); 'foe' appends to the panel of an enemy
    addKind(kind, fn) { kinds[kind] = fn; }, get castleOpen() { return cur === 'castle'; },
    show(e) { if (cur === e) return; cur = e; if (e) ui.claimLeft('ledger', () => { if (cur === 'castle') P.show(null); else if (cur) game.build.select(null); }); build(e); }, close() { if (cur === 'castle') P.show(null); },
    toggleCastle() { if (cur === 'castle') return P.close(); if (!game.state.playing) return; game.build.select(null); P.show('castle'); },
    update(rdt) { if (!cur) return; if (armed > 0) armed -= rdt; if ((tick -= rdt) > 0) return; tick = 0.15; update(); }, reset() { cur = null; build(null); }, rebuild() { if (cur) build(cur); },
  };
  game.bus.on(EV.SELECT, ({ entity }) => { if (entity || cur !== 'castle') P.show(entity); });
  game.bus.on(EV.STRUCT_PLACED, ({ structure }) => { if (cur === 'castle' && structure.type === 'repair') P.rebuild(); }); void ui;
  return P;
}
