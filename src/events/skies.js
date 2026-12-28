import * as THREE from 'three';
import { clamp, lerp } from '@core/utils.js';
import { EV } from '@core/events.js';
import { PLATEAU_Y, KEEP } from '@core/config.js';
import { BOOK } from './book.js';
// ============================================================================
// SKIES — rain, thunderstorm, fog, blizzard and the three rare nights. The look is driven through world.env.weather, the numbers through mods (book.js);
// here live the things that strike: lightning, wild magic, the ravings of a red moon, the sun going out.
// ============================================================================
// dead trees of the field: lightning likes them. Spires of the castle catch it unharmed (the masons put rods up long ago).
const TREES = [[-34, 96], [30, 108], [62, 64], [-58, 62], [-19, 118], [22, 76], [70, 0], [98, 84]], SPIRES = [[KEEP.x, KEEP.z, 40], [-30, 28, 24], [30, 28, 24]];
const LOOPS = { rain: [['evRain', 0.5], ['evGale', 0.12]], storm: [['evRain', 0.75], ['evGale', 0.45]], fog: [['evGale', 0.07]], blizzard: [['evGale', 0.85]], bloodmoon: [['evBlood', 0.5]], arcanestorm: [['evArcane', 0.45], ['evGale', 0.15]], eclipse: [['evDark', 0.5]] };
const MOOD = { bloodmoon: { tint: [1.05, 0.97, 0.95], sat: 0.84, contrast: 1.03, vignette: 1.12 }, arcanestorm: { tint: [0.99, 1.0, 1.03], sat: 0.90, contrast: 1.02, vignette: 1.1, shimmer: 0.25 }, eclipse: { tint: [1.03, 0.99, 0.98], sat: 0.80, contrast: 1.04, vignette: 1.2 }, blizzard: { tint: [0.97, 1.0, 1.05], sat: 0.84, contrast: 1.05, vignette: 1.1 }, storm: { tint: [0.96, 1.0, 1.04], sat: 0.88, contrast: 1.01, vignette: 1.06 }, fog: { tint: [1, 1, 1], sat: 0.86, contrast: 1.04, vignette: 1 }, rain: { tint: [0.98, 1.0, 1.02], sat: 0.92, contrast: 1.0, vignette: 1 } };

export function createSkies(game, events) {
  const W = () => game.world, V = new THREE.Vector3(), P = new THREE.Vector3(), near = [], burning = []; const later = [];   // later: [seconds left, fn]
  const after = (s, fn) => later.push({ t: s, fn });
  const thunder = (p, loud = 1) => { const d = p ? game.camera.position.distanceTo(p) : 400; after(clamp(d / 340, 0.02, 2.2), () => game.audio.play(d < 170 && loud > 0.8 ? 'lightning' : 'evThunder', null, { volume: loud * clamp(1.15 - d / 420, 0.25, 1), pitch: 0.9 + 0.2 * Math.random() })); };
  const sound = (e) => { e.data.loops = (LOOPS[e.id] || []).map(([n, v]) => game.audio.loop(n, null, { bus: 'ambience', volume: v * (e.data.k ?? 1), fade: 5, wet: 0.05 })); };
  const open = (e, seconds) => { const b = BOOK[e.id], k = e.data.k = e.power < 0.75 ? 0.72 : 1, look = {}; for (const c in b.look) look[c] = c === 'over' ? b.look[c] : b.look[c] * k; W().env.weather.set('event:' + e.id, look, seconds); if (MOOD[e.id]) game.post?.mood('event:' + e.id, MOOD[e.id], seconds); sound(e); };
  const close = (e, hard) => { if (hard) { game.post?.mood('event:' + e.id, null, 0.01); } else { W().env.weather.clear('event:' + e.id, 11); game.post?.mood('event:' + e.id, null, 8); } for (const l of e.data.loops || []) l.stop(hard ? 0.05 : 6); };

  // ---- a bolt from the clouds: kinked on the way down, forked, with the flash in the clouds above it --------------
  const BOLT = Array.from({ length: 13 }, () => new THREE.Vector3());
  function bolt(p, { width = 0.42, color, dur = 0.34, top = 105 } = {}) {
    const n = BOLT.length, ox = (Math.random() - 0.5) * 46, oz = (Math.random() - 0.5) * 46; let kx = 0, kz = 0; for (let i = 0; i < n; i++) { const u = i / (n - 1); if (i && i < n - 1) { kx += (Math.random() - 0.5) * 9; kz += (Math.random() - 0.5) * 9; } const s = 1 - u; BOLT[i].set(p.x + ox * s + kx * Math.sin(u * Math.PI), lerp(top, p.y, u), p.z + oz * s + kz * Math.sin(u * Math.PI)); }
    game.fx.lightning(BOLT, { width, duration: dur, branches: 6, ...(color ? { color } : {}) }); const c = game.camera.position; W().env.weather.flashAt(BOLT[0].x - c.x, BOLT[0].y - c.y, BOLT[0].z - c.z, 1); W().env.lightning = Math.max(W().env.lightning, 0.75);
  }
  function strike(e) {
    const r = e.rng(), L = game.enemies.getActiveEnemies(), towers = game.defense.structures.filter((s) => s.alive && s.kind === 'tower' && s.build >= 1); let hit = 'field', t = null;
    if (r < 0.46 && L.length) { let best = -1; for (let i = 0; i < 6; i++) { const q = L[(e.rng() * L.length) | 0]; if (!q.alive || q.inside) continue; const s = (q.big ? 3 : 1) + e.rng(); if (s > best) { best = s; t = q; } } if (t) { hit = 'enemy'; P.copy(t.position); P.y += (t.height || 2) * 0.8; } }
    else if (r < 0.46 + 0.10 * e.power && towers.length) { t = towers[(e.rng() * towers.length) | 0]; hit = 'tower'; P.set(t.position.x, t.position.y + (t.height || 8), t.position.z); }
    else if (r < 0.72) { const s = SPIRES[(e.rng() * SPIRES.length) | 0]; hit = 'spire'; P.set(s[0], PLATEAU_Y + s[2], s[1]); }
    if (!t && hit !== 'spire') { const q = TREES[(e.rng() * TREES.length) | 0]; hit = 'tree'; P.set(q[0], W().heightAt(q[0], q[1]) + 5, q[1]); }
    bolt(P); thunder(P); game.cameraCtl.shake(0.22, P); const foot = V.set(P.x, W().heightAt(P.x, P.z), P.z);
    if (hit === 'enemy') { game.fx.spawn('lightningImpact', foot, {}); game.damage.applyArea(foot, 3.6, 95 * (0.8 + 0.1 * (game.waves.wave || 1)), null, { team: 'attacker', type: 'lightning', falloff: 0.6 }); for (const q of game.enemies.queryRadius(foot.x, foot.z, 3.6, near)) game.enemies.applyStatus(q, 'stun', { duration: 1.1 }); game.damage.applyArea(foot, 3, 24 * e.power, null, { team: 'defender', type: 'lightning', structures: 0 }); game.fx.decal('scorch', foot, { radius: 2.4, duration: 40 }); }
    else if (hit === 'tower') { game.fx.spawn('lightningImpact', P, {}); game.fx.spawn('sparks', P, {}); game.damage.applyDamage(t, t.maxHp * 0.10 * e.power, null, { type: 'lightning', point: P.clone() }); e.data.towers = (e.data.towers || 0) + 1; if (e.data.towers === 1) game.ui?.toast?.(`Lightning strikes a tower: ${Math.round(10 * e.power)} % of its strength is gone`, 'warn'); }
    else if (hit === 'spire') { game.fx.spawn('lightningImpact', P, {}); }
    else { game.fx.spawn('lightningImpact', foot, {}); game.fx.spawn('woodBurst', P, { count: 14 }); game.fx.decal('scorch', foot, { radius: 2, duration: 60 }); burning.push({ h: game.fx.fire(P, { scale: 1.5, kind: 'campfire' }), t: 14 }); }
    e.data.strikes = (e.data.strikes || 0) + 1; e.data.last = hit; return hit;
  }
  // sheet lightning far off: light in the clouds, a grumble a moment later
  function flicker(e) { const a = e.rng() * 6.28; W().env.weather.flashAt(Math.cos(a), 0.12 + 0.3 * e.rng(), Math.sin(a), 0.5 + 0.4 * e.rng()); W().env.lightning = Math.max(W().env.lightning, 0.16 + 0.12 * e.rng()); thunder(null, 0.35 + 0.3 * e.rng()); }

  // ---- wild magic: a rune burns itself into the ground, then bursts. It does not ask whose side anyone is on ---------
  function wild(e) {
    const L = game.enemies.getActiveEnemies(); let x, z; const r = e.rng(); if (r < 0.62 && L.length) { const q = L[(e.rng() * L.length) | 0]; x = q.position.x + (e.rng() - 0.5) * 4; z = q.position.z + (e.rng() - 0.5) * 4; } else { x = (e.rng() - 0.5) * 80; z = 48 + e.rng() * 60; }
    const p = new THREE.Vector3(x, W().heightAt(x, z), z); game.fx.spawn('runeCircle', p, { radius: 4.4, duration: 1.7, kind: 'summon', color: 0x9a6bff }); game.audio.play('evZap', p, { volume: 0.25, pitch: 1.6 });
    after(1.5, () => { if (!events.is('arcanestorm')) return; bolt(p, { width: 0.34, color: 0xa07bff, dur: 0.3, top: 80 }); game.fx.spawn('magicBurst', p, { scale: 1.6 }); game.audio.play('evZap', p, { volume: 1 }); game.cameraCtl.shake(0.2, p); const kills = game.damage.applyArea(p, 4.6, 120 * (0.8 + 0.1 * (game.waves.wave || 1)), null, { team: 'attacker', type: 'magic', falloff: 0.5 }); game.damage.applyArea(p, 4.2, 26 * e.power, null, { team: 'defender', type: 'magic', structures: 0.5 }); game.fx.decal('scorch', p, { radius: 3, duration: 30 }); e.data.bursts = (e.data.bursts || 0) + 1; return kills; });
  }

  // ---- films: the rare nights open with a few seconds of cinema (skippable, never while the player is busy) -------------
  const moonAt = new THREE.Vector3(), ez = (t) => t * t * (3 - 2 * t);
  const stage = (on) => game.ui?.slot?.('events')?.closest('.cs')?.classList.toggle('cine', on || game.cameraCtl.mode === 'cinematic');
  const film = (o) => { if (game.params?.has?.('nofilm') || !game.cameraCtl.play({ bars: 1, slow: 0.35, blend: 1.4, skippable: true, onEnd: () => stage(false), ...o })) return false; stage(true); return true; };
  // the sky turns while the film runs; without a film it takes its time. Game time crawls during a film, so the change is counted in slowed seconds.
  const reveal = (e, during, alone) => { const seen = !e.quiet && FILMS[e.id](); e.data.film = seen; open(e, e.quiet ? 0.05 : seen ? during : alone); };
  const FILMS = {
    // over the battlements toward the field: the moon has risen between the towers, red and too large
    bloodmoon() { return film({ dur: 7.5, fov: 34, run(t, pos, look) { const u = ez(clamp(t / 7.5)); W().sky.dome.material.uniforms.uMoonPos.value.toArray(MD); pos.set(lerp(-14, -10.5, u), PLATEAU_Y + lerp(9, 17, u), lerp(-4, 1, u)); moonAt.set(MD[0], lerp(MD[1] * 0.42, MD[1] * 0.98, u), MD[2]).multiplyScalar(100); look.copy(pos).add(moonAt); } }); },
    // from the field back at the keep, the curtains of light opening above it
    arcanestorm() { return film({ dur: 7.5, fov: 46, run(t, pos, look) { const u = ez(clamp(t / 7.5)); pos.set(lerp(24, 15, u), W().heightAt(20, 74) + lerp(3.2, 6, u), lerp(78, 70, u)); look.set(0, PLATEAU_Y + lerp(13, 44, u), -18); } }); },
    // the sun over the western wall while the moon slides across it
    eclipse() { return film({ dur: 9.5, fov: 30, slow: 0.5, run(t, pos, look) { const u = ez(clamp((t - 6.2) / 3.2)), s = W().sky.dome.material.uniforms.uSunPos.value; pos.set(16, PLATEAU_Y + 11.5, 9); moonAt.copy(s).multiplyScalar(100); moonAt.x += lerp(0, 34, u); moonAt.y += lerp(-1.5, -40, u); look.copy(pos).add(moonAt); } }); },
  };
  const MD = [0, 0, 0];

  const common = {
    begin(e) { open(e, e.quiet ? 0.05 : 9); if (e.id === 'storm') { e.data.next = 4; e.data.flick = 1.5; } if (e.id === 'blizzard') e.data.next = 3; },
    step(e, h) { const D = e.data; if (e.id === 'storm') { if ((D.next -= h) <= 0) { D.next = lerp(6, 10.5, e.rng()) / e.power; strike(e); } if ((D.flick -= h) <= 0) { D.flick = 1.6 + 3.4 * e.rng(); flicker(e); } } else if (e.id === 'blizzard' && (D.next -= h) <= 0) { D.next = 2.4; freeze(e); } },
    stop(e, hard) { close(e, hard); },
  };
  // the cold gets into whoever stands in the open: now and then a raider's joints lock for a moment. Fires keep the castle's people warm.
  function freeze(e) { const L = game.enemies.getActiveEnemies(); let n = 0; for (let i = 0; i < 4 && L.length; i++) { const q = L[(e.rng() * L.length) | 0]; if (q.alive && !q.inside && q.position.z > 40) { game.enemies.applyStatus(q, 'frost', { duration: 2.2, factor: q.big ? 0.75 : 0.5 }); n++; } } e.data.frozen = (e.data.frozen || 0) + n; }

  game.bus.on(EV.BOSS_SPAWN, ({ enemy }) => { if (!events.is('bloodmoon') || !enemy) return; game.damage.setMaxHp(enemy, enemy.maxHp * 1.3); enemy.hp = enemy.maxHp; game.ui?.toast?.('The red moon feeds their champion: +30 % health', 'danger'); });
  const handlers = {
    rain: common, storm: common, fog: common, blizzard: common,
    bloodmoon: { begin(e) { reveal(e, 1.7, 6); game.audio.play('evHowl', null, { volume: 0.9 }); e.data.next = 24; }, step(e, h) { if ((e.data.next -= h) <= 0) { e.data.next = 26 + 22 * e.rng(); game.audio.play('evHowl', null, { volume: 0.4 }); } }, stop(e, hard) { close(e, hard); } },
    arcanestorm: { begin(e) { reveal(e, 1.8, 6); game.audio.play('evZap', null, { volume: 0.8, pitch: 0.7 }); e.data.next = 11; e.data.flick = 3; }, step(e, h) { if (game.state.phase !== 'night') return; if ((e.data.next -= h) <= 0) { e.data.next = lerp(6.5, 11, e.rng()) / e.power; wild(e); } if ((e.data.flick -= h) <= 0) { e.data.flick = 2.5 + 5 * e.rng(); const a = e.rng() * 6.28; W().env.weather.flashAt(Math.cos(a), 0.3, Math.sin(a), 0.5); } }, stop(e, hard) { close(e, hard); } },
    // night never falls: the sun stands where it stood, black. World and shaders see the dark through the eclipse channel.
    eclipse: { begin(e) { reveal(e, 3.4, 9); W().env.target = 0; if (e.quiet) W().env.night = 0; game.audio.play('evEclipse', null, { volume: 1 }); }, step() { W().env.target = 0; },
      stop(e, hard) { close(e, hard); const p = game.state.phase; if (hard) return; if (p === 'night' || p === 'dusk') W().env.target = 1; else if (e.survived) spoils(e); } },
  };
  // the astronomers pay for what fell from the sky
  function spoils(e) { const n = game.waves.wave || 1, gold = game.economy.addGold(70 + 12 * n, 'event'), got = game.progress?.grant?.({ item: { rarity: 2 } }, 'Solar eclipse'); e.outcome = `Sky iron: ${gold} gold${got?.item ? ' and ' + (got.item.name || 'a piece of armour') : ''}.`; game.ui?.toast?.(e.outcome, 'gold'); game.audio.play('evGood'); }
  return {
    handlers, strike, wild,
    draw(dt) { for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) { const f = later[i].fn; later.splice(i, 1); f(); } for (let i = burning.length - 1; i >= 0; i--) if ((burning[i].t -= dt) <= 0) { burning[i].h.stop(3); burning.splice(i, 1); } },
    reset() { later.length = 0; burning.length = 0; },
  };
}
