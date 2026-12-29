import * as THREE from 'three';
import { CASTLE_UPGRADES, STRUCTURES, SPELLS } from '@core/config.js';
import { EV } from '@core/events.js';
import { nextId } from '@core/utils.js';
import { createDamageSystem } from './damage.js';
import { createProjectileSystem } from './projectiles.js';
import { DamageMap } from './damageLayer.js';
import { createGarrison } from './garrison.js';
import { createTowers } from './towers.js';
import { createHologram } from './rig.js';
import { createDestruction } from './destruction.js';
import { createPick } from './pick.js';
import { createSpells } from './spells.js';
import { createWorks } from './works.js';
import { createBarrier } from './barrier.js';
export async function createDefense(game) {
  const { bus } = game, dmg = new DamageMap(game.renderer), damage = createDamageSystem(game), projectiles = createProjectileSystem(game), garrison = createGarrison(game, 96), towers = createTowers(game, dmg, garrison), hologram = createHologram(towers.rigs), ruin = createDestruction(game, dmg, damage), spells = createSpells(game, towers, damage, dmg);
  const works = createWorks(game, garrison, towers), crews = works.crews, barrier = createBarrier(game);
  const defense = {
    structures: towers.structures, crews, upgrades: { oil: 0, walls: 0, gate: 0 }, dmg, garrison, towers,
    createGhost(type) { const d = STRUCTURES[type]; return hologram(towers.rigs[type] ? type : 'spikes', d.radius || 1.5, d.height || 2); },
    canPlace: towers.canPlace, stat: towers.stat, range: towers.range, upgrade: (s, track) => (s.kind === 'worker' ? works.upgradeCrew(s, track) : towers.upgrade(s, track)), remove: towers.remove,
    place(type, pos, yaw = 0) { return type === 'repair' ? works.hire() : towers.place(type, pos, yaw); },
    setCastleUpgrade(k, l) { defense.upgrades[k] = l; ruin.setUpgrade(k, l); }, pick: createPick(game, towers.structures, crews), ruin, passGate: ruin.passGate, keepCollapse: ruin.keepCollapse, groundLift: ruin.rubble.heightAt,
    spells, hasSpell: () => spells.spellStatus('lightning').available, castSpell: spells.castSpell, spellStatus: spells.spellStatus, setAuto: spells.setAuto,
    // ---- a siege that is closed and continued: castle works first, they decide the strength of the stone
    keep: () => ({ up: { ...defense.upgrades }, auto: { ...spells.auto }, stone: ruin.keep(), towers: towers.keep(), works: works.keep() }),
    restore(o) { for (const k in defense.upgrades) { const l = Math.min(CASTLE_UPGRADES[k].values.length - 1, Math.max(0, Math.floor(o.up?.[k]) || 0)); if (l) defense.setCastleUpgrade(k, l); } for (const k in o.auto) spells.setAuto(k, o.auto[k]); ruin.restore(o.stone || {}); towers.restore(o.towers); works.restore(o.works || {}); game.enemies.nav.mark(true); },
    works, barrier, oilStatus: works.oilStatus, pourOil: works.pourOil,
    postInit() { barrier.postInit();
      // the ballista tower and the beacon are taught by research (or lent by a relic, an event …)
      const learn = () => { for (const t of ['ballista', 'beacon']) if (game.mods.flag('structure.' + t)) towers.prepare(t); }; bus.on(EV.MODS, learn); bus.on(EV.RUN_START, learn); bus.on(EV.ENEMY_KILLED, (e) => towers.creditKill(e.source)); bus.on(EV.MODS, () => { ruin.refreshHp(); towers.refreshHp(); }); },
    fixedUpdate(h) { towers.fixedUpdate(h); spells.fixedUpdate(h); works.fixedUpdate(h); ruin.fixedUpdate(h); barrier.fixedUpdate(h); },
    update(dt) { towers.update(dt); ruin.update(dt); spells.update(dt); works.update(dt); garrison.crowd.commit(); dmg.commit(); },
    reset() { towers.reset(); garrison.reset(); works.reset(); ruin.reset(); spells.reset(); barrier.reset(); defense.upgrades.oil = defense.upgrades.walls = defense.upgrades.gate = 0; dmg.commit(); },
  };
  return { damage, projectiles, defense };
}
