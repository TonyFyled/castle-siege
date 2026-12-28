import * as THREE from 'three';
import { EventBus, EV } from './events.js';
import { SHARED } from './shared.js';
import { bakeSharedTextures } from './bake.js';
import { clamp } from './utils.js';
import { Mods } from './mods.js';
import { Defenders } from './defenders.js';
import { Input } from './input.js';
import { Auras } from './auras.js';
import { Jobs } from './jobs.js';
import { Paths } from './paths.js';
// ============================================================================
// GAME — central object. Owns renderer, scene, camera object, clock, bus and THE ONLY update loop.
// Managers are attached by main.js: world, enemies, damage, projectiles, defense, state, economy, waves, build, ui, fx, audio, cameraCtl, post
// ============================================================================
export const STEP = 1 / 60;               // fixed simulation step
export const QUALITY = {
  low:    { level: 'low',    pixelRatio: 0.8,  shadow: 1024, msaa: 0, ao: false, bloom: true, heat: false, grass: 0.3, particles: 0.5, aniso: 2 },
  medium: { level: 'medium', pixelRatio: 1.0,  shadow: 2048, msaa: 2, ao: false, bloom: true, heat: true,  grass: 0.6, particles: 0.8, aniso: 4 },
  high:   { level: 'high',   pixelRatio: 1.25, shadow: 4096, msaa: 4, ao: true,  bloom: true, heat: true,  grass: 1.0, particles: 1.0, aniso: 8 },
  ultra:  { level: 'ultra',  pixelRatio: 2.0,  shadow: 4096, msaa: 4, ao: true,  bloom: true, heat: true,  grass: 1.4, particles: 1.3, aniso: 16 },
};
export class Game {
  constructor(canvas) {
    this.bus = new EventBus(); this.EV = EV; this.shared = SHARED;
    this.params = new URLSearchParams(location.search);
    this.manual = this.params.has('manual');                  // tests: no RAF loop
    // a level the player picked is never changed by the game; without one, quality is on Auto
    let asked = this.params.get('quality') || localStorageGet('cs_quality_choice'); if (!QUALITY[asked]) asked = null; const q = asked || 'high'; this.autoQuality = !asked; this.quality = Object.assign({}, QUALITY[q] || QUALITY.high);
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    const r = this.renderer; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.info.autoReset = false;
    // Auto: integrated graphics start lower
    { let n = ''; try { const gl = r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* hidden by the browser */ } const lv = /swiftshader|llvmpipe|basic render|software/i.test(n) ? 'low' : /intel(?!.*arc)|mali|adreno|powervr/i.test(n) ? 'medium' : 'high'; this.autoLevel = lv; if (!asked) Object.assign(this.quality, QUALITY[lv]); }
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(46, 1, 0.4, 4200); this.camera.position.set(78, 62, 108); this.camera.lookAt(0, 10, 18);
    this.width = 1; this.height = 1; this.resScale = 1;       // resScale = adaptive resolution 0.6..1, always 1 unless quality is on Auto
    this.time = 0; this.realTime = 0; this.acc = 0; this.paused = false; this.speed = 1; this.timeScale = 1;   // speed: player choice 1/2/3; timeScale: cinematic slow-mo
    this.managers = []; this.input = new Input(this); this.attach('mods', new Mods(this)); this.attach('defenders', new Defenders(this)); this.attach('auras', new Auras(this)); this.attach('jobs', new Jobs(this)); this.attach('paths', new Paths(this)); this.frameMs = 16; this.cpuMs = 0; this.frames = 0; this._ft = []; this.stats = {};
    this.lang = 'en';
    bakeSharedTextures(r);
    this._raf = this._raf.bind(this);
    this.debug = { ff: (s) => this.fastForward(s), frame: () => this.renderFrame(0) };
  }
  // order = update order
  attach(name, mgr) { this[name] = mgr; this.managers.push(mgr); return mgr; }
  resize() {
    const w = Math.max(1, this.canvas.clientWidth || innerWidth), h = Math.max(1, this.canvas.clientHeight || innerHeight); this.width = w; this.height = h;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const pr = Math.min(this.quality.pixelRatio, (window.devicePixelRatio || 1) * (this.quality.level === 'ultra' ? 1 : 1)) * this.resScale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    for (const m of this.managers) if (m.onResize) m.onResize(w, h, pr);
  }
  // the player's choice: a level stays exactly as picked, across reloads too; 'auto' hands control to _adapt
  chooseQuality(choice) { this.autoQuality = choice === 'auto'; localStorageSet('cs_quality_choice', choice); this._cap = 1; this._capT = 0; this._slow = 0; this._adT = 0; this.setQuality(this.autoQuality ? this.autoLevel : choice); }
  setQuality(level) { Object.assign(this.quality, QUALITY[level]); this.resScale = 1; for (const m of this.managers) if (m.onQuality) m.onQuality(this.quality); this.resize(); }
  setPaused(p) { if (p === this.paused) return; this.paused = p; this.bus.emit(EV.PAUSE, { paused: p }); }
  start() { this.resize(); addEventListener('resize', () => this.resize()); if (!this.manual) { this._last = performance.now(); requestAnimationFrame(this._raf); } }
  _raf(now) {
    requestAnimationFrame(this._raf); let dt = (now - this._last) / 1000; this._last = now; if (dt > 0.25) dt = 0.05; if (dt <= 0) return;
    const t0 = performance.now(); this.tick(dt); this.cpuMs += (performance.now() - t0 - this.cpuMs) * 0.05; this._adapt(dt);
  }
  tick(dt) { this.simulate(dt, 4); this.renderFrame(dt); }
  // advance simulation + visuals by real dt (no rendering)
  simulate(dt, maxSteps = 4) {
    const sdt = this.paused ? 0 : dt * this.speed * this.timeScale; this.realTime += dt; this.acc += sdt; let n = 0; const cap = maxSteps * Math.max(1, this.speed);
    while (this.acc >= STEP && n < cap) { this.time += STEP; this.acc -= STEP; n++; for (const m of this.managers) if (m.fixedUpdate) this._run(m, 'fixedUpdate', STEP); }
    if (this.acc > STEP * 2) this.acc = 0;
    SHARED.uTime.value += sdt;
    for (const m of this.managers) if (m.update) this._run(m, 'update', sdt, dt);
  }
  // a fault in one system must not stop the siege: it is reported once and the others go on. Tests (manual) see every fault at once.
  _run(m, step, a, b) {
    if (this.manual) { m[step](a, b); return; }
    try { m[step](a, b); } catch (e) { const k = `${step}: ${e.message}`; (this._faults ||= new Map()).set(k, (this._faults.get(k) || 0) + 1); if (this._faults.get(k) === 1) console.error('fault in', this._nameOf(m), k, e); }
  }
  _nameOf(m) { for (const k in this) if (this[k] === m) return k; return '?'; }
  renderFrame() { this.renderer.info.reset(); if (this.post) this.post.render(); else this.renderer.render(this.scene, this.camera); this.frames++; }
  fastForward(seconds) { const n = Math.round(seconds * 60); for (let i = 0; i < n; i++) this.simulate(STEP, 4); }
  _adapt(dt) {
    this.frameMs += (dt * 1000 - this.frameMs) * 0.05; if (!this.autoQuality || this.frames < 120 || document.hidden) return; this._adT = (this._adT || 0) + dt; if (this._adT < 2) return; this._adT = 0;
    // resolution first; a scale that proved too slow is not tried again for 40 s; quality drops one level only when resolution cannot save it
    let s = this.resScale; this._cap = this._cap ?? 1; if (this._capT > 0 && (this._capT -= 2) <= 0) this._cap = 1;
    if (this.frameMs > 21) { this._cap = Math.max(0.6, s - 0.05); this._capT = 40; s -= this.frameMs > 32 ? 0.2 : 0.1; } else if (this.frameMs < 17.2) s += 0.05;
    s = clamp(s, 0.6, this._cap); this._slow = s <= 0.6 && this.frameMs > 30 ? (this._slow || 0) + 1 : 0;
    if (this._slow >= 4 && this.paused !== true) { this._slow = 0; const L = ['low', 'medium', 'high', 'ultra'], k = L.indexOf(this.quality.level); if (k > 0) { this._cap = 1; this.setQuality(L[k - 1]); this.frames = 0; return; } }
    if (Math.abs(s - this.resScale) > 0.001) { this.resScale = s; this.resize(); }
  }
  // Full restart without a page refresh
  reset() { this.acc = 0; this.timeScale = 1; this.paused = false; this.input.reset(); for (const m of this.managers) if (m.reset) m.reset(); this.bus.emit(EV.RESET, {}); }
}
function localStorageGet(k) { try { return localStorage.getItem(k); } catch { return null; } }
function localStorageSet(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }
