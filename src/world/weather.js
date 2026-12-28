import { clamp, lerp } from '@core/utils.js';
import { SHARED } from '@core/shared.js';
// ============================================================================
// WEATHER STATE — what the sky and the ground are doing on top of the hour of the day. Everything is 0 in fair weather, and 0 changes nothing.
//   const w = game.world.env.weather;
//   w.set('event:rain', { over: 0.9, rain: 0.8, gust: 0.5 }, 9);     // eases in over 9 s; several sources add up to the strongest value per channel
//   w.clear('event:rain', 12);                                       // eases out again
//   w.now.rain …                                                     // the current values, read by the sky, the rain, the fog, the audio
// Channels (0..1): over = cloud cover, gloom = how dark that cover is, rain, snow, fog, gust = wind strength, storm = charged clouds,
//   blood = red moon, arcane = wild magic in the sky, eclipse = the moon in front of the sun, dust = earth hanging in the air.
// Slow followers: wet (surfaces take time to dry), pools (standing water), cover (lying snow).
// ============================================================================
export const CHANNELS = ['over', 'gloom', 'rain', 'snow', 'fog', 'gust', 'storm', 'blood', 'arcane', 'eclipse', 'dust'];
const ease = (k) => k * k * (3 - 2 * k), BASE_WIND = 1;

export class Weather {
  constructor() { this.src = new Map(); this.now = { wet: 0, pools: 0, cover: 0 }; for (const c of CHANNELS) this.now[c] = 0; this.any = false; this.wind = BASE_WIND; this.sway = 0; this.bolt = { x: 0, y: 1, z: 0, k: 0 }; }
  set(id, values, seconds = 8) { let s = this.src.get(id); if (!s) this.src.set(id, (s = { k: 0, from: null, v: {} })); else s.from = { ...s.v }; s.next = { ...values }; s.mix = s.from ? 0 : 1; if (!s.from) s.v = { ...values }; s.to = 1; s.sp = 1 / Math.max(0.01, seconds); return this; }
  clear(id, seconds = 10) { const s = this.src.get(id); if (s) { s.to = 0; s.sp = 1 / Math.max(0.01, seconds); } return this; }
  clearAll(seconds = 10) { for (const id of this.src.keys()) this.clear(id, seconds); }
  // a flash inside the clouds, seen from the castle in this direction
  flashAt(x, y, z, k = 1) { const l = Math.hypot(x, y, z) || 1, b = this.bolt; b.x = x / l; b.y = Math.max(0.04, y / l); b.z = z / l; b.k = Math.max(b.k, k); }
  update(dt) {
    const N = this.now, b = this.bolt; if (b.k > 0) b.k = Math.max(0, b.k - dt * 3.4);
    if (!this.src.size && !this.any) return; for (let i = 0; i < CHANNELS.length; i++) N[CHANNELS[i]] = 0;
    for (const [id, s] of this.src) {
      s.k = s.to > s.k ? Math.min(1, s.k + dt * s.sp) : Math.max(0, s.k - dt * s.sp); if (s.k <= 0 && !s.to) { this.src.delete(id); continue; }
      if (s.mix < 1) { s.mix = Math.min(1, s.mix + dt * s.sp); const m = ease(s.mix); for (let i = 0; i < CHANNELS.length; i++) { const c = CHANNELS[i], a = s.from[c] || 0, z = s.next[c] || 0; if (a || z) s.v[c] = lerp(a, z, m); } }
      const e = ease(s.k); for (let i = 0; i < CHANNELS.length; i++) { const c = CHANNELS[i], v = (s.v[c] || 0) * e; if (v > N[c]) N[c] = v; }
    }
    N.wet += clamp(Math.max(N.rain, N.snow * 0.35) - N.wet, -dt / 45, dt / 9); N.pools += clamp(N.rain - N.pools, -dt / 60, dt / 26); N.cover += clamp(N.snow - N.cover, -dt / 26, dt / 24);
    this.any = this.src.size > 0 || N.wet > 0 || N.pools > 0 || N.cover > 0; this.publish(dt);
  }
  // gusts never change how fast the sway runs (that would make cloth jump), only how far things bend; the extra flutter is accumulated here
  publish(dt, t = SHARED.uTime.value) {
    const N = this.now, g = N.gust; this.wind = BASE_WIND + g * (1.5 + 0.75 * Math.sin(t * 0.61) * Math.sin(t * 0.37 + 1.3) + 0.35 * Math.sin(t * 1.9)); this.sway += dt * g * 3.4;
    SHARED.uWind.value.z = this.wind; SHARED.uRain.value = N.rain; SHARED.uSnow.value = N.cover; SHARED.uStorm.value = N.over; SHARED.uBlood.value = N.blood; SHARED.uArcane.value = N.arcane; SHARED.uEclipse.value = N.eclipse; WX.uPools.value = N.pools; WX.uFlutter.value = this.sway; WX.uFrost.value = N.snow;
  }
  reset() { this.src.clear(); for (const k in this.now) this.now[k] = 0; this.any = false; this.sway = 0; this.bolt.k = 0; this.publish(0); }
}
// uniforms the world's own shaders read besides the shared ones
export const WX = { uPools: { value: 0 }, uFlutter: { value: 0 }, uFrost: { value: 0 }, uTracks: { value: null } };
