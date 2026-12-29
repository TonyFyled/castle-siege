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
  let cinematicPending = false, run = false, back = false;   // back = a siege that was closed goes on
  const endRun = (reason) => { if (!run) return; run = false; bus.emit(EV.RUN_ENDED, { reason, nights: game.economy.stats.nights, stats: { ...game.economy.stats } }); };
  const state = {
    phase: 'menu', time: 0, day: 1, continued: false,
    get building() { return state.phase === 'day' || state.phase === 'dusk' || state.phase === 'dawn'; },
    get playing() { return state.phase !== 'menu' && state.phase !== 'gameover'; },
    set(to) {
      if (!ORDER.has(to)) throw new Error('Unknown phase ' + to);
      const from = state.phase; if (from === to) return;
      state.phase = to; state.time = 0; bus.emit(EV.STATE, { from, to });
      if (to === 'day') { const resumed = back; back = false; bus.emit(EV.DAY, { day: state.day, resumed }); } else if (to === 'night') bus.emit(EV.NIGHT, { night: game.waves.wave });
    },
    startGame() {
      if (state.phase !== 'menu') return; game.progress?.siege?.replace();
      cinematicPending = false; run = true; state.continued = false; bus.emit(EV.RUN_START, {}); game.economy.begin(); state.set('day');
      const cam = game.cameraCtl; if (cam && !cam.free) cam.setMode('strategic');
    },
    // goes on with a siege that was written down (progress/siege.js). fill(saved) puts everything back while the phase is still 'menu'.
    // Written at dawn (fresh), its morning has not begun yet and pays interest, wages and events as usual; written by day, all that is done already
    continueGame(saved, fill) {
      if (state.phase !== 'menu') return;
      cinematicPending = false; run = state.continued = true; bus.emit(EV.RUN_START, { resumed: saved }); fill(saved); state.day = saved.day; back = !saved.fresh; state.set('day');
      const cam = game.cameraCtl; if (cam && !cam.free) cam.setMode('strategic');
    },
    get running() { return run; },
    restart() { endRun('abandoned'); game.reset(); state.startGame(); },
    // a siege that is written down waits behind the title; without that, leaving ends it
    toMenu(reason = null) {
      const from = state.phase; endRun(reason || (game.progress?.siege?.leave() ? 'paused' : 'abandoned')); game.reset(); state.phase = 'menu'; state.time = 0;
      bus.emit(EV.STATE, { from, to: 'menu' }); cinematicPending = true;
    },
    // the keep has fallen: slow the world, let the collapse play, then show the chronicle.
    // Defense collapses the keep on KEEP_DESTROYED, the camera frames it on STATE 'gameover'.
    defeat() {
      if (!state.playing) return;
      game.input.release(); game.waves.halt(); fallT = 0; game.setPaused(false); game.speed = 1; game.timeScale = 0.3; state.set('gameover'); endRun('defeat');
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
    reset() { run = back = state.continued = false; state.phase = 'menu'; state.time = 0; state.day = 1; fallT = -1; game.timeScale = 1; game.speed = 1; },
  };
  return state;
}
