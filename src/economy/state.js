import { EV } from '@core/events.js';
import { damp } from '@core/utils.js';
// ============================================================================
// GAME STATE — menu → day → dusk → night → dawn → day … and gameover.
// Dusk and dawn are timed; night ends when WaveManager reports the wave broken.
// ============================================================================
export const DUSK_TIME = 5, DAWN_TIME = 5, FALL_TIME = 7.5;
const ORDER = new Set(['menu', 'day', 'dusk', 'night', 'dawn', 'gameover']);

export function createState(game) {
  const { bus } = game;
  let fallT = -1;                                    // wall-clock seconds since the keep fell, -1 = not falling
  let cinematicPending = false;
  const state = {
    phase: 'menu', time: 0, day: 1,
    get building() { return state.phase === 'day' || state.phase === 'dusk' || state.phase === 'dawn'; },
    get playing() { return state.phase !== 'menu' && state.phase !== 'gameover'; },
    set(to) {
      if (!ORDER.has(to)) throw new Error('Unknown phase ' + to);
      const from = state.phase; if (from === to) return;
      state.phase = to; state.time = 0; bus.emit(EV.STATE, { from, to });
    },
    startGame() {
      if (state.phase !== 'menu') return;
      cinematicPending = false; state.set('day');
      const cam = game.cameraCtl; if (cam && !cam.free) cam.setMode('strategic');
    },
    restart() { game.reset(); state.startGame(); },
    toMenu() {
      const from = state.phase; game.reset(); state.phase = 'menu'; state.time = 0;
      bus.emit(EV.STATE, { from, to: 'menu' }); cinematicPending = true;
    },
    // the keep has fallen: slow the world, let the collapse play, then show the chronicle.
    // Defense collapses the keep on KEEP_DESTROYED, the camera frames it on STATE 'gameover'.
    defeat() {
      if (!state.playing) return;
      game.waves.halt(); fallT = 0; game.setPaused(false); game.speed = 1; game.timeScale = 0.3; state.set('gameover');
    },
    postInit() { bus.on(EV.KEEP_DESTROYED, () => state.defeat()); cinematicPending = true; },
    fixedUpdate(h) {
      state.time += h;
      if (state.phase === 'dusk' && state.time >= DUSK_TIME) { state.set('night'); game.waves.begin(); }
      else if (state.phase === 'dawn' && state.time >= DAWN_TIME) { state.day = game.waves.wave + 1; state.set('day'); }
    },
    update(dt, realDt) {
      if (cinematicPending && state.phase === 'menu' && game.cameraCtl) { cinematicPending = false; if (!game.cameraCtl.free) game.cameraCtl.setMode('cinematic'); }
      if (fallT >= 0) {
        fallT += realDt; game.timeScale = damp(game.timeScale, fallT < 3 ? 0.35 : 0.8, 1.6, realDt);
        if (fallT >= FALL_TIME) { fallT = -1; if (game.ui.showGameOver) game.ui.showGameOver(); }
      }
    },
    reset() { state.phase = 'menu'; state.time = 0; state.day = 1; fallT = -1; game.timeScale = 1; game.speed = 1; },
  };
  return state;
}
