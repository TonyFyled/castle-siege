// ============================================================================
// INPUT — who is listening. Normally the castle commander is (camera, build controller, hotkeys). A rider (the hero under direct control) can take
// the mouse and the keyboard on the battlefield; the interface keeps working on top of it, and open pages always come first.
//   game.input.take({ key(code, down, event) -> true when used, pointer(kind 'down'|'up'|'move', event), wheel(event), blur() })
//   game.input.release(rider)   ·   game.input.mode 'strategic' | 'hero'
// While taken: canvas mouse events never reach camera or build; keys the rider does not use fall through to the usual hotkeys.
// ============================================================================
export class Input {
  constructor(game) {
    this.game = game; this.rider = null; const c = game.canvas, typing = (e) => { const t = e.target; return !!(t && t.nodeType === 1 && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)); };
    const on = () => this.rider && !(game.ui && game.ui.blocking && game.ui.blocking());
    addEventListener('keydown', (e) => { if (!on() || typing(e) || e.ctrlKey || e.metaKey) return; const f = document.activeElement; if (f && f.tagName === 'BUTTON') f.blur(); if (this.rider.key && this.rider.key(e.code, true, e)) { e.preventDefault(); e.stopImmediatePropagation(); } }, { capture: true });
    addEventListener('keyup', (e) => { if (this.rider && this.rider.key) this.rider.key(e.code, false, e); }, { capture: true });
    const ptr = (kind) => (e) => { if (!on()) return; if (kind === 'down' && e.target !== c) return; if (kind !== 'move' || e.target === c || document.pointerLockElement) { if (e.target === c) { e.stopImmediatePropagation(); if (kind === 'down') e.preventDefault(); } if (this.rider.pointer) this.rider.pointer(kind, e); } };
    addEventListener('pointerdown', ptr('down'), { capture: true }); addEventListener('pointerup', ptr('up'), { capture: true }); addEventListener('pointermove', ptr('move'), { capture: true });
    addEventListener('wheel', (e) => { if (!on() || e.target !== c) return; e.preventDefault(); e.stopImmediatePropagation(); if (this.rider.wheel) this.rider.wheel(e); }, { capture: true, passive: false });
    const blur = () => { if (this.rider && this.rider.blur) this.rider.blur(); }; addEventListener('blur', blur); document.addEventListener('visibilitychange', blur);
  }
  get mode() { return this.rider ? 'hero' : 'strategic'; }
  take(rider) { if (this.rider && this.rider !== rider && this.rider.blur) this.rider.blur(); this.rider = rider; }
  release(rider) { if (!rider || this.rider === rider) this.rider = null; }
  reset() { this.rider = null; }
}
