import * as THREE from 'three';
import { EV } from '@core/events.js';
import { GATE, KEEP, PLATEAU_Y } from '@core/config.js';
import { clamp } from '@core/utils.js';
// ============================================================================
// ARCANE BARRIER — once the scholars know how (flag castle.barrier), wards stand over the gate and the keep every night. They swallow blows until they
// break, come back when they are left alone for a while, and are whole again at dawn. `barrier.strength` scales what they can take.
// ============================================================================
const POOL = { gate: 380, keep: 560 }, REST = 14, MEND = 0.05, COLOR = 0x7f8dff;
export function createBarrier(game) {
  const { bus, world } = game, wards = [
    { t: world.gate, key: 'gate', name: 'gate', at: new THREE.Vector3(GATE.x, PLATEAU_Y + 1.5, GATE.passageZ1 - 2.5), r: 9.5, alpha: 0.42 },
    { t: world.keep, key: 'keep', name: 'keep', at: new THREE.Vector3(KEEP.x, PLATEAU_Y + 1, KEEP.z), r: 19, alpha: 0.26 },
  ];
  for (const w of wards) { w.hp = 0; w.rest = 99; w.fx = null; w.t.modifyDamage = (a, info, source) => absorb(w, a, info, source); }
  const max = (w) => POOL[w.key] * game.mods.mul('barrier.strength') * (1 + 0.07 * Math.max(0, game.waves.wave - 1)), known = () => !!game.mods.flag('castle.barrier');
  const show = (w) => { if (!w.fx && !game.state.building) w.fx = game.fx.kit.shields.add(w.at, { radius: w.r, color: COLOR, strength: w.alpha }); }, hide = (w) => { if (w.fx) { w.fx.stop(); w.fx = null; } };
  function absorb(w, a, info, source) {
    if (w.hp <= 0 || !known() || !source || source.team !== 'attacker') return a; const took = Math.min(w.hp, a); w.hp -= took; w.rest = 0; show(w);
    if (info.point) w.fx?.hit?.(info.point); if (!(w.cry > game.time)) { w.cry = game.time + 0.35; game.audio.play('shieldBlock', info.point || w.at, { volume: 0.5, pitch: 0.7 }); }
    if (w.hp <= 0) { hide(w); game.fx.spawn('magicBurst', w.at.clone().setY(w.at.y + 4), { color: COLOR, scale: 2.4 }); game.fx.spawn('shockwave', w.at, { radius: w.r, color: COLOR }); game.audio.play('shieldUp', w.at, { volume: 1, pitch: 0.5 }); bus.emit(EV.TOAST, { text: `The ward over the ${w.name} has broken.`, tone: 'danger' }); }
    return a - took;
  }
  const B = {
    wards, share: (key) => { const w = wards.find((q) => q.key === key); return known() ? clamp(w.hp / max(w)) : 0; },
    raise() { for (const w of wards) { w.hp = max(w); w.rest = 99; } },
    postInit() { bus.on(EV.NIGHT, () => { if (known()) { B.raise(); for (const w of wards) show(w); } }); bus.on(EV.DAY, () => { for (const w of wards) hide(w); if (known()) B.raise(); }); bus.on(EV.MODS, () => { if (!known()) for (const w of wards) { w.hp = 0; hide(w); } else for (const w of wards) if (w.rest > REST && w.hp <= 0) w.hp = max(w); }); },
    fixedUpdate(h) { if (!known()) return; for (const w of wards) { w.rest += h; if (w.rest > REST && w.hp < max(w) && w.t.alive) { if (w.hp <= 0) { show(w); game.audio.play('shieldUp', w.at, { volume: 0.5 }); } w.hp = Math.min(max(w), w.hp + max(w) * MEND * h); } if (w.t.breached && w.fx) hide(w); } },
    reset() { for (const w of wards) { w.hp = 0; w.rest = 99; w.cry = 0; hide(w); } },
  };
  return B;
}
