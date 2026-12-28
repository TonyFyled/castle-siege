import { EV } from '@core/events.js';
import { SLOTS, MAX_LEVEL, xpFor } from './data.js';
// ============================================================================
// COMMAND — the hero as a unit of the castle view: click him, send him with the right button, read his panel, learn how it works once.
// ============================================================================
export function heroPanel(game, sys, kit) {
  const { h, txt, cls, sty, button, tip, num } = game.ui.dom, ic = game.ui.icon, H = sys.hero; if (!H) return []; const d = H.def, xpF = h('i', { class: 'fill' }), row = h('div', { class: 'hero-row' });
  for (const s of SLOTS) { const cool = h('span', { class: 'cool' }), secs = h('span', { class: 'secs' }), b = button('spell' + (s === 'f' ? ' ult' : ''), d.abilities[s].name, ic(d.abilities[s].icon), () => { if (s === 'f') { if (!sys.ultimate()) sys.deny(); } else if (!H.ready(s) || !(sys.ai.target || H.kit[s].support !== false) || H.act(s, { point: sys.ai.target ? sys.ai.target.position.clone() : H.pos.clone(), target: sys.ai.target }) === false) sys.deny(); }); b.append(cool, secs); row.append(b); tip(b, () => sys.hud.abilityTip(s)); kit.live(() => { const u = s === 'f'; cls(b, 'ready', H.ready(s)); sty(cool, '--cd', (u ? 1 - H.ult : Math.max(0, H.cd[s]) / H.cdMax[s]).toFixed(2)); txt(secs, u ? (H.ult < 1 ? `${Math.floor(H.ult * 100)}%` : '') : H.cd[s] > 0 ? Math.ceil(H.cd[s]) : ''); }); }
  kit.live(() => sty(xpF, 'transform', `scaleX(${(H.level < MAX_LEVEL ? H.data.xp / xpFor(H.level) : 1).toFixed(3)})`));
  const ctl = button('wide', 'Take control', `${ic('hCrown')}<span>Take control <em class="note">G</em></span>`, () => sys.takeControl()), page = button('wide', 'Skills', `${ic('hBook')}<span></span>`, () => game.ui.openPage('heroes')), pt = page.querySelector('span'); kit.live(() => { txt(pt, H.data.points ? `Skills · ${H.data.points} point${H.data.points > 1 ? 's' : ''} to spend` : 'Skills and equipment'); cls(page, 'hide', !sys.page); });
  return [kit.head(ic(d.icon), d.name, d.title), kit.health(H.e, 'Health'), kit.facts([['Level', () => H.level], ['Weapon', () => num(H.weapon)], ['Armour', () => `${Math.round(H.e.armor * 100)}%`], ['Now', () => (H.down ? 'Down' : sys.ai.resting ? 'Recovering' : sys.ai.target ? 'Fighting' : 'On guard')]]), h('span', { class: 'bar hero-exp' }, xpF), row, h('p', { class: 'note' }, 'Right click sends the hero somewhere, or at an enemy.'), ctl, page];
}
// left click picks the hero up, right click sends him: ground, wall walk or an enemy
export function heroTool(game, sys) {
  const near = (c) => { const H = sys.hero, cam = game.camera; if (!H) return false; const v = sys.v.set(H.pos.x, H.pos.y + 1.3, H.pos.z), d = v.distanceTo(cam.position); v.project(cam); if (v.z > 1) return false; const R = Math.max(13, (1.5 / (d * Math.tan((cam.fov * Math.PI) / 360))) * game.height * 0.5), r = game.canvas.getBoundingClientRect(); return Math.hypot((v.x * 0.5 + 0.5) * game.width - (c.x - r.left), (0.5 - v.y * 0.5) * game.height - (c.y - r.top)) < R; };
  game.build.addTool({ priority: 20, click(c) {
    if (!sys.active || game.build.placing || game.build.targeting) return false; if (c.button === 0) { if (c.shift || !near(c)) return false; if (c.double) sys.takeControl(); else sys.select(); return true; }
    if (game.build.selected !== sys.active) return false; const e = c.entity?.(); if (sys.hero.down) { sys.deny(); return true; } if (e && e.team === 'attacker') { sys.attack(e); game.fx.spawn('heroCast', e.position, { color: 0xff6a4a }); game.audio.play('armyOrder', e.position); return true; }
    const g = c.ground?.(); if (!g) return false; if (!sys.orderTo(g.x, g.z, g.y)) { game.bus.emit(EV.TOAST, { text: 'There is no way to that place.', tone: 'warn' }); return true; } sys.fx.seal('order', sys.ai.post, { radius: 1.7, color: 0xffd27a, dur: 1.6 }); game.audio.play('armyOrder', sys.ai.post); return true;
  } });
}
export function teach(game, sys) {
  const ui = game.ui, inHero = () => sys.controlling, H = sys.hero, a = H.def.abilities, key = (k) => `<b>${k}</b>`, free = () => !sys.intro?.playing;
  ui.lesson('hero-call', `${H.def.name} fights for you this siege and holds a post at the front. Select the hero and right click to send them elsewhere, or press ${key('G')} to take the field yourself.`, () => sys.hud.plate, { when: () => !!sys.active && !sys.controlling && free(), done: inHero, dur: 14 });
  ui.lesson('hero-move', `Move with ${key('W A S D')}, look with the mouse, strike with the left button. ${key('Space')} dodges and nothing can hurt you for that moment; ${key('Shift')} runs.`, null, { when: inHero, done: () => H.stat.kills >= 2, dur: 14 });
  ui.lesson('hero-cast', `${key('Q')} ${a.q.name}, ${key('E')} ${a.e.name}, ${key('R')} ${a.r.name}. Fighting fills the ring around ${key('F')}: ${a.f.name}. ${key('Tab')} keeps your eyes on one enemy.`, () => sys.hud.dials.q.b.parentElement, { when: inHero, done: () => SLOTS.some((s) => H.cd[s] > 0), dur: 14 });
}
export function guide(game) {
  game.ui.addGuide('The hero', ['One hero marches with you in every siege. Left alone, a hero holds a post, fights whoever comes near and uses the lesser abilities. Left click selects them, right click sends them to a place or at an enemy, and a double click or G puts you in their boots.',
    'Dealing and taking blows fills the ring around F, the ultimate. A fallen hero kneels and rises again at the keep after a while; gold makes it quicker, and every fall in the same night costs more of both.',
    'Heroes grow with every enemy slain and every night survived. Each level brings a skill point: improve an ability or learn from the skill tree, on the heroes’ page.'],
  [['G', 'Take or leave control'], ['W A S D', 'Walk'], ['Left click', 'Strike, hold to keep striking'], ['Right button', 'Hold to guard or draw the bow, tap for a heavy blow'], ['Q E R', 'Abilities'], ['F', 'Ultimate, once charged'], ['Space', 'Dodge'], ['Shift', 'Run'], ['Tab', 'Lock on to an enemy'], ['Scroll', 'Camera distance']]);
}
