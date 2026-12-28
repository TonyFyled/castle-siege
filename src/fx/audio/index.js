import * as THREE from 'three';
import { SHARED } from '@core/shared.js';
import { WORLD } from '@core/config.js';
import { EV } from '@core/events.js';
import { ONESHOTS, LOOPS, SR, make, define, impulse, startWorker } from './synth.js';
import { createMusic } from './music.js';
// ============================================================================
// AUDIO ENGINE. Samples come from synth.js; this file owns the mixer, voices, positional audio, ambience and the AudioContext lifetime.
//   effects ─┐
//   ambience ┼─> master ─> compressor ─> limiter ─> out        (effects and music also feed one small stone-courtyard reverb)
//   music   ─┘
// Nothing here may throw: without Web Audio, or before the first gesture, every call is a silent no-op.
// ============================================================================
// name: [gain, min interval s, variants, reference distance m, reverb send, pitch spread]
const D = {
  bow: [0.42, 0.045, 4, 20, 0.05, 0.06], arrowHit: [0.4, 0.04, 4, 18, 0.05, 0.1], cannon: [1.0, 0.07, 3, 46, 0.32, 0.05], catapult: [0.8, 0.1, 2, 34, 0.15, 0.05], woodHit: [0.6, 0.06, 4, 24, 0.12, 0.08], woodBreak: [0.85, 0.09, 3, 32, 0.18, 0.07], stoneHit: [0.7, 0.06, 4, 28, 0.18, 0.09], stoneCollapse: [1.0, 0.25, 2, 55, 0.35, 0.05],
  fireWhoosh: [0.55, 0.09, 3, 26, 0.12, 0.1], explosion: [1.0, 0.08, 3, 50, 0.34, 0.07], lightning: [1.0, 0.12, 3, 60, 0.4, 0.05], frost: [0.75, 0.12, 2, 36, 0.35, 0.05], meteorFall: [0.8, 0.2, 2, 60, 0.25, 0.04], meteorImpact: [1.15, 0.2, 2, 75, 0.45, 0.04],
  ogreStep: [0.6, 0.12, 4, 30, 0.1, 0.07], ogreRoar: [0.95, 0.5, 3, 52, 0.4, 0.05], ogreSlam: [1.0, 0.15, 2, 46, 0.3, 0.05], sword: [0.36, 0.055, 5, 17, 0.12, 0.08], shieldBlock: [0.42, 0.07, 3, 18, 0.1, 0.08], armorHit: [0.36, 0.055, 4, 17, 0.1, 0.09], death: [0.42, 0.09, 6, 20, 0.14, 0.08], skeleton: [0.4, 0.09, 4, 18, 0.12, 0.09],
  magicCast: [0.55, 0.09, 3, 28, 0.3, 0.06], summon: [0.8, 0.4, 2, 42, 0.45, 0.04], shieldUp: [0.55, 0.2, 2, 28, 0.35, 0.04], ramHit: [1.0, 0.2, 3, 50, 0.32, 0.05], gateBreak: [1.15, 0.6, 1, 70, 0.42, 0.03], portcullis: [0.75, 0.6, 1, 42, 0.3, 0.02], oilPour: [0.6, 0.3, 2, 24, 0.1, 0.05], sizzle: [0.5, 0.12, 3, 22, 0.08, 0.08],
  spikes: [0.55, 0.09, 3, 20, 0.08, 0.08], hammer: [0.42, 0.08, 4, 22, 0.14, 0.05], build: [0.65, 0.12, 2, 30, 0.16, 0.05], upgrade: [0.55, 0.15, 1, 30, 0.3, 0], sell: [0.5, 0.1, 2, 30, 0.12, 0.03], coin: [0.35, 0.09, 3, 30, 0.08, 0.05], uiClick: [0.42, 0.03, 2, 30, 0, 0.02], uiHover: [0.3, 0.045, 1, 30, 0, 0.03], uiDeny: [0.5, 0.15, 1, 30, 0, 0],
  warHorn: [0.8, 1.5, 1, 90, 0.55, 0.02], victory: [0.8, 2, 1, 90, 0.4, 0], defeat: [0.85, 3, 1, 90, 0.5, 0], bell: [0.6, 0.6, 1, 80, 0.45, 0], charge: [0.5, 0.15, 2, 28, 0.25, 0.05], splash: [0.55, 0.1, 3, 24, 0.12, 0.09], footstep: [0.16, 0.05, 4, 10, 0.02, 0.12],
  owl: [0.35, 3, 1, 40, 0.5, 0.05], bird: [0.3, 0.3, 6, 26, 0.18, 0.08], shout: [0.4, 0.25, 6, 30, 0.35, 0.06], drumLow: [1, 0, 2, 60, 0.4, 0.01], drumMid: [1, 0, 2, 60, 0.35, 0.02], drumRim: [1, 0, 2, 60, 0.2, 0.03], drumRoll: [1, 0, 1, 60, 0.35, 0], lowBrass: [1, 0, 1, 60, 0.5, 0], anvil: [0.8, 0, 2, 60, 0.4, 0.02], toll: [0.9, 0, 1, 60, 0.6, 0], hideDrum: [1, 0, 2, 60, 0.4, 0.02], chant: [0.9, 0, 2, 60, 0.6, 0.01],
};
const LOOP_REF = { fire: 11, river: 34, army: 48, rumble: 40, hum: 16 }; const MAXV = 40;
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export function createAudio(game, cameraCtl) {
  let ctx = null, failed = false, N = null, now = 0; const raw = {}, bufs = {}, last = {}, voices = [], loops = new Set(), warned = new Set(), queue = [];
  const L = new THREE.Vector3(0, 20, 60), F = new THREE.Vector3(), U = new THREE.Vector3(), tmp = new THREE.Vector3(); const NOH = { stop() {}, setPosition() {}, setVolume() {} };
  const warn = (n) => { if (!warned.has(n)) { warned.add(n); console.warn(`audio: unknown sound "${n}"`); } };

  // --- samples: a worker synthesises everything during boot and the menu, so the frame loop never stalls. Without workers the
  // same code runs here, one sample every few frames and on demand.
  let worker = null;
  function buffer(name, v = 0) { const a = bufs[name] || (bufs[name] = []); if (a[v]) return a[v]; const r = raw[name] || (raw[name] = []), d = r[v] || make(name, v), b = ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); r[v] = null; return (a[v] = b); }
  const have = (name, v = 0) => !!(bufs[name]?.[v] || raw[name]?.[v]) || !(custom.has(name) ? extra : worker);
  // sounds other systems bring along: recipes collected while the managers are created, synthesised together in a second worker
  const custom = new Set(), recipes = []; let extra = null;
  // order matters: what the player hears first is prepared first
  for (const n of ['uiClick', 'uiHover', 'wind', 'pluck146.83', 'pluck220', 'pluck293.66', 'pluck440', 'fire', 'build', 'coin', 'drumLow', 'bow', 'arrowHit', 'warHorn', 'drumMid', 'drumRim', 'death', 'sword', 'cannon', 'explosion', 'stoneHit', 'bird', 'river', 'drone', 'choir', 'army', 'crickets', 'bell']) queue.push([n, 0]);
  for (const o of [ONESHOTS, LOOPS]) for (const n in o) if (!queue.some((e) => e[0] === n)) queue.push([n, 0]); for (let v = 1; v < 6; v++) for (const n in D) if (v < D[n][2]) queue.push([n, v]);

  worker = startWorker((n, v, d) => { if (d) (raw[n] || (raw[n] = []))[v] = d; if (--pending <= 0 && worker) { worker.terminate(); done = true; } }, () => { worker = null; }); let pending = queue.length, done = false; if (worker) worker.postMessage(queue);

  // --- context and mixer ------------------------------------------------------
  function boot() {
    if (ctx || failed) return; const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) { failed = true; return; }
    try {
      ctx = new AC({ latencyHint: 'interactive' }); const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; };
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12; const trim = g(0.8, ctx.destination); lim.connect(trim);
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -17; comp.knee.value = 14; comp.ratio.value = 3.2; comp.attack.value = 0.006; comp.release.value = 0.22; comp.connect(lim); const shelf = ctx.createBiquadFilter(); shelf.type = 'lowshelf'; shelf.frequency.value = 130; shelf.gain.value = -5; const air = ctx.createBiquadFilter(); air.type = 'highshelf'; air.frequency.value = 2200; air.gain.value = 2.5; shelf.connect(air); air.connect(comp);
      const master = g(0, shelf), effects = g(1, master), ambience = g(1, master), music = g(1, master);
      const conv = ctx.createConvolver(), ir = impulse(ctx.sampleRate), ib = ctx.createBuffer(2, ir[0].length, ctx.sampleRate); ib.copyToChannel(ir[0], 0); ib.copyToChannel(ir[1], 1); conv.buffer = ib;
      const wetFx = g(1, conv), wetMus = g(1, conv), wetOut = g(0.55, master); conv.connect(wetOut);
      N = { master, effects, ambience, music, wetFx, wetMus, comp, lim, out: trim }; levels(0.01); for (const l of loops) startLoop(l); resume();
    } catch (e) { failed = true; ctx = null; N = null; console.warn('audio unavailable: ' + e.message); }
  }
  function resume() { if (ctx && ctx.state === 'suspended' && ctx.resume) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* not allowed yet */ } } }
  const ramp = (p, v, tc = 0.06) => { if (Math.abs((p._t ?? -9) - v) < 0.002) return; p._t = v; p.setTargetAtTime(v, ctx.currentTime, tc); };
  function levels(tc = 0.05) { if (!N) return; const V = audio.volumes; ramp(N.master.gain, audio.muted ? 0 : V.master * V.master, tc); ramp(N.effects.gain, V.effects, tc); ramp(N.wetFx.gain, V.effects, tc); ramp(N.ambience.gain, V.ambience, tc); ramp(N.music.gain, V.music, tc); ramp(N.wetMus.gain, V.music, tc); }

  // --- positional helpers -------------------------------------------------------
  function panner(ref, pos) { const p = ctx.createPanner(); p.panningModel = 'equalpower'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = 1.15; p.maxDistance = 600; place(p, pos); return p; }
  function place(p, v, tc = 0) { if (p.positionX) { if (tc) { p.positionX.setTargetAtTime(v.x, ctx.currentTime, tc); p.positionY.setTargetAtTime(v.y, ctx.currentTime, tc); p.positionZ.setTargetAtTime(v.z, ctx.currentTime, tc); } else { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; } } else p.setPosition(v.x, v.y, v.z); }
  const falloff = (ref, d) => ref / (ref + 1.15 * Math.max(0, d - ref));
  // the ears hover between the point of interest and the camera, so a strategy view still hears the battle it looks at
  function listener() {
    const C = game.camera, T = cameraCtl && cameraCtl.target; F.set(0, 0, -1).applyQuaternion(C.quaternion); U.set(0, 1, 0).applyQuaternion(C.quaternion); if (T) { L.copy(T).lerp(C.position, 0.38); const d = L.distanceTo(C.position); if (d > 70) L.lerp(C.position, 1 - 70 / d); } else L.copy(C.position);
    const l = ctx.listener; if (l.positionX) { l.positionX.value = L.x; l.positionY.value = L.y; l.positionZ.value = L.z; l.forwardX.value = F.x; l.forwardY.value = F.y; l.forwardZ.value = F.z; l.upX.value = U.x; l.upY.value = U.y; l.upZ.value = U.z; } else { l.setPosition(L.x, L.y, L.z); l.setOrientation(F.x, F.y, F.z, U.x, U.y, U.z); }
  }
  function drop(v, t = 0.03) { const i = voices.indexOf(v); if (i >= 0) voices.splice(i, 1); try { v.g.gain.cancelScheduledValues(ctx.currentTime); v.g.gain.setTargetAtTime(0, ctx.currentTime, t); v.s.stop(ctx.currentTime + t * 6); } catch { /* already stopped */ } }
  function emit(name, pos, vol, pitch, bus, wet, when = 0) {
    const d = D[name], dist = pos ? L.distanceTo(pos) : 0, est = d[0] * vol * (pos ? falloff(d[3], dist) : 1); if (est < 0.012) return null;
    if (voices.length >= MAXV) { let q = null; for (const v of voices) if (!q || v.est < q.est) q = v; if (q.est >= est) return null; drop(q); }
    let v = (Math.random() * d[2]) | 0; if (!bufs[name]?.[v] && !raw[name]?.[v]) v = 0; if (!have(name)) return null;
    const s = ctx.createBufferSource(); s.buffer = buffer(name, v); const slow = 0.7 + 0.3 * clamp(game.timeScale ?? 1); s.playbackRate.value = clamp(pitch * (1 + (Math.random() * 2 - 1) * d[5]) * (bus === N.effects ? slow : 1), 0.25, 4);
    const g = ctx.createGain(); g.gain.value = d[0] * vol; let tail = s; if (pos && dist > 45) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(900, 17000 * Math.exp(-(dist - 45) / 75)); f.Q.value = 0.4; s.connect(f); tail = f; }
    tail.connect(g); let end = g; if (pos) { end = panner(d[3], pos); g.connect(end); } end.connect(bus); if (d[4] > 0) { const w = ctx.createGain(); w.gain.value = d[4] * (pos ? 0.6 + 0.8 * clamp(dist / 120) : 1); end.connect(w); w.connect(wet); }
    const vo = { s, g, est, name }; voices.push(vo); s.onended = () => { const i = voices.indexOf(vo); if (i >= 0) voices.splice(i, 1); end.disconnect(); }; s.start(when); return vo;
  }

  // --- loops: declared at any time, sounding whenever a context exists -----------
  function startLoop(l) { if (!ctx || l.s || l.dead || !have(l.name)) return; l.g = ctx.createGain(); l.g.gain.value = 0; const s = (l.s = ctx.createBufferSource()); s.buffer = buffer(l.name, 0); s.loop = true; s.playbackRate.value = l.pitch; s.connect(l.g); let end = l.g; if (l.p) { l.pan = panner(LOOP_REF[l.name] || (D[l.name] ? D[l.name][3] : 20), l.p); l.g.connect(l.pan); end = l.pan; } end.connect(l.bus === 'music' ? N.music : l.bus === 'ambience' ? N.ambience : N.effects); if (l.wet) { const w = ctx.createGain(); w.gain.value = l.wet; end.connect(w); w.connect(l.bus === 'music' ? N.wetMus : N.wetFx); } l.end = end; s.start(0, Math.random() * s.buffer.duration); l.g.gain.setTargetAtTime(l.v, ctx.currentTime, l.fade); }
  function mkLoop(name, pos, { volume = 1, pitch = 1, bus = 'effects', fade = 0.25, wet = 0, own = false } = {}) {
    const l = { name, p: pos ? new THREE.Vector3().copy(pos) : null, v: volume, pitch, bus, fade, wet, own, s: null, dead: false }; loops.add(l); if (ctx) startLoop(l);
    return { stop(t = 0.3) { if (l.dead) return; l.dead = true; loops.delete(l); if (l.s) { l.g.gain.cancelScheduledValues(ctx.currentTime); l.g.gain.setTargetAtTime(0, ctx.currentTime, t / 3); l.s.stop(ctx.currentTime + t * 2 + 0.05); const e = l.end; l.s.onended = () => e.disconnect(); } }, setPosition(p) { if (l.dead || !l.p || !p) return; l.p.copy(p); if (l.pan) place(l.pan, p, 0.05); }, setVolume(v, tc = 0.3) { if (l.dead || Math.abs(v - l.v) < 0.004) return; l.v = v; if (l.g) l.g.gain.setTargetAtTime(v, ctx.currentTime, tc); }, get volume() { return l.v; } };
  }

  // --- ambience: wind, river, insects, birds, nearby fires, the murmur of the besieging army ------------------------
  const amb = { wind: null, crickets: null, river: null, army: null, fires: [], birdT: 3, owlT: 9, shoutT: 4, scan: 0, src: null, armyN: 0, armyP: new THREE.Vector3() };
  function riverPoint(out) { const R = WORLD.river; let best = 1e18; for (let i = 0; i < R.length - 1; i++) { const ax = R[i][0], az = R[i][1], dx = R[i + 1][0] - ax, dz = R[i + 1][1] - az, t = clamp(((L.x - ax) * dx + (L.z - az) * dz) / (dx * dx + dz * dz)), x = ax + dx * t, z = az + dz * t, d = (x - L.x) ** 2 + (z - L.z) ** 2; if (d < best) { best = d; out.set(x, WORLD.waterLevel, z); } } return out; }
  function buildAmbience() { const o = { bus: 'ambience', own: true, volume: 0, fade: 1 }; amb.wind = mkLoop('wind', null, o); amb.crickets = mkLoop('crickets', null, o); amb.river = mkLoop('river', riverPoint(tmp), o); amb.army = mkLoop('army', tmp.set(0, 0, 120), { ...o, wet: 0.2 }); amb.fires = [0, 1, 2].map((i) => ({ h: mkLoop('fire', tmp.set(0, -500, 0), { ...o, pitch: 0.92 + i * 0.09 }), f: null })); amb.src = [...(game.world.fires || []).filter((f) => f.position && f.kind !== 'window').map((f) => ({ p: f.position, day: f.kind === 'torch' ? 0 : 0.6, g: f.kind === 'torch' ? 0.35 : 0.8 })), ...(game.world.campPoints || []).map((c) => ({ p: c.position || c, day: 0.6, g: 1 })).filter((c) => c.p.x !== undefined)]; }
  function ambience(rdt) {
    if (!amb.wind) buildAmbience(); const night = SHARED.uNight.value, high = clamp((game.camera.position.y - 25) / 90), phase = game.state?.phase, calm = phase !== 'night' || amb.armyN === 0;
    if ((amb.scan -= rdt) <= 0) {
      amb.scan = 0.4; amb.wind.setVolume(0.1 + 0.16 * night + 0.16 * high, 1.2); amb.crickets.setVolume(0.1 * night * (1 - 0.7 * high) * (calm ? 1 : 0.4), 1.5); amb.river.setPosition(riverPoint(tmp)); amb.river.setVolume(0.55, 1);
      const E = game.enemies?.getActiveEnemies?.() || []; let n = 0; tmp.set(0, 0, 0); for (const e of E) { if (e.alive === false || !e.position) continue; n++; tmp.add(e.position); } amb.armyN = n; if (n) { amb.armyP.copy(tmp).multiplyScalar(1 / n); amb.army.setPosition(amb.armyP); } amb.army.setVolume(n ? 0.95 * Math.min(1, Math.sqrt(n / 42)) : 0, 0.9);
      // three nearest burning fires get a crackle voice
      for (const s of amb.src) s.d = L.distanceTo(s.p) / s.g; amb.src.sort((a, b) => a.d - b.d); const near = amb.src.slice(0, 3).filter((s) => s.d < 90); for (const v of amb.fires) if (v.f && !near.includes(v.f)) { v.f = null; v.h.setVolume(0, 0.15); } for (const s of near) { let v = amb.fires.find((q) => q.f === s); if (!v) { v = amb.fires.find((q) => !q.f && q.h.volume < 0.01); if (!v) continue; v.f = s; } v.h.setPosition(s.p); v.h.setVolume(s.g * (s.day + (1 - s.day) * clamp((night - 0.2) * 1.6)) * 0.9, 0.3); }
    }
    const around = (r0, r1, h) => { const a = Math.random() * 6.283, r = r0 + (r1 - r0) * Math.random(); return tmp.set(L.x + Math.cos(a) * r, L.y + h, L.z + Math.sin(a) * r); };
    if (night < 0.45 && (amb.birdT -= rdt) <= 0) { amb.birdT = 2.2 + Math.random() * 7; const p = around(18, 60, 4), n = 1 + ((Math.random() * 2.4) | 0); for (let i = 0; i < n; i++) emit('bird', p, 0.8 * (1 - night * 2), 1, N.ambience, N.wetFx, ctx.currentTime + i * (0.7 + Math.random())); }
    if (night > 0.6 && (amb.owlT -= rdt) <= 0) { amb.owlT = 16 + Math.random() * 26; if (calm) emit('owl', around(40, 90, 8), 1, 1, N.ambience, N.wetFx); }
    if (amb.armyN > 5 && (amb.shoutT -= rdt) <= 0) { amb.shoutT = 1.1 + Math.random() * 4.5; emit('shout', tmp.copy(amb.armyP).add(F.set((Math.random() - 0.5) * 24, 1.6, (Math.random() - 0.5) * 24)), 0.9, 1, N.effects, N.wetFx); }
  }

  const music = createMusic({ game, have, emit: (n, v, when, pitch = 1) => N && emit(n, null, v, pitch, N.music, N.wetMus, when), ctx: () => ctx, nodes: () => N, buffer, loop: mkLoop, voices });
  let synT = 0;
  const audio = {
    // audio.define('boneHorn', (k) => { const d = k.buf(2); …; return k.finish(d, 0.9); }, { gain, gap, variants, ref, reverb, pitch, loop })  — call it while your manager is created
    sample: (name, v = 0) => make(name, v), takes: (name) => (D[name] ? D[name][2] : 1),   // for tests: one take of a sound as numbers
    define(name, fn, { gain = 0.6, gap = 0.1, variants = 1, ref = 30, reverb = 0.15, pitch = 0.04, loop = false } = {}) { define(name, fn, loop); custom.add(name); recipes.push([name, fn, loop]); D[name] = [gain, gap, variants, ref, reverb, pitch]; if (!audio.names.includes(name)) audio.names.push(name); for (let v = 0; v < variants; v++) queue.push([name, v]); },
    muted: false, volumes: { master: 0.9, music: 0.8, effects: 1, ambience: 0.9 }, names: Object.keys(D),
    play(name, pos, opts) {
      const d = D[name]; if (!d || !ONESHOTS[name]) { warn(name); return null; } if (!ctx || audio.muted || document.hidden) return null; if (pos && !(isFinite(pos.x) && isFinite(pos.y) && isFinite(pos.z))) return null;
      const t = ctx.currentTime; if (last[name] !== undefined && t - last[name] < d[1]) return null; try { const v = emit(name, pos || null, clamp(opts?.volume ?? 1, 0, 2), opts?.pitch ?? 1, N.effects, N.wetFx); if (v) last[name] = t; if (v && (name === 'victory' || name === 'defeat' || name === 'warHorn')) music.duck(name === 'warHorn' ? 3 : 5.5); } catch (e) { warn(name + ' (' + e.message + ')'); } return null;
    },
    loop(name, pos, opts) { if (!LOOPS[name] && !ONESHOTS[name]) { warn(name); return NOH; } return mkLoop(name, pos, opts || {}); },
    unlock() { boot(); resume(); },
    setVolume(c, v) { if (!(c in audio.volumes)) { warn('channel ' + c); return; } audio.volumes[c] = clamp(+v || 0); levels(); },
    toggleMute() { audio.muted = !audio.muted; levels(0.03); return audio.muted; },
    setMusicIntensity(v) { music.target = clamp(+v || 0); },
    update(dt, rdt) {
      if (!ctx) return; rdt = Math.min(rdt, 0.25); try {
        if (queue.length && (synT -= rdt) <= 0) { synT = worker ? 0 : 0.07; for (let i = 0; i < queue.length; i++) { const [n, v] = queue[i]; if (bufs[n]?.[v]) { queue.splice(i--, 1); continue; } if (raw[n]?.[v] || !(custom.has(n) ? extra : worker)) { buffer(n, v); queue.splice(i, 1); break; } } }
        for (const l of loops) if (!l.s) startLoop(l);
        listener(); ambience(rdt); music.update(rdt);
      } catch (e) { warn('update (' + e.message + ')'); }
    },
    postInit() {
      if (recipes.length) { let left = 0; const jobs = []; for (const [n] of recipes) for (let v = 0; v < D[n][2]; v++) { jobs.push([n, v]); left++; } extra = startWorker((n, v, d) => { if (d) (raw[n] || (raw[n] = []))[v] = d; else console.warn(`audio: recipe "${n}" failed`); if (--left <= 0 && extra) extra.terminate(); }, () => { extra = null; }, recipes); if (extra) extra.postMessage(jobs); }
      const go = () => audio.unlock(); for (const t of ['pointerdown', 'keydown', 'touchend']) addEventListener(t, go, { capture: true, passive: true });
      document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) { try { const p = ctx.suspend(); if (p && p.catch) p.catch(() => {}); } catch { /* offline context */ } } else resume(); }); music.postInit(EV);
    },
    reset() { for (const v of voices.slice()) if (v.name !== 'uiClick') drop(v, 0.12); for (const l of [...loops]) if (!l.own) { l.dead = true; loops.delete(l); if (l.s) { l.g.gain.setTargetAtTime(0, ctx.currentTime, 0.1); l.s.stop(ctx.currentTime + 0.7); const e = l.end; l.s.onended = () => e.disconnect(); } } amb.armyN = 0; amb.scan = 0; music.reset(); },
    stats: () => ({ ctx: ctx ? ctx.state : failed ? 'unavailable' : 'locked', voices: voices.length, loops: loops.size, queued: queue.length, worker: done ? 'finished' : worker ? 'busy' : 'none', pending, intensity: +music.level.toFixed(2), score: music.style, bossScore: music.boss }), get context() { return ctx; }, get nodes() { return N; },
  };
  return audio;
}
