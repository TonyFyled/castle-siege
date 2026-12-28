import * as THREE from 'three';
import { PLATEAU_Y } from '@core/config.js';
// ============================================================================
// INTRODUCTIONS — a film of five seconds when a hero marches for the first time; on every later siege only a glance of two seconds. Any key or
// click ends it. A film is a list of camera marks around the hero (he looks along +z, towards the gate) and a list of moments.
// ============================================================================
const SEEN = 'cs_hero_films', FULL = 5.0, GLANCE = 2.1, v = new THREE.Vector3(), w = new THREE.Vector3();
// marks: [second, camera x y z, look x y z, lens]
const FILMS = {
  warlord: { marks: [[0, 1.5, 0.45, 2.3, -0.1, 0.7, 0.4, 36], [1.5, 1.0, 0.7, 2.5, 0, 1.6, 0.1, 36], [2.2, -1.2, 0.8, 3.3, 0, 1.9, 0, 40], [5.0, -1.9, 1.5, 4.6, 0, 1.9, 0, 42]],
    acts: [[0.1, (f, p) => { f.fx.spawn('heroCast', v.set(p.x, p.y + 0.4, p.z + 0.6), { color: 0xff6a30 }); }], [1.55, (f, p) => { f.fx.spawn('heroCry', p, { radius: 7 }); f.audio.play('heroShout', p, { volume: 0.9 }); f.cameraCtl.shake(0.35, p); }]] },
  archmage: { marks: [[0, 3.4, 3.1, -1.2, 0, 1.7, 0, 38], [1.8, 2.9, 2.2, 2.1, 0, 2.0, 0, 38], [3.2, 0.4, 1.5, 3.6, 0, 2.2, 0, 40], [5.0, -0.9, 1.7, 3.5, 0, 2.0, 0, 38]],
    acts: [[0.2, (f, p) => { f.fx.spawn('heroStarfall', p, { radius: 3.4, time: 2.6 }); f.audio.play('heroStarfall', p, { volume: 0.4 }); }], [2.7, (f, p, H) => { H.fig.socket('wpn', w, 0, 0, 1); f.fx.spawn('heroSmite', p); f.fx.spawn('heroCast', w, { color: 0xa9b6ff }); f.audio.play('heroOrb', p); }]] },
  ranger: { marks: [[0, -1.3, 2.4, -3.0, 0.2, 1.5, 0.8, 40], [1.7, -2.7, 1.5, 0.4, 0, 1.6, 0.4, 38], [3.0, -1.3, 1.75, 2.9, 0, 2.0, 0, 34], [3.7, -0.9, 1.8, 3.1, 0, 2.05, 0, 32], [5.0, 2.0, 1.6, 3.8, 0, 1.9, 0, 40]],
    acts: [[3.15, (f, p, H) => { H.fig.socket('shd', w, 0, 0, 0.3); f.fx.spawn('heroLoose', w, { heavy: true, color: 0xa8f078, yaw: 0 }); f.audio.play('heroPierce', p); f.projectiles.fire({ type: 'heroShaft', from: w, to: v.set(p.x + 9, PLATEAU_Y + 15, p.z + 96), speed: 90, damage: 0, team: 'defender', source: H.e }); }]] },
  paladin: { marks: [[0, 0.9, 5.4, 2.9, 0, 0.9, 0.2, 40], [1.6, 1.3, 2.4, 3.2, 0, 1.4, 0, 38], [2.8, 1.0, 1.0, 3.8, 0, 2.3, 0, 42], [5.0, -1.2, 1.7, 4.3, 0, 1.9, 0, 40]],
    acts: [[0.1, (f, p) => f.audio.play('heroPray', p, { volume: 0.7 })], [1.7, (f, p) => { f.fx.spawn('heroSmite', p); f.fx.spawn('heroHeal', p, { radius: 5 }); f.audio.play('heroValor', p, { volume: 0.8 }); }]] },
};
export function createIntro(game, sys) {
  const { h, txt } = game.ui.dom, root = game.ui.root; let H = null, t = 0, film = null, next = 0, seen = {}; try { seen = JSON.parse(localStorage.getItem(SEEN) || '{}') || {}; } catch { /* private mode: every siege opens with the full film */ }
  game.ui.css('heroes-film', CSS);
  const name = h('b'), title = h('span'), line = h('p'), layer = h('div', { class: 'hero-film' }, h('i'), h('i'), h('div', { role: 'status' }, name, title, line), h('small', null, 'Any key to go on')); root.append(layer);
  // a smooth curve through the marks: value k of the film at second t
  function at(k) {
    const M = film.marks; let i = 0; while (i < M.length - 2 && t > M[i + 1][0]) i++; const a = M[i], b = M[i + 1], p = M[i - 1], q = M[i + 2], d = b[0] - a[0], u = Math.max(0, Math.min(1, (t - a[0]) / d)), u2 = u * u, u3 = u2 * u, m0 = p ? ((b[k] - p[k]) / (b[0] - p[0])) * d : 0, m1 = q ? ((q[k] - a[k]) / (q[0] - a[0])) * d : 0;
    return a[k] * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + b[k] * (3 * u2 - 2 * u3) + m1 * (u3 - u2);
  }
  const rig = { run(rdt, pos, look) {
    const p = H.pos; if (!game.paused) t += rdt; pos.set(p.x + at(1), p.y + at(2), p.z + at(3)); look.set(p.x + at(4), p.y + at(5), p.z + at(6)); v.subVectors(look, pos).setY(0).normalize(); const side = 0.55; pos.x += v.z * side; pos.z -= v.x * side; look.x += v.z * side; look.z -= v.x * side; /* the hero stands right of the middle, the name left */ pos.y = Math.max(pos.y, game.world.heightAt(pos.x, pos.z) + 0.25);
    while (next < film.acts.length && t >= film.acts[next][0]) film.acts[next++][1](game, p, H); layer.classList.toggle('named', t > FULL - GLANCE - 1.9 && t < FULL - 0.5); return at(7);
  } };
  // any key goes on; G goes straight into the hero's boots
  const rider = { key(c, down) { if (down) { self.stop(); if (c === 'KeyG') sys.takeControl(); } return true; }, pointer(kind) { if (kind === 'down') self.stop(); } };
  const self = {
    get playing() { return !!H; }, always: false,
    play(hero) {
      if (game.manual && !this.always) return false;               // stepped by a tool: nobody is watching
      if (matchMedia('(prefers-reduced-motion:reduce)').matches || !game.cameraCtl.takeover(rig, 0.01)) return false; const full = !seen[hero.id]; film = FILMS[hero.id]; H = hero; t = full ? 0 : FULL - GLANCE; next = 0; while (next < film.acts.length && film.acts[next][0] < t) next++;
      game.input.take(rider); sys.ai.pause(); hero.yaw = 0; hero.fig.play('intro', { blend: 0.01 }); hero.fig.ct = Math.min(t, 2.2); txt(name, hero.def.name); txt(title, hero.def.title); txt(line, full ? hero.def.line : ''); root.classList.add('hero-filming'); seen[hero.id] = 1; try { localStorage.setItem(SEEN, JSON.stringify(seen)); } catch { /* as above */ } return true;
    },
    // called every frame: the film ends by itself, or when the siege no longer has room for it
    update() { if (H && (t >= FULL || sys.hero !== H || !game.state.playing)) this.stop(); },
    stop() { if (!H) return; const was = H; H = null; layer.classList.remove('named'); root.classList.remove('hero-filming'); game.input.release(rider); if (game.cameraCtl.mode === 'rig') game.cameraCtl.release(null, 1.4); if (sys.hero === was) { if (was.fig.cname === 'intro') was.fig.stop(0.45); sys.ai.resume(false); } },
  }; return self;
}
const CSS = `
.hero-film{position:absolute;inset:0;z-index:18;pointer-events:none;visibility:hidden}.hero-filming .hero-film{visibility:visible}.cs.hero-filming>:not(.hero-film):not(.pages):not(.tip):not(.defs){opacity:0!important;visibility:hidden!important}
.hero-film>i{position:absolute;left:0;right:0;height:0;background:#050302;transition:height .5s ease-out}.hero-film>i:first-child{top:0}.hero-film>i+i{bottom:0}.hero-filming .hero-film>i{height:10.5vh}
.hero-film>small{position:absolute;right:2.2em;bottom:3.4vh;color:var(--dim);font-style:italic;font-size:1.05em}
.hero-film>div{position:absolute;left:7vw;bottom:16vh;opacity:0;transform:translateX(-1.4em);transition:opacity .5s,transform .9s cubic-bezier(.2,.8,.2,1);text-shadow:0 2px 6px rgba(0,0,0,.9)}.hero-film.named>div{opacity:1;transform:none}
.hero-film b{display:block;font-weight:400;font-size:3.8em;line-height:1;color:#fff0d4}.hero-film span{display:block;font-variant-caps:small-caps;font-size:1.5em;color:var(--candle);letter-spacing:.04em;margin:.15em 0 .3em}.hero-film p{font-style:italic;font-size:1.25em;max-width:24em;line-height:1.35;color:var(--bone)}
`;
