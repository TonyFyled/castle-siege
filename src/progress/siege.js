import { EV } from '@core/events.js';
// ============================================================================
// THE SIEGE'S MEMORY — the one siege that can be continued, under its own localStorage key. What outlives a siege is in save.js.
//   siege.saved      { day, nights, gold, hero, at } of the siege that waits, or null       siege.resume()  goes on with it
//   siege.write()    writes the running siege down, if it is morning or day                 siege.forget()  throws it away
// Nights are never written. The moment before the horn is, so closing the page at night costs that night and nothing else.
// A siege is written at dawn, after every change by day, when the horn sounds and when the page is hidden or closed. It ends with the siege:
// a fallen keep or a new siege removes it. Every system keeps and restores its own part: keep() returns plain data, restore(data) takes it back.
// Restoring happens while the phase is still 'menu', so nothing that is put back counts as built, bought or recruited again.
// ============================================================================
export const VERSION = 1, KEY = 'cs_siege', DAMAGED = 'cs_siege_damaged';
const EVERY = 5, isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), num = (v, d = 0) => (Number.isFinite(v) ? v : d);

export function createSiege(game, K, powers, save) {
  const { bus } = game, me = Math.random().toString(36).slice(2, 10); let store = null; try { store = window.localStorage; store.getItem(KEY); } catch { store = null; }
  let on = !game.manual, state = 'ok', memory = null, seen, parsed = null, body = '', mine = false, lost = false, due = 0, beat = 0, notice = '';
  const get = () => { try { return store ? store.getItem(KEY) : null; } catch { return null; } }, writer = (raw) => (raw && raw.match(/^\{"v":\d+,"by":"([a-z0-9]+)"/) || [])[1];
  function put(raw) { if (!store) { state = 'none'; memory = raw; return false; } try { store.setItem(KEY, raw); state = 'ok'; memory = null; return true; } catch { state = 'full'; memory = raw; return false; } }      // without room the siege still waits until the page is closed
  const drop = () => { memory = null; try { store?.removeItem(KEY); } catch { /* nothing to do */ } };
  const usable = (o) => isObj(o) && o.v <= VERSION && isObj(o.siege) && isObj(o.siege.run) && isObj(o.siege.waves) && isObj(o.siege.defense) && o.siege.day >= 1;
  // what is written down right now, if it belongs to this kingdom. The text is read again only when it has changed
  const read = () => { const o = look(); return o && o.siege.realm === save.data.founded ? o : null; };
  function look() { const raw = memory ?? get(); if (raw === seen) return parsed; seen = raw; parsed = null; if (raw) try { const o = JSON.parse(raw); if (usable(o)) parsed = o; } catch { /* cut off or changed by hand: there is nothing to continue */ } return parsed; }

  function take(fresh) {
    const e = game.economy; return { realm: save.data.founded, fresh, day: fresh ? game.waves.wave + 1 : game.state.day, run: K.keep(), gold: Math.round(e.gold), stats: { ...e.stats }, waves: game.waves.keep(), defense: game.defense.keep(), army: game.army.keep(), hero: game.hero.keep(), events: game.events.keep(fresh), powers: powers.keep() };
  }
  function write() {
    const p = game.state.phase; if (!on || lost || !game.state.running || !K.run || (p !== 'day' && p !== 'dawn')) return false;
    due = 0; beat = 0; if (p === 'day' && game.state.day === 1 && !mine && !game.economy.stats.built && !game.army.used && !game.defense.crews.length) return false;      // an empty castle is no loss
    const raw = get(), by = writer(raw);
    if (mine && raw && by !== me) { lost = true; bus.emit(EV.TOAST, { text: 'A siege was begun in another window. Only that one is kept from now on.', tone: 'warn' }); return false; }
    const b = JSON.stringify(take(p === 'dawn')); if (mine && raw && b === body) return true; body = b; mine = true; return put(`{"v":${VERSION},"by":"${me}","at":${Date.now()},"siege":${b}}`);
  }
  // a fault while writing must never disturb the siege itself
  function safely() { if (game.manual) return write(); try { return write(); } catch (e) { console.error('the siege could not be written down', e); return false; } }

  const S = {
    get on() { return on; }, set on(v) { on = !!v; }, get state() { return state; }, get lost() { return lost; }, get notice() { return notice; }, get text() { return memory ?? get(); },
    get saved() { if (!on) return null; const o = read(); if (!o) return null; const s = o.siege; return { day: s.day, nights: num(s.stats?.nights), gold: num(s.gold), hero: s.hero?.id || 'warlord', at: num(o.at) }; },
    write: safely,
    resume() {
      const o = on && read(); if (!o || game.state.phase !== 'menu') return false; const s = structuredClone(o.siege); notice = '';
      try { mine = true; lost = false; body = ''; put(memory ?? get().replace(/"by":"[a-z0-9]*"/, `"by":"${me}"`)); game.state.continueGame(s, restore); return true; }
      catch (e) {
        if (game.manual && !S.forgiving) throw e; console.error('the siege could not be continued', e); mine = false; try { store?.setItem(DAMAGED, seen); } catch { /* the kingdom matters more */ } drop();
        notice = 'The siege that waited here could not be raised again. Your kingdom is unharmed.'; game.state.toMenu('paused'); return false;
      }
    },
    // the player goes back to the title: true when the siege waits there
    leave() { if (!on || lost || !game.state.running) return false; safely(); return mine && !!read(); },
    // a new siege takes the place of the one that waited: that one is over, and goes into the chronicle
    replace() { if (!on) return; const o = read(); notice = ''; if (o && !lost) { try { K.bury(o.siege); } catch (e) { console.error(e); } drop(); } mine = lost = false; body = ''; },
    forget() { drop(); mine = false; body = ''; },
    listen() {
      bus.on(EV.RUN_START, ({ resumed }) => { if (!resumed) { mine = lost = false; body = ''; } due = beat = 0; });
      bus.on(EV.RUN_ENDED, ({ reason }) => { if (reason !== 'paused' && mine && !lost) S.forget(); });
      bus.on(EV.STATE, ({ to }) => { if (to === 'dawn') safely(); }); bus.on(EV.DAY, () => { due = 0.01; });
      const soon = (t) => () => { if (game.state.phase === 'day' || game.state.phase === 'dawn') due = due > 0 ? Math.min(due, t) : t; }; bus.on(EV.GOLD, soon(0.8)); bus.on(EV.EVENT_END, soon(0.4)); bus.on(EV.EVENT_CHOICE, soon(0.4));
      addEventListener('pagehide', safely); document.addEventListener('visibilitychange', () => { if (document.hidden) safely(); });
      addEventListener('storage', (e) => { if (e.key === KEY || e.key === null) game.ui?.menus?.refresh?.(); });
    },
    // real time: the player may build while the siege is paused
    update(real) { if (!on || !K.run) return; beat += real; if ((due > 0 && (due -= real) <= 0) || beat > EVERY) safely(); },
  };
  // order matters: works and walls first, then the ways between them, then the people who stand on both
  function restore(s) {
    game.defense.restore(s.defense); game.paths._rebuild(); game.army.restore(s.army); game.hero.restore(s.hero); game.events.restore(s.events); powers.restore(s.powers);
    game.economy.restore(s); game.waves.restore(s.waves); K.restore(s.run);
  }
  return S;
}
