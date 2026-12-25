import * as THREE from 'three';
import { PLATEAU_Y } from '@core/config.js';
import { MB } from '@world/build.js';
import { createPropMaterial, createStoneMaterial } from '@world/materials.js';
import { FIRE_LAYER, bakeFire, buildPools } from './light.js';
import { buildCourtyard } from './courtyard.js';
import { buildBattlefield } from './battlefield.js';
import { buildCamp } from './camp.js';
// ============================================================================
// PROPS MANAGER — static dressing of the bailey, the battlefield and the enemy camp. Merged per area and material, no lights, no per-frame work.
// ============================================================================
export async function createProps(game) {
  const { world, scene } = game, t0 = performance.now(), meshes = [], lights = [], V = (x, y, z) => new THREE.Vector3(x, y, z);
  const mats = { prop: createPropMaterial({ name: 'siteProps', sway: true, side: THREE.FrontSide, layers: [FIRE_LAYER] }), stone: createStoneMaterial({ name: 'siteStone', layers: [FIRE_LAYER] }) };
  const box = (x, z, hw, hd, yaw = 0) => world.obstacles.push({ type: 'box', x, z, hw, hd, yaw, prop: true }), circle = (x, z, r) => world.obstacles.push({ type: 'circle', x, z, r, prop: true });
  // a flame drawn by Fx plus its baked light (I candela) and ground pool radius
  const fire = (x, y, z, kind = 'torch', scale = 1, I = 18, pool = 8) => { if (kind === 'campfire') world.campPoints.push({ position: V(x, y, z), scale }); else world.fires.push({ position: V(x, y, z), kind, scale }); lights.push({ x, y: y + 0.45 * scale, z, I, R: 4 + Math.sqrt(I) * 2.0, pool }); };
  const glow = (p, I, pool = 0) => lights.push({ x: p.x, y: p.y, z: p.z, I, R: 4 + Math.sqrt(I) * 2.0, pool });
  // index = [detail | normal | shadow proxies]: the view draws the first two groups, the shadow maps the last two
  const add = (mb, mat, name) => {
    if (!mb.n) return null; const X = mb.X || [], J = mb.J, nI = mb.ni, all = new Uint32Array(J.length + nI + X.length); all.set(J); all.set(mb.I.subarray(0, nI), J.length); all.set(X, J.length + nI);
    const g = mb.build({ color: mat === mats.prop }), view = J.length + nI, cast = nI + X.length; g.setIndex(new THREE.BufferAttribute(mb.n > 65535 ? all : new Uint16Array(all), 1)); g.setDrawRange(0, view); g.userData = { view, cast }; bakeFire(g, lights);
    const m = new THREE.Mesh(g, mat); m.name = name; m.castShadow = cast > 0; m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix(); m.onBeforeShadow = () => { g.drawRange.start = J.length; g.drawRange.count = cast; }; m.onAfterShadow = () => { g.drawRange.start = 0; g.drawRange.count = view; }; scene.add(m); meshes.push(m); return m;
  };
  {
    const S = { world, box, circle, fire, glow, st: new MB(901, 60000), west: new MB(902, 90000), east: new MB(903, 90000) }; buildCourtyard(S); add(S.st, mats.stone, 'baileyStone'); add(S.west, mats.prop, 'baileyWest'); add(S.east, mats.prop, 'baileyEast');
  }
  {
    const S = { world, box, circle, fire, glow, st: new MB(911, 30000), m: new MB(912, 60000) }; buildBattlefield(S); add(S.st, mats.stone, 'fieldStone'); add(S.m, mats.prop, 'fieldProps');
  }
  {
    const S = { world, scene, box, circle, fire, glow, m: new MB(921, 60000) }; buildCamp(S); add(S.m, mats.prop, 'campProps');
  }
  const pools = buildPools(lights, world.heightAt); scene.add(pools); meshes.push(pools);
  return { meshes, lights, materials: mats, initMs: performance.now() - t0, plateau: PLATEAU_Y, reset() {} };
}
