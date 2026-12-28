import { SHARED } from '@core/shared.js';
// ============================================================================
// GENERATIVE SCORE in D minor. Day: a solitary lute improvising over slow chords. Night: drone and wordless choir under war drums whose
// pattern, tempo and weight follow the battle intensity. All events are scheduled slightly ahead on the audio clock, from the game's update.
// ============================================================================
const SEMI = (n) => Math.pow(2, n / 12), D3 = 146.83, BASES = [146.83, 220, 293.66, 440];
const SCALE = [0, 2, 3, 5, 7, 9, 10];                                                         // D dorian
const deg = (d) => { const o = Math.floor(d / 7); return SCALE[d - o * 7] + o * 12; };
const CHORDS = [[0, 2, 4], [6, 8, 10], [3, 5, 7], [4, 6, 8], [2, 4, 6], [0, 2, 4], [5, 7, 9]];                 // scale degrees: Dm C G Am F Dm Bdim-ish
const PROG = [[0, 1, 4, 0], [0, 4, 1, 3], [0, 2, 1, 0], [4, 1, 0, 0]];
// 16 steps; values are velocities: low drum, mid drum, rim
const P = [
  { low: [1, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0, 0, 0, 0] },
  { low: [1, 0, 0, 0, 0, 0, 0.6, 0, 0.9, 0, 0, 0, 0, 0, 0, 0], mid: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.55, 0, 0.4, 0] },
  { low: [1, 0, 0, 0.55, 0, 0, 0.8, 0, 1, 0, 0, 0.5, 0, 0, 0, 0], mid: [0, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0, 0, 0.8, 0, 0.5, 0.45], rim: [0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0, 0, 0, 0.3, 0] },
  { low: [1, 0, 0, 0.7, 0, 0, 0.9, 0, 1, 0, 0.6, 0, 0.8, 0, 0, 0.6], mid: [0, 0, 0.5, 0, 0.9, 0, 0.45, 0.45, 0, 0, 0.5, 0, 0.95, 0.4, 0.6, 0.6], rim: [0.3, 0.15, 0.4, 0.15, 0.3, 0.15, 0.4, 0.15, 0.3, 0.15, 0.4, 0.15, 0.3, 0.15, 0.4, 0.3] },
];
// each host marches to its own drum. `add`: an extra voice over the common pattern; `call`: a slow motif, semitones from D, one note every two bars; `pace` bends the tempo
const S16 = (s) => [...s].map((c) => (c === '.' ? 0 : +c / 9));
const HOSTS = {
  iron: { pace: 1, low: 0.9, add: [['drumRim', S16('9.3.6.3.9.3.6.55'), 0.6], ['anvil', S16('....5.......5...'), 0.42]], call: ['lowBrass', [0, 7, 5, 0], 0.5], choir: 0.8 },
  undead: { pace: 0.84, low: 0.7, add: [['toll', S16('9...............'), 0.5]], bars: 2, call: ['choirHit', [0, 1, 0, -2], 0.3], choir: 1.5 },
  orc: { pace: 1.14, low: 0.8, add: [['hideDrum', S16('9..7..8.9..7.68.'), 1.25]], call: ['lowBrass', [0, 3, 0, -2], 0.6], choir: 0.45 },
  infernal: { pace: 1.04, low: 1, add: [['hideDrum', S16('9.......7...6...'), 0.5], ['anvil', S16('..............4.'), 0.24]], call: ['chant', [0, 1, 6, 1], 0.75], choir: 1.1 },
};
export function createMusic({ game, have, emit, ctx, nodes, buffer, loop }) {
  let step = 0, tNext = 0, lute = { t: 0, bar: 0, prog: PROG[0], rest: 0, mel: 7 }, duckT = 0, wave = 0, pads = null, padT = 0, host = null, boss = 0, omen = 0;
  const r = Math.random;
  function note(semi, vel, when, pan = 0) { const f = D3 * SEMI(semi); let b = BASES[0]; for (const x of BASES) if (Math.abs(Math.log2(f / x)) < Math.abs(Math.log2(f / b))) b = x; if (!have('pluck' + b)) return; const c = ctx(), N = nodes(), s = c.createBufferSource(), g = c.createGain(), w = c.createGain(), lp = c.createBiquadFilter(); s.buffer = buffer('pluck' + b, 0); s.playbackRate.value = f / b; lp.type = 'lowpass'; lp.frequency.value = 1500 + 3800 * vel; g.gain.value = 0.34 * vel; w.gain.value = 0.5; s.connect(lp); lp.connect(g); let end = g; if (c.createStereoPanner) { end = c.createStereoPanner(); end.pan.value = pan; g.connect(end); } end.connect(N.music); end.connect(w); w.connect(N.wetMus); s.onended = () => end.disconnect(); s.start(when); }
  // one bar of 6/8: broken chord with a wandering melody on top, leaving plenty of air
  function luteBar(t, beat) {
    const ch = CHORDS[lute.prog[lute.bar % 4]], hum = () => (r() - 0.5) * 0.022; note(deg(ch[0]) - (ch[0] > 3 ? 12 : 0), 0.75, t, -0.15); const pat = [[1, 1], [2, 2], [3, 0], [4, 2], [5, 1]]; for (const [s, i] of pat) if (r() < 0.62) note(deg(ch[i]) + (s > 3 && r() < 0.4 ? 12 : 0), 0.3 + r() * 0.2, t + s * beat + hum(), -0.05);
    if (lute.bar % 8 > 1 || r() < 0.3) { let s = r() < 0.5 ? 0 : 1; while (s < 6) { if (r() < 0.55) { lute.mel += [-2, -1, -1, 1, 1, 2][(r() * 6) | 0]; if (lute.mel < 6) lute.mel += 3; if (lute.mel > 13) lute.mel -= 3; if (s === 0 || r() < 0.3) { let b = ch[0] + 7; for (const x of ch) if (Math.abs(x + 7 - lute.mel) < Math.abs(b - lute.mel)) b = x + 7; lute.mel = b; } note(deg(lute.mel), 0.55 + r() * 0.3, t + s * beat + hum(), 0.18); if (r() < 0.14) note(deg(lute.mel + 1), 0.3, t + s * beat - 0.07, 0.18); } s += r() < 0.4 ? 1 : 2; } }
  }
  const M = {
    target: 0, level: 0, get style() { return host; }, get boss() { return boss > 0; }, duck(t) { duckT = Math.max(duckT, t); },
    update(dt) {
      const c = ctx(); if (!c) return; const now = c.currentTime, ph = game.state?.phase, night = SHARED.uNight.value; { const want = Math.max(M.target, boss > 0 ? 0.82 : 0); M.level += (want - M.level) * Math.min(1, dt * (want > M.level ? 0.7 : 0.35)); } duckT = Math.max(0, duckT - dt); const I = M.level, war = ph === 'night' || ph === 'dusk', dk = duckT > 0 ? 0.35 : 1;
      if (!pads) { const o = { bus: 'music', own: true, volume: 0, fade: 1, wet: 0.5 }; pads = { drone: loop('drone', null, o), choir: loop('choir', null, o), high: loop('choirHigh', null, o) }; }
      if ((padT -= dt) <= 0) { padT = 0.5; const over = ph === 'gameover', n = war ? 1 : over ? 0.6 : 0; pads.drone.setVolume(dk * n * (0.11 + 0.08 * I) + (ph === 'menu' ? 0.12 : 0), 1.6); const ck = HOSTS[host]?.choir ?? 1; pads.choir.setVolume(dk * n * (0.13 + 0.2 * I) * ck + (ph === 'menu' ? 0.07 : 0), 2.2); pads.high.setVolume(dk * (war ? Math.max(0, I - 0.6 + (boss > 0 ? 0.25 : 0) + omen * 0.3) * 0.55 : 0), 1.8); }
      // lute: calm phases only
      if ((ph === 'day' || ph === 'menu' || ph === 'dawn') && night < 0.6 && duckT <= 0) { const beat = 60 / 132; if (lute.t < now) { lute.t = now + 0.6 + lute.rest; lute.rest = 0; } if (lute.t < now + 0.35) { luteBar(lute.t, beat); lute.t += beat * 6; lute.bar++; if (lute.bar % 8 === 0) { lute.prog = PROG[(r() * PROG.length) | 0]; if (r() < 0.6) lute.t += 5 + r() * 8; } } }
      // drums
      if (ph === 'night' && I > 0.12) {
        const lv = Math.min(1, I + Math.min(0.14, wave * 0.012)), H = HOSTS[host], bpm = (78 + 30 * lv) * (H?.pace ?? 1), st = 60 / bpm / 4; if (tNext < now - 0.3) { tNext = now + 0.25; step = 0; }
        while (tNext < now + 0.2) { const s = step % 16, bar = (step / 16) | 0, p = P[lv < 0.36 ? 0 : lv < 0.55 ? 1 : lv < 0.8 ? 2 : 3], g = dk * (0.22 + 0.27 * lv), h = tNext + (r() - 0.5) * 0.012; const hit = (n, a, k, pt = 1) => { const v = a && a[s]; if (v) emit(n, v * g * k * (0.88 + r() * 0.2), Math.max(now, h), pt); }; const fill = bar % 4 === 3 && s >= 12 && lv > 0.5; if (!fill) { hit('drumLow', p.low, 0.85 * (H?.low ?? 1)); hit('drumMid', p.mid, 0.75); hit('drumRim', p.rim, 0.5); } else if (s === 12) emit('drumRoll', g * 0.85, Math.max(now, tNext)); if (H && lv > 0.3) { if (!(bar % (H.bars || 1))) for (const [n, a, k] of H.add) hit(n, a, k * Math.min(1, lv * 1.4)); if (s === 0 && bar % 2 === 0 && (lv > 0.5 || boss > 0)) { const [n, m, k] = H.call, q = SEMI(m[(bar / 2) % 4 | 0]); emit(n === 'choirHit' ? 'chant' : n, g * k * (boss > 0 ? 1.25 : 1), Math.max(now, tNext), n === 'choirHit' ? q * 2 : q); } }
          else if (s === 0 && bar % 4 === 0 && lv > 0.66) emit('lowBrass', g * 0.5, Math.max(now, tNext), [1, SEMI(-2), 1, SEMI(3)][(bar / 4) % 4 | 0]); step++; tNext += st; }
      }
    },
    postInit(EV) { game.bus.on(EV.WAVE_START, (d) => { wave = d.wave || 0; step = 0; }); game.bus.on(EV.INVASION, (d) => { const id = d.faction?.id || d.faction; host = HOSTS[id] ? id : null; });
      // a champion on the field holds the score at its height until he falls; dark omens thin the choir to its high voices
      game.bus.on(EV.FBOSS_SPAWN, () => { boss++; }); game.bus.on(EV.FBOSS_DEAD, () => { boss = Math.max(0, boss - 1); const c = ctx(); if (c && !boss) { emit('toll', 0.5, c.currentTime + 0.5, 2); emit('lowBrass', 0.5, c.currentTime + 0.5, SEMI(5)); emit('lowBrass', 0.55, c.currentTime + 2, 1); } }); game.bus.on(EV.DAY, () => { boss = 0; host = null; });
      const dark = (d) => ['bloodmoon', 'eclipse', 'arcanestorm'].includes(d.event?.id); game.bus.on(EV.EVENT_START, (d) => { if (dark(d)) { omen = 1; const c = ctx(); if (c) emit('toll', 0.55, c.currentTime + 0.2); } }); game.bus.on(EV.EVENT_END, (d) => { if (dark(d)) omen = 0; });
      game.bus.on(EV.BOSS_SPAWN, () => { const c = ctx(); if (c) { emit('drumRoll', 0.7, c.currentTime + 0.1); emit('lowBrass', 0.6, c.currentTime + 1.1, SEMI(-2)); } }); },
    reset() { M.target = 0; M.level = 0; step = 0; tNext = 0; duckT = 0; wave = 0; lute.t = 0; lute.bar = 0; lute.rest = 0; padT = 0; host = null; boss = 0; omen = 0; },
  };
  return M;
}
