import * as THREE from 'three';
import { EV } from '@core/events.js';
import { Figure } from './figure.js';
import { Hero } from './hero.js';
import { Brain } from './ai.js';
import { Control } from './control.js';
import { HEROES, HERO_IDS } from './data.js';
import { createHeroFx, shotKit } from './fx.js';
import { defineRecipes } from './recipes.js';
import { registerSounds } from './sounds.js';
import { createHud } from './hud.js';
import { heroPanel, heroTool, teach, guide } from './command.js';
import { createPage } from './page.js';
import { createIntro } from './intro.js';
import * as warlord from './model-warlord.js';
import * as archmage from './model-archmage.js';
import * as ranger from './model-ranger.js';
import * as paladin from './model-paladin.js';
// ============================================================================
// HEROES — game.hero. One hero goes to war per siege. Files: data (numbers, words) · hero (body, progress) · strikes, abilities (what they do) ·
// figure, rigging, clips, model-*, parts, gear, material (what they look like) · fx, recipes, sounds · control (player inside) · ai (on their own) · hud, page, command, intro.
// ============================================================================
const MODELS = { warlord, archmage, ranger, paladin };
export async function createHeroes(game) {
  const fx = createHeroFx(game), shot = shotKit(game), recipes = defineRecipes(game, fx, shot), figures = {}, heroes = {}, bus = game.bus; registerSounds(game); let slowT = 0, busy = false, premiere = false, hud = null, page = null, intro = null, chosen = remembered();
  const sys = {
    fx, recipes, EV, active: null, hero: null, id: chosen, list: HERO_IDS, data: HEROES, wards: [], v: new THREE.Vector3(), figures,
    get controlling() { return control.on; }, get position() { return sys.hero ? sys.hero.pos : null; }, get level() { return sys.hero ? sys.hero.level : (sys.record(chosen).level || 1); }, get ult() { return sys.hero ? sys.hero.ult : 0; }, get page() { return page; }, get intro() { return intro; }, get hud() { return hud; },
    // ---- the player's side
    takeControl() { const ok = control.take(); if (!ok && sys.active && game.state.playing && !control.on) sys.deny(); return ok; }, releaseControl() { return control.leave(); }, orderTo(x, z, y) { return !!sys.active && !sys.hero.down && ai.orderTo(x, z, y); }, revive(share) { return sys.hero && sys.active ? sys.hero.revive(share) : false; }, attack(t) { if (sys.active) ai.attack(t); }, ultimate() { return !!sys.active && ai.ultimate(); }, select() { if (sys.active && !control.on) game.build?.select?.(sys.active); },
    // which hero marches next; during a siege the choice waits for the next one
    choose(id) { if (!HEROES[id] || !sys.unlocked(id)) return false; chosen = id; try { localStorage.setItem('cs_hero', id); } catch { /* private mode: the choice lasts as long as the page */ } if (!sys.active) { sys.id = id; bus.emit(EV.HERO_SELECTED, { id }); } return true; }, get chosen() { return chosen; },
    unlocked: (id) => id === 'warlord' || !game.progress?.isUnlocked || !!game.progress.isUnlocked('hero', id),
    record(id) { return game.progress?.heroData?.(id) || sys.local(id); }, local: (id) => (locals[id] ||= { level: 1, xp: 0, points: 0, skills: {} }),
    // a hero's numbers and skills, whether they march or only stand on the page
    book: (id) => (heroes[id] ||= new Hero(game, sys, id)).load(),
    // ---- figures: built once, dressed again when the equipment changes
    figure(id) { const f = figures[id]; if (f) return f; const t0 = performance.now(), n = (figures[id] = new Figure(game, id, MODELS[id], sys.gear(id))); n.shoes = (side, speed) => { if (n.visible && !sys.staged) step(n, side, speed); }; sys.buildMs = Math.round(performance.now() - t0); return n; },
    gear(id) { const L = game.progress?.loadout?.(id), g = {}; if (L) for (const k in L) g[k] = L[k] ? L[k].look : null; return g; }, dress(id) { figures[id]?.build(sys.gear(id)); },
    tone: (H) => sys.glowTint ?? H.def.glow,
    // ---- what the body reports
    feel(k, p) { game.cameraCtl?.shake?.(k * (control.on ? 0.8 : 0.45), p); }, slow(k, t) { if (!control.on || game.timeScale < 1 || game.speed > 1) return; game.timeScale = k; slowT = t; },
    deny(slot) { game.audio.play('heroDeny'); if (slot && hud) hud.refuse(slot); }, onEvade() { if (control.on) hud?.note('Dodged', 0.7); }, onUltReady(H) { game.audio.play('heroUlt', control.on ? null : H.pos); if (control.on) hud?.note(`<b>F</b> ${H.def.abilities.f.name} is ready`, 3); }, onHurt(H, a) { if (control.on) hud?.wound(0.25 + (a / H.e.maxHp) * 3); },
    onDown(H) { if (!control.on) bus.emit(EV.TOAST, { text: `${H.def.name} is down and will rise in ${Math.ceil(H.downT)} s.`, tone: 'danger' }); }, onUp(H) { bus.emit(EV.TOAST, { text: `${H.def.name} stands again.`, tone: 'gold' }); },
    // stage for the hero page and films, model checks
    lab: (id, gear) => { const f = sys.figure(id); if (gear) f.build(gear); return f; },
  };
  const locals = {}, control = (sys.control = new Control(game, sys)), ai = (sys.ai = new Brain(game, sys));
  function step(f, side, speed) { const p = f.socket(side ? 'ftR' : 'ftL', sys.v, 0, 0, 0); game.audio.play('heroStep', p, { volume: 0.35 + Math.min(1, speed / 6) * 0.5 }); if (speed > 3 && game.world.heightAt(p.x, p.z) > p.y - 0.6) game.fx.spawn('footDust', p); }
  // ---- a siege begins and ends
  // spells and shots take the colour of a glowing weapon, else the hero's own
  function tint(H) { const w = sys.gear(H.id).weapon; sys.glowTint = w && w.glow !== null && w.glow !== undefined ? w.glow : undefined; shot.tint.value.set(sys.tone(H)); }
  function march({ resumed } = {}) {
    const want = resumed?.hero && HEROES[resumed.hero.id] ? resumed.hero.id : chosen, id = sys.unlocked(want) ? want : 'warlord', H = (heroes[id] ||= new Hero(game, sys, id)); H.fig = sys.figure(id); H.fig.u && (H.fig.u.uHStage.value.w = 0); sys.dress(id); sys.id = id; sys.hero = H; sys.active = H.e; H.load(); tint(H); bus.emit(EV.HERO_SELECTED, { id }); H.enter(); ai.reset(); ai.station(); if (resumed) return; premiere = true; teach(game, sys);
  }
  // ---- a siege that is closed and continued. Whoever lay on the ground is on his feet again, still sore
  const r3 = (v) => Math.round(v * 1e3) / 1e3, spot = (p) => [p.x, p.y, p.z].map(r3);
  sys.keep = () => { const H = sys.hero; return H ? { id: H.id, hp: H.down ? 0.6 : r3(H.e.hp / H.e.maxHp), ult: r3(H.ult), cd: { ...H.cd }, stat: { ...H.stat }, downs: H.downs, pos: H.down ? null : spot(H.pos), yaw: r3(H.yaw), post: spot(control.on ? H.pos : ai.post), firm: control.on || !!ai.ordered } : { id: chosen }; };
  sys.restore = (o) => {
    const H = sys.hero, whole = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite); if (!H || !o || o.id !== H.id) return; H.refresh(); H.e.hp = Math.min(1, Math.max(0.05, o.hp || 0.6)) * H.e.maxHp; H.ult = Math.min(1, Math.max(0, o.ult || 0)); for (const k in H.cd) H.cd[k] = Math.max(0, o.cd?.[k] || 0); Object.assign(H.stat, o.stat); H.downs = o.downs || 0;
    if (whole(o.post)) { ai.post.set(...o.post); ai.ordered = !!o.firm; } if (whole(o.pos)) { const [x, y, z] = o.pos; H.pos.set(x, game.paths.surfaceAt(x, z, y), z); H.yaw = o.yaw || 0; H.fig.place(H.pos.x, H.pos.y, H.pos.z, H.yaw); }
  };
  function home() { control.reset(); ai.reset(); for (const w of [...sys.wards]) w.end(); sys.wards.length = 0; if (sys.hero) sys.hero.leave(); sys.active = null; sys.hero = null; sys.id = chosen; sys.glowTint = undefined; fx.clear(); slowT = 0; premiere = false; hud?.reset(); intro?.stop(); }
  sys.postInit = async () => {
    hud = createHud(game, sys); page = createPage(game, sys); intro = createIntro(game, sys); guide(game); const ui = game.ui; ui.addPanel('hero', (e, kit) => heroPanel(game, sys, kit)); heroTool(game, sys); ui.addKey('KeyG', () => { if (sys.active && game.state.playing) sys.takeControl(); });
    ui.addDock({ id: 'hero', icon: 'hCrown', label: 'Hero', key: 'G', order: 20, tip: () => '<p>Fight as the hero yourself. The castle keeps working without you: towers shoot, crews repair, soldiers hold their orders.</p>', run: () => (sys.active ? sys.takeControl() : null), active: () => control.on, badge: () => (sys.active && sys.hero.data.points) || '', show: () => !!sys.active });
    game.jobs.add('heroes:chosen', function* () { yield; const f = sys.figure(sys.unlocked(chosen) ? chosen : 'warlord'); if (sys.staged || (sys.active && sys.hero.fig === f)) return; f.show(true); f.place(0, -60, 0, 0); f.draw(0.016, true); yield; game.renderer.compileAsync(f.crowd.mesh, game.camera, game.scene); if (!sys.staged && (!sys.active || sys.hero.fig !== f)) f.show(false); });
    bus.on(EV.RUN_START, march); bus.on(EV.EQUIPMENT, ({ hero }) => { if (figures[hero]) sys.dress(hero); if (sys.hero && sys.hero.id === hero) { sys.hero.refresh(); tint(sys.hero); } }); bus.on(EV.MODS, () => sys.active && sys.hero.refresh());
    bus.on(EV.NIGHT, () => { if (sys.hero) { sys.hero.dawn = true; sys.hero.downsTonight = 0; } }); bus.on(EV.WAVE_DONE, ({ wave }) => { if (sys.hero) sys.hero.gainXp(30 + 10 * wave); });
    bus.on(EV.ENEMY_KILLED, ({ enemy, source }) => { const H = sys.hero; if (!H || !sys.active) return; const own = source === sys.active, gold = enemy.def.gold || 5; H.gainXp(gold * (own ? 1 : 0.35)); if (own) { H.stat.kills++; H.charge(0.012 + gold * 0.0006); } const s = H.bonus('shatter'); if (s && enemy.frostT > 0 && !busy) { busy = true; const p = enemy.position.clone(); p.y += 1; game.fx.spawn('frostNova', p, { radius: 3.5, duration: 0.8 }); H.area(p, 3.5, s * H.power, { type: 'frost', spell: true }); busy = false; } });
    bus.on(EV.DAMAGE, ({ target, amount, source }) => {
      const H = sys.hero; if (!H || !sys.active) return; if (source === sys.active && target.team === 'attacker') { H.charge(amount / 2600); H.stat.damage += amount; control.lastHit = target; control.lastHitT = 4; if (control.on) hud.struck(); }
      if (sys.wards.length && target.team !== 'attacker' && target.position && !busy) for (const w of [...sys.wards]) { const d = Math.hypot(target.position.x - w.position.x, target.position.z - w.position.z); if (d > w.radius + (target.radius || 0)) continue; const kept = amount * 9; if (w.mirror && source && source.alive && source.team === 'attacker') { busy = true; H.strike(source, Math.min(kept, w.pool) * w.mirror, { type: 'arcane', spell: true, quiet: true }); busy = false; } w.drain(kept); }
    });
  };
  sys.fixedUpdate = (h) => { const H = sys.hero; if (!H || !sys.active) return; if (control.on) control.step(h); else ai.step(h); H.step(h); };
  sys.update = (dt, rdt) => {
    if (slowT > 0 && (slowT -= rdt) <= 0 && game.state.phase !== 'gameover') game.timeScale = 1; const H = sys.hero; page?.update(rdt); if (premiere && game.state.playing) { premiere = false; intro.play(H); } intro?.update(); // the camera belongs to the title until the first day has begun
    control.update(rdt);
    if (H && sys.active) { const f = H.fig, A = f.A; A.power += ((H.guarding && H.id === 'ranger' ? 1 : 0) - A.power) * Math.min(1, dt * (H.guarding ? 6 : 12)); A.aim += ((H.wish.aimYaw !== null || H.guarding ? pitchTo(H) : 0) - A.aim) * Math.min(1, dt * 10); f.frost = H.slowT > 0 ? 0.5 : 0; f.burn = H.burnT > 0 ? 1 : 0; glow(H, dt); f.draw(dt); swing(H, dt); }
    fx.update(); hud?.update(rdt);
  };
  function pitchTo(H) { const p = H.aim.point, d = Math.hypot(p.x - H.pos.x, p.z - H.pos.z); return d < 0.5 ? 0 : Math.max(-0.8, Math.min(0.8, Math.atan2(p.y - H.pos.y - 1.9, d))); }
  // the light of a weapon while power gathers in it; ultimate ready = embers in the steel
  function glow(H, dt) { const u = H.fig.u, A = H.action, cast = A && A.kind === 'cast' ? Math.min(1, H.fig.ct / ((A.clip.hits && A.clip.hits[0]) || 0.5)) : 0, want = Math.max(cast * (A && A.slot === 'f' ? 1 : 0.65), H.ult >= 1 ? 0.28 + 0.1 * Math.sin(game.time * 4) : 0, H.buffs.length && H.buffs.some((b) => b.id === 'cry' || b.id === 'valor' || b.id === 'divine') ? 0.3 : 0); u.uHCharge.value += (want - u.uHCharge.value) * Math.min(1, dt * 9); u.uHHeal.value = Math.max(0, u.uHHeal.value - dt); }
  // the arc in the air behind edge or mace head
  const a = new THREE.Vector3(), b = new THREE.Vector3(), LEN = { warlord: [0.55, 1.42], paladin: [0.3, 0.72] };
  function swing(H, dt) { const A = H.action, S = A && A.blade && A.clip.swing, on = !!S && H.fig.cname === A.name && H.fig.ct > S[0] - 0.03 && H.fig.ct < S[1] + 0.03; if (on) { const L = LEN[H.id] || LEN.warlord; if (fx.blade.n === 0) fx.blade.tint(A.blade.tint, A.blade.hot); H.fig.socket('wpn', a, 0, 0, L[0]); H.fig.socket('wpn', b, 0, 0, L[1]); if (dt > 0) fx.blade.push(b, a, fx.now()); } fx.blade.update(on, dt, fx.now()); }
  sys.reset = home; return sys;
}
function remembered() { try { const id = localStorage.getItem('cs_hero'); return HEROES[id] ? id : 'warlord'; } catch { return 'warlord'; } }
