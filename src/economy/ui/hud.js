import { STRUCTURES, SPELLS, CASTLE_UPGRADES } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp } from '@core/utils.js';
import { h, txt, html, cls, sty, attr, num, tip, button } from './dom.js';
import { icon, foeIcon, seal } from './icons.js';
import { fmt } from './panel.js';
import { DUSK_TIME, DAWN_TIME } from '../state.js';
const PHASE = { day: 'Build and mend', dusk: 'Dusk falls', night: 'Hold the walls', dawn: 'First light', gameover: 'The keep has fallen', menu: '' };
const STAGE = ['Sound', 'Cracked', 'Crumbling', 'Breached'];
export const stageName = (t) => (t.breached || t.hp <= 0 ? 'Breached' : STAGE[t.stage ?? (t.hp / t.maxHp > 0.7 ? 0 : t.hp / t.maxHp > 0.35 ? 1 : 2)]);
const key = (k) => `<kbd>${k}</kbd>`;
const coin = icon('gold', 'coin');

export function createHud(game, root, ui) {
  const { bus } = game; let shown = 0, goldEl, tickT = 0, tickAcc = 0, tickNow = 0;
  // ---------------------------------------------------------------- treasury and castle
  const gold = h('div', { class: 'gold' }, h('span', { html: coin }), (goldEl = h('b', null, '0')), h('span', { class: 'ticks' }));
  const bar = (name, ic, label, go) => { const b = button('vital ' + name, label, `${icon(ic)}<span class="vname">${label}</span><span class="bar"><i class="lag"></i><i class="fill"></i></span><b>100</b>`, go); return { el: b, fill: b.querySelector('.fill'), lag: b.querySelector('.lag'), n: b.querySelector('b'), f: 1 }; };
  const keep = bar('keep', 'keep', 'Keep', () => { game.build.select(game.world.keep); ui.focus(game.world.keep.position, 90); }), gate = bar('gate', 'gate', 'Gate', () => { game.build.select(game.world.gate); ui.focus(game.world.gate.position, 70); });
  tip(gold, () => `<h4>Treasury</h4><p>Gold comes from slain foes and from every night you survive. Selling returns six parts in ten.</p>`);
  tip(keep.el, () => `<h4>The Keep</h4><p>${num(game.world.keep.hp)} of ${num(game.world.keep.maxHp)}. If it falls, the siege is lost.</p>`); tip(gate.el, () => `<h4>Main gate</h4><p>${num(game.world.gate.hp)} of ${num(game.world.gate.maxHp)}. ${stageName(game.world.gate)}.</p>`);
  const realm = h('section', { class: 'plate realm', 'aria-label': 'Treasury and castle' }, gold, keep.el, gate.el);
  // ---------------------------------------------------------------- dial
  const dial = h('div', { class: 'dial', html: `<svg viewBox="0 0 120 74" aria-hidden="true"><defs><clipPath id="dc"><path d="M9 62A51 51 0 0 1 111 62z"/></clipPath><linearGradient id="dn" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0e1524"/><stop offset="1" stop-color="#2a3350"/></linearGradient><linearGradient id="dd" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#6f8894"/><stop offset="1" stop-color="#d8b27a"/></linearGradient></defs>
    <path d="M3 63A57 57 0 0 1 117 63v7H3z" fill="#1b1815" stroke="#070605" stroke-width="1.5"/><path d="M6 61A54 54 0 0 1 114 61" fill="none" stroke="#6d6250" stroke-opacity=".6" stroke-width="1.2"/>
    <g clip-path="url(#dc)"><g class="disc"><path d="M6 62A54 54 0 0 1 114 62z" fill="url(#dd)" transform="rotate(0 60 62)"/><path d="M6 62A54 54 0 0 0 114 62z" fill="url(#dn)"/>
      <g fill="none" stroke="#5b3a14" stroke-width="1.4" transform="translate(60 34)"><circle r="9" fill="#e2a93b"/><path d="M0-19V-12M0 19V12M-19 0H-12M19 0H12M-13.4-13.4-8.5-8.500M13.4 13.4 8.5 8.500M13.4-13.4 8.5-8.500M-13.4 13.4-8.5 8.5"/></g>
      <g transform="translate(60 90) rotate(180)"><path d="M7 8A11.5 11.5 0 1 1-1-11.5 9.5 9.5 0 0 0 7 8z" fill="#e6dcc0" stroke="#8c8468"/></g>
      <g fill="#e6dcc0"><circle cx="32" cy="82" r="1.2"/><circle cx="86" cy="78" r="1.4"/><circle cx="78" cy="99" r="1"/><circle cx="41" cy="98" r="1.3"/><circle cx="24" cy="70" r=".9"/><circle cx="97" cy="71" r=".9"/></g></g></g>
    <path d="M60 7l4.5 9h-9z" fill="#8e2a23" stroke="#1a0605"/><path d="M4 62h112" stroke="#070605" stroke-width="2"/><g fill="#8a7d66" stroke="#0b0907"><circle cx="10" cy="66.5" r="2.4"/><circle cx="110" cy="66.5" r="2.4"/></g></svg>` });
  const disc = dial.querySelector('.disc'), nightN = h('b', null, 'Night 1'), phaseN = h('span', null, ''); const clock = h('section', { class: 'clock', 'aria-live': 'polite' }, dial, h('div', { class: 'clockplate' }, nightN, phaseN));
  // ---------------------------------------------------------------- enemy muster + controls
  const foeN = h('b', null, '0'), foeBar = h('i'), muster = h('div', { class: 'muster' }, h('span', { html: icon('skull') }), foeN, h('span', { class: 'mbar', role: 'progressbar', 'aria-label': 'Night progress' }, foeBar)); tip(muster, () => `<h4>Enemies on the field</h4><p>${game.waves.alive} alive. ${game.waves.killed} of ${game.waves.total} of tonight's host are down.</p>`);
  const lanesB = button('ctl', 'Show enemy lanes', icon('lanes'), () => game.build.toggleLanes()); tip(lanesB, () => `<h4>Lanes ${key('L')}</h4><p>Marks the roads the next host will take, and who walks them.</p>`);
  const speedB = button('ctl speed', 'Game speed', '<span>1×</span>', () => ui.cycleSpeed()), speedT = speedB.firstChild; tip(speedB, () => `<h4>Speed ${key('Tab')}</h4><p>Runs the siege at one, two or three times pace.</p>`);
  const pauseB = button('ctl', 'Pause', icon('pause'), () => ui.togglePause()); tip(pauseB, () => `<h4>${game.paused ? 'Resume' : 'Pause'} ${key('P')}</h4><p>You can still build and inspect while time stands still.</p>`);
  const menuB = button('ctl', 'Open menu', icon('menu'), () => ui.openMenu()); tip(menuB, () => `<h4>Menu ${key('Esc')}</h4><p>Settings, control guide, restart.</p>`);
  const controls = h('section', { class: 'plate controls', 'aria-label': 'Siege controls' }, muster, lanesB, speedB, pauseB, menuB);
  // ---------------------------------------------------------------- shelf: structures, castle, spells
  const builds = {}, spells = {}, costEl = {};
  const tile = (type) => {
    const d = STRUCTURES[type], b = button('tile', `${d.name}, ${d.cost} gold`, `${icon(type)}<em class="hk">${d.hotkey}</em><span class="cost"></span>`, () => game.build.begin(type)); builds[type] = b; costEl[type] = b.querySelector('.cost');
    return tip(b, () => { const a = game.build.allowed(type), cost = game.economy.structCost(type), lack = game.economy.lacking(cost), T = d.tracks || {}; const rows = Object.entries(T).map(([tk, t]) => `<tr><th>${t.label}</th>${t.values.map((v, i) => `<td${i ? '' : ' class="now"'}>${String(fmt(type, tk, v)).replace(/ m$|\/s$/, '')}</td>`).join('')}</tr>`).join('');
      const sp = type === 'spikes' ? `<p class="fine">${d.contactDamage} wounds a step, ${d.uses} blows before it splinters.</p>` : ''; const own = type === 'repair' ? `<p class="fine">${game.defense.crews.length} of ${d.max} crews hired.</p>` : '';
      return `<h4>${d.name} ${key(d.hotkey)}<span class="price">${coin}${cost}</span></h4><p>${d.desc}</p>${rows ? `<table><tr><th></th><td class="now">Built</td><td>I</td><td>II</td><td>III</td></tr>${rows}</table>` : ''}${sp}${own}${!a.ok ? `<p class="no">${a.reason}.</p>`.replace('..', '.') : lack ? `<p class="no">${lack} gold short.</p>` : ''}`; });
  };
  const castleB = button('tile castle', 'Castle ledger', `${icon('castle')}<em class="hk">C</em><span class="cost word">Castle</span>`, () => ui.panel.toggleCastle()); tip(castleB, () => `<h4>Castle ledger ${key('C')}</h4><p>Boiling oil, thicker walls, an iron-bound gate, repairs for coin, and your masons.</p>`);
  const spellTile = (name, ic, k, cast, info, auto) => {
    const b = button('spell ' + name, info().title, `${icon(ic)}<i class="cool"></i><span class="secs"></span><em class="hk">${k}</em>`, cast), box = h('div', { class: 'spellbox' }, b); const o = { b, cool: b.querySelector('.cool'), secs: b.querySelector('.secs'), name, wasReady: true };
    if (auto) { o.auto = button('autob', `Cast ${info().title} by itself`, `${icon('auto')}auto`, () => { const s = game.defense.spellStatus(name); game.defense.setAuto(name, !s.auto); refresh(); }); box.append(o.auto); tip(o.auto, () => `<h4>Let the mages choose</h4><p>${game.defense.spellStatus(name).auto ? 'On. The towers cast this whenever it is ready.' : 'Off. It waits for your word.'}</p>`); }
    spells[name] = o; tip(b, () => { const i = info(); return `<h4>${i.title} ${key(k)}</h4><p>${i.desc}</p><p class="fine">${i.fine}</p>${i.no ? `<p class="no">${i.no}</p>` : ''}`; }); return box;
  };
  const S = (n) => SPELLS[n], ready = (n) => { const s = game.defense?.spellStatus(n); return s && !s.available ? (game.build?.mageRising() ? 'Ready once your Mage Tower stands.' : 'Needs a Mage Tower.') : ''; };
  const shelf = h('section', { class: 'plate shelf', 'aria-label': 'Build and command' },
    h('div', { class: 'rack' }, ['archer', 'cannon', 'mage', 'spikes', 'repair', 'ballista', 'beacon'].map(tile), castleB), h('div', { class: 'strap', 'aria-hidden': 'true' }),
    h('div', { class: 'rack sp' },
      spellTile('lightning', 'lightning', 'Q', () => game.build.aim('lightning'), () => ({ title: S('lightning').name, desc: S('lightning').desc, fine: `${S('lightning').damage} damage, every ${S('lightning').cooldown} s. Strikes at once.`, no: ready('lightning') }), true),
      spellTile('frost', 'frost', 'E', () => game.build.aim('frost'), () => ({ title: S('frost').name, desc: S('frost').desc, fine: `${S('frost').radius} m wide, every ${S('frost').cooldown} s. You choose the ground.`, no: ready('frost') }), true),
      spellTile('meteor', 'meteor', 'R', () => game.build.aim('meteor'), () => ({ title: S('meteor').name, desc: S('meteor').desc, fine: `${S('meteor').damage} damage, every ${S('meteor').cooldown} s. You choose the ground.`, no: ready('meteor') }), true),
      spellTile('oil', 'oil', 'T', () => game.build.oil(), () => ({ title: 'Pour the oil', desc: CASTLE_UPGRADES.oil.desc, fine: `Every ${CASTLE_UPGRADES.oil.cooldown} s. The guard pours by itself when the gate is crowded.`, no: game.defense && !(game.defense.oilStatus().level > 0) ? 'Needs cauldrons. Buy them in the castle ledger.' : '' }), false)));
  // ---------------------------------------------------------------- scouting report + the seal
  const scoutBody = h('div', { class: 'scoutbody' }), scout = h('section', { class: 'vellum scout', 'aria-label': 'Scouting report' }, scoutBody);
  const sealB = button('sealb', 'Sound the horn and begin the night', `${seal('horn')}<span><b>Sound the horn</b><small>Begin the night ${key('N')}</small></span>`, () => ui.startNight()); const muster2 = h('div', { class: 'call' }, scout, sealB);
  // ---------------------------------------------------------------- bosses
  const bosses = h('div', { class: 'bosses' }), bossRows = new Map();
  // ---------------------------------------------------------------- slots other systems fill (ui.slot(name)). Empty ones take no space
  const slot = (name, label) => h('div', { class: `slot s-${name}`, ...(label ? { role: 'region', 'aria-label': label } : {}) });
  const slots = { dock: h('nav', { class: 'plate dock', 'aria-label': 'Realm' }), events: slot('events', 'Events under way'), side: slot('side', 'Decisions'), squads: slot('squads', 'Squads'), hero: slot('hero', 'Hero'), heroBar: slot('herobar', 'Hero abilities'), army: slot('army', 'Army'), over: slot('over') };
  root.append(h('div', { class: 'rail', 'aria-hidden': 'true' }), realm, clock, h('div', { class: 'tr' }, slots.dock, controls), h('div', { class: 'under' }, slots.events, bosses), shelf, slots.squads, slots.hero, slots.heroBar, slots.army, muster2, slots.over);
  const docks = [];
  // addDock({id, icon, label, key (letter shown), tip() -> html, run(), order, active() -> bool, badge() -> text|number|'' , show() -> bool})
  function addDock(o) { const b = button('ctl dockb d-' + o.id, o.label, `${icon(o.icon)}<em class="badge"></em>`, () => o.run()); b._o = o; o.el = b; o.badgeEl = b.querySelector('.badge'); docks.push(o); docks.sort((p, q) => (p.order || 0) - (q.order || 0)); slots.dock.replaceChildren(...docks.map((d) => d.el)); tip(b, () => `<h4>${o.label}${o.key ? ' ' + key(o.key) : ''}</h4>${o.tip ? o.tip() : ''}`); return b; }

  function drawScout() {
    const p = game.waves.preview(); const lane = (l) => `<li><span class="ln">${l.name}</span><span class="ty">${l.types.map((t) => `<span title="${t.name}">${foeIcon(t.type)}${t.count}</span>`).join('')}</span></li>`;
    html(scoutBody, `${p.faction ? `<p class="fac">${icon(p.factionIcon || 'skull')}<b>${p.factionName}</b></p>` : ''}<h3><span class="cap">N</span>ight ${p.wave}</h3><p class="sub">${p.boss ? p.bossLine || 'An ogre is among them' : p.lanes.length > 1 ? `${p.lanes.length} columns, ${p.total} strong` : `One column, ${p.total} strong`}</p><ul>${p.lanes.map(lane).join('')}</ul><p class="hint">${p.hint}</p>${(game.events?.forecast?.() || []).slice(0, 1).map((f) => `<p class="omen">${icon(f.icon)}<span>${f.text}</span></p>`).join('')}`); cls(scout, 'dread', p.boss); scout.style.setProperty('--fac', p.color || '');
  }
  function vital(o, t) { const f = clamp(t.hp / t.maxHp); if (Math.abs(f - o.f) > 0.0005 || o.first !== 1) { o.first = 1; if (f < o.f - 0.004) { o.el.classList.remove('hurt'); void o.el.offsetWidth; o.el.classList.add('hurt'); } o.f = f; sty(o.fill, 'transform', `scaleX(${f.toFixed(3)})`); sty(o.lag, 'transform', `scaleX(${f.toFixed(3)})`); txt(o.n, f > 0 && f < 0.01 ? 1 : Math.round(f * 100)); } cls(o.el, 'low', f < 0.35); cls(o.el, 'broken', t.breached); }
  let slow = 0;
  function refresh() {
    const st = game.state, W = game.waves, D = game.defense, ph = st.phase; vital(keep, game.world.keep); vital(gate, game.world.gate);
    const night = ph === 'night' || ph === 'dawn' ? W.wave : ph === 'dusk' ? W.wave : W.wave + 1; txt(nightN, `${ph === 'day' ? 'Day' : 'Night'} ${Math.max(1, night)}`); txt(phaseN, game.paused && st.playing ? 'Paused' : PHASE[ph]);
    const prog = W.total ? W.killed / W.total : 0, a = ph === 'dusk' ? clamp(st.time / DUSK_TIME) * 160 : ph === 'night' || ph === 'gameover' ? 160 + 40 * prog : ph === 'dawn' ? 200 + 160 * clamp(st.time / DAWN_TIME) : 0; sty(disc, 'transform', `rotate(${a.toFixed(1)}deg)`);
    cls(muster, 'on', W.active); if (W.active) { txt(foeN, W.alive); sty(foeBar, 'transform', `scaleX(${prog.toFixed(3)})`); }
    cls(muster2, 'on', ph === 'day' || ph === 'dawn'); if (ph === 'day' || ph === 'dawn') drawScout();
    cls(shelf, 'eight', game.build.known('ballista') || game.build.known('beacon')); for (const t in builds) { const d = STRUCTURES[t], ok = game.build.allowed(t).ok; if (d.research) cls(builds[t], 'unknown', !game.build.known(t)); cls(builds[t], 'locked', !ok); cls(builds[t], 'poor', ok && !game.economy.canAfford(game.economy.structCost(t))); txt(costEl[t], game.economy.structCost(t)); attr(builds[t], 'aria-label', `${d.name}, ${game.economy.structCost(t)} gold`); cls(builds[t], 'active', game.build.placing === t); attr(builds[t], 'aria-pressed', game.build.placing === t); }
    for (const o of docks) { if (o.active) cls(o.el, 'active', o.active()); if (o.show) cls(o.el, 'hide', !o.show()); const bd = o.badge ? o.badge() : ''; txt(o.badgeEl, bd || ''); cls(o.badgeEl, 'on', !!bd); }
    cls(castleB, 'active', ui.panel?.castleOpen); cls(lanesB, 'active', game.build.lanesShown); attr(lanesB, 'aria-pressed', game.build.lanesShown); txt(speedT, `${game.speed}×`); cls(speedB, 'active', game.speed > 1); html(pauseB, icon(game.paused ? 'play' : 'pause')); cls(pauseB, 'active', game.paused); cls(root, 'paused', game.paused && st.playing);
    for (const n in spells) {
      const o = spells[n], s = n === 'oil' ? D.oilStatus() : D.spellStatus(n), av = n === 'oil' ? s.level > 0 : s.available; cls(o.b, 'locked', !av); cls(o.b, 'ready', av && s.ready); cls(o.b, 'active', game.build.targeting === n);
      const f = av && !s.ready && s.cooldown ? clamp(s.remaining / s.cooldown) : 0; sty(o.cool, '--cd', f.toFixed(2)); txt(o.secs, f > 0 ? Math.ceil(s.remaining) : ''); if (av && s.ready && !o.wasReady) { o.b.classList.remove('ping'); void o.b.offsetWidth; o.b.classList.add('ping'); } o.wasReady = !av || s.ready;
      if (o.auto) { cls(o.auto, 'on', s.auto && av); cls(o.auto, 'off', !av); attr(o.auto, 'aria-pressed', !!s.auto); }
    }
    for (const [e, r] of bossRows) { if (!e.alive) { r.el.classList.add('gone'); if ((r.t -= 1) < -12) { r.el.remove(); bossRows.delete(e); } continue; } const f = clamp(e.hp / e.maxHp); sty(r.fill, 'transform', `scaleX(${f.toFixed(3)})`); sty(r.lag, 'transform', `scaleX(${f.toFixed(3)})`); }
  }
  bus.on(EV.GOLD, ({ gold: g, delta, reason }) => { if (!delta) { shown = g; txt(goldEl, num(g)); return; } gold.classList.remove('bump'); void gold.offsetWidth; gold.classList.add('bump'); if (delta > 0 && reason === 'kill') tickAcc += delta; else { tickNow += delta; if (tickT < 0.45) tickT = Math.max(tickT, 0.001); } });
  const ticks = gold.querySelector('.ticks'); const free = Array.from({ length: 5 }, () => { const n = h('i'); ticks.append(n); n.addEventListener('animationend', () => { n.className = ''; }); return n; }); let ti = 0;
  function tickOut(d) { const n = free[ti++ % free.length]; n.className = ''; void n.offsetWidth; n.textContent = (d > 0 ? '+' : '−') + num(Math.abs(d)); n.className = d > 0 ? 'up' : 'down'; }
  function addBoss({ enemy }) { if (bossRows.has(enemy)) return; const el = button('boss', `${enemy.def.name}. Select`, `<span class="bn">${icon(enemy.bossIcon || 'ogre')}${enemy.name || (game.waves.wave >= 10 ? 'Ogre Warlord' : enemy.def.name)}${enemy.title ? `<small>${enemy.title}</small>` : ''}</span><span class="bar"><i class="lag"></i><i class="fill"></i>${(enemy.phaseMarks || [0.5]).map((f) => `<u style="left:${f * 100}%"></u>`).join('')}</span>`, () => { game.build.select(enemy); ui.focus(enemy.position, 55); }); bossRows.set(enemy, { el, fill: el.querySelector('.fill'), lag: el.querySelector('.lag'), t: 0 }); bosses.append(el); }
  bus.on(EV.BOSS_SPAWN, addBoss);
  return {
    refresh, slots, addDock, controls, builds, spells, sealB, scout, lanesB, castleB, gold, muster: muster2,
    update(rdt) {
      if ((slow -= rdt) <= 0) { slow = 0.1; refresh(); } if ((tickT -= rdt) <= 0 && (tickAcc || tickNow)) { tickT = 0.8; if (tickAcc + tickNow) tickOut(tickAcc + tickNow); tickAcc = tickNow = 0; }
      const g = game.economy.gold; if (shown !== g) { const d = g - shown; shown = Math.abs(d) < 1 ? g : shown + Math.sign(d) * Math.max(1, Math.abs(d) * Math.min(1, rdt * 9)); if ((d > 0 && shown > g) || (d < 0 && shown < g)) shown = g; txt(goldEl, num(shown)); }
    },
    reset() { for (const r of bossRows.values()) r.el.remove(); bossRows.clear(); tickAcc = tickNow = 0; shown = game.economy.gold; txt(goldEl, num(shown)); scoutBody._h = null; keep.f = gate.f = 1; keep.first = gate.first = 0; for (const n in spells) spells[n].wasReady = true; },
  };
}
