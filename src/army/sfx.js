// ============================================================================
// Sounds and small effects that belong to the garrison. Audio recipes run in a worker: they may use nothing but the kit they are handed.
// ============================================================================
export function registerSounds(game) {
  const A = game.audio, F = game.fx;
  if (A && A.define) {
    // two calls of a field horn: men are coming
    A.define('muster', (k) => { const d = k.buf(1.7); k.brass(d, { at: 0, dur: 0.42, f: 196, g: 0.7, bright: 0.9 }); k.brass(d, { at: 0.46, dur: 0.95, f: 293.7, g: 0.85, bright: 1.05 }); k.brass(d, { at: 0.47, dur: 0.9, f: 146.8, g: 0.45, bright: 0.7 }); return k.finish(d, 0.7, 60); }, { gain: 0.5, gap: 0.8, reverb: 0.3 });
    // one beat of the drum answers every order
    A.define('armyOrder', (k) => { const d = k.buf(0.5); k.tone(d, { dur: 0.3, f0: 150, f1: 78, sweep: 24, decay: 0.09, g: 1 }); k.burst(d, { dur: 0.05, f0: 900, f1: 300, decay: 0.012, g: 0.5 }); k.tone(d, { at: 0.13, dur: 0.24, f0: 176, f1: 92, sweep: 26, decay: 0.07, g: 0.6 }); return k.finish(d, 0.75, 45); }, { gain: 0.45, gap: 0.12, variants: 2, reverb: 0.1 });
    // mail and straps when a squad looks up
    A.define('armySelect', (k) => { const d = k.buf(0.4); for (let i = 0; i < 5; i++) k.modes(d, 0.02 + i * 0.045 + k.rr(0, 0.02), k.METAL(k.rr(2100, 3600), 0.018), 0.22, 0.02); k.burst(d, { dur: 0.12, type: 'bp', f0: 1400, q: 0.7, decay: 0.03, g: 0.5 }); return k.finish(d, 0.5, 200); }, { gain: 0.4, gap: 0.1, variants: 2, reverb: 0.06 });
    A.define('horse', (k) => { const d = k.buf(1.1), n = d.length; let ph = 0; for (let i = 0; i < n; i++) { const t = i / k.SR, e = Math.min(1, t * 14) * Math.exp(-Math.max(0, t - 0.35) * 5), f = 820 + 420 * Math.exp(-t * 3) + 55 * Math.sin(k.TAU * (15 - t * 5) * t) - 330 * t; ph += (k.TAU * f) / k.SR; d[i] += e * (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.28 * Math.sin(3 * ph) + 0.35 * k.nz()) * (0.6 + 0.4 * Math.sin(k.TAU * 23 * t)); } return k.finish(d, 0.6, 250); }, { gain: 0.45, gap: 1.2, variants: 2, reverb: 0.2 });
    A.define('hoof', (k) => { const d = k.buf(0.2); k.tone(d, { dur: 0.1, f0: 170, f1: 70, decay: 0.02, g: 0.9 }); k.modes(d, 0, k.WOOD(k.rr(420, 620), 0.014), 0.5); k.burst(d, { dur: 0.06, f0: 1600, f1: 400, decay: 0.012, g: 0.5 }); return k.finish(d, 0.6, 50); }, { gain: 0.42, gap: 0.04, variants: 3, reverb: 0.08 });
  }
  if (F && F.define) {
    F.define('armyLevel', (p, o, k) => { k.embers({ x: p.x, y: p.y + 0.6, z: p.z }, 12, { r: 0.5, up: 2.6, life: 1.2, size: 0.04, gain: 5 }); k.glow({ x: p.x, y: p.y + 1.6, z: p.z }, 1.3, 0.5, 2.6, 1.5, 0.4, 0.5); });
    F.define('armyHeal', (p, o, k) => { const n = k.N(6, p.x, p.y, p.z), q = k.q; for (let i = 0; i < n; i++) { k.puff(k.K.MOTE, p.x + Math.random() - 0.5, p.y + Math.random() * 1.6, p.z + Math.random() - 0.5, [0.9, 1.6, 0.7], 0.9); q.vy = 0.7 + Math.random() * 0.6; q.life = 0.9 + Math.random() * 0.5; q.s0 = 0.05; q.s1 = 0.02; k.emit(); } });
    F.defineAttach('armyFire', (r, o, k) => { const e = k.emitter((e, dt) => { k.headGlow(e, 0.42, 3.4, 1.35, 0.3); for (let i = k.every(e, dt, 26 * k.lodRate(e.ref)); i > 0; i--) k.embers(e.ref, 1, { r: 0.08, up: 0.4, life: 0.5, size: 0.028 }); }, r, o); e.tr = k.ribbons.trail(r, { width: 0.07, life: 0.24, alpha: 0.85, kind: 3 }); return e; });
  }
}
