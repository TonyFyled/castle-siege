// Shared event bus. Only names listed in EV may be used across subsystems.
export const EV = {
  // game state (owner: economy/GameStateManager)
  STATE: 'state:changed',            // {from,to} to: 'menu'|'day'|'dusk'|'night'|'dawn'|'gameover'
  RESET: 'game:reset',               // full restart requested; managers' reset() already called
  PAUSE: 'game:pause',               // {paused}
  // economy
  GOLD: 'gold:changed',              // {gold, delta, reason}
  // waves
  WAVE_START: 'wave:start',          // {wave, lanes:[laneIds], boss:boolean}
  WAVE_PROGRESS: 'wave:progress',    // {wave, total, killed, alive}
  WAVE_END: 'wave:end',              // {wave, bonus}
  // enemies
  ENEMY_SPAWN: 'enemy:spawn',        // {enemy}
  ENEMY_KILLED: 'enemy:killed',      // {enemy, source}
  BOSS_SPAWN: 'boss:spawn',          // {enemy}   -> UI boss bar + camera intro
  BOSS_DEAD: 'boss:dead',            // {enemy}
  // structures
  DAMAGE: 'damage:dealt',            // {target, amount, source, point, cls:'physical'|'fire'|'frost'|'lightning'|'holy'|'arcane', mult: resist multiplier that applied (1 = none), info}
  WALL_STAGE: 'wall:stage',          // {wall, stage, prev}
  WALL_BREACH: 'wall:breach',        // {wall}
  WALL_REPAIRED: 'wall:repaired',    // {wall}  breach closed again
  GATE_BREACH: 'gate:breach',        // {gate}
  GATE_REPAIRED: 'gate:repaired',    // {gate}
  KEEP_DAMAGED: 'keep:damaged',      // {keep, frac}
  KEEP_DESTROYED: 'keep:destroyed',  // {keep}
  STRUCT_PLACED: 'struct:placed',    // {structure}
  STRUCT_DESTROYED: 'struct:destroyed', // {structure}
  STRUCT_SOLD: 'struct:sold',        // {structure}
  STRUCT_UPGRADED: 'struct:upgraded',// {structure, track, level}
  NAV_DIRTY: 'nav:dirty',            // {} something changed walkability
  // spells
  SPELL_CAST: 'spell:cast',          // {spell, position, tower, manual}
  // selection / ui
  SELECT: 'ui:select',               // {entity|null}
  TOAST: 'ui:toast',                 // {text, tone:'info'|'warn'|'danger'|'gold'}
  CAMERA_MODE: 'camera:mode',        // {mode} 'strategic'|'inspect'|'cinematic'|'rig' (rig = an external camera such as the hero's)
  MODS: 'mods:changed',              // {} at most once per frame, after game.mods changed

  // ---- kingdom expansion -------------------------------------------------------------------------------------------
  // the run
  RUN_START: 'game:run-started',     // {} a new siege begins (after reset, gold already set)
  RUN_ENDED: 'game:run-ended',       // {reason:'defeat'|'abandoned', nights, stats} exactly once per run, before anything is reset
  DAY: 'game:day-started',           // {day}
  NIGHT: 'game:night-started',       // {night}
  WAVE_DONE: 'game:wave-completed',  // {wave, bonus, held, boss, faction}
  // army
  UNIT_RECRUITED: 'army:unit-recruited', // {unit}
  UNIT_SELECTED: 'army:unit-selected',   // {units:[...]} (empty = nothing selected)
  ORDER: 'army:order-issued',        // {order, units, x, z, target}
  SQUAD_DEFEATED: 'army:squad-defeated', // {squad}
  UNIT_LEVEL: 'army:unit-level-up',  // {unit, level}
  UNIT_DIED: 'army:unit-died',       // {unit, source}
  // hero
  HERO_SELECTED: 'hero:selected',    // {id}
  HERO_CONTROL: 'hero:control',      // {active} the player took or left direct control
  HERO_ABILITY: 'hero:ability-used', // {hero, ability, slot:'q'|'e'|'r'|'f'}
  HERO_LEVEL: 'hero:level-up',       // {hero, level}
  HERO_DOWN: 'hero:knocked-down',    // {hero}
  HERO_REVIVED: 'hero:revived',      // {hero}
  // factions
  INVASION: 'faction:invasion-started', // {faction, wave, boss}
  FBOSS_SPAWN: 'faction:boss-spawned',  // {enemy, faction}
  FBOSS_DEAD: 'faction:boss-defeated',  // {enemy, faction, source}
  // kingdom events
  EVENT_START: 'event:started',      // {event}
  EVENT_END: 'event:ended',          // {event}
  EVENT_CHOICE: 'event:choice-made', // {event, choice}
  // progression
  RENOWN: 'progression:renown-earned',      // {amount, total, reason}
  RESEARCH: 'progression:research-unlocked',// {id, level}
  RELIC: 'progression:relic-acquired',      // {id}
  EQUIPMENT: 'progression:equipment-changed', // {hero, slot, item}
  PROGRESS: 'progression:changed',          // {} saved data changed (refresh open pages)
};
const VALID = new Set(Object.values(EV));
export class EventBus {
  constructor() { this.map = new Map(); }
  on(name, fn) {
    if (!VALID.has(name)) throw new Error('Unknown event ' + name);
    let a = this.map.get(name); if (!a) this.map.set(name, (a = [])); a.push(fn);
    return () => this.off(name, fn);
  }
  off(name, fn) { const a = this.map.get(name); if (a) { const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } }
  emit(name, data) {
    if (!VALID.has(name)) throw new Error('Unknown event ' + name);
    const a = this.map.get(name); if (!a) return;
    for (let i = 0; i < a.length; i++) a[i](data);
  }
}
