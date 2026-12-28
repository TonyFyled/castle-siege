import * as THREE from 'three';
import { PLATEAU_Y, GATE, KEEP, LANES } from '@core/config.js';
import { distToPolyline } from '@core/utils.js';
import { EV } from '@core/events.js';
import { createStoneMaterial, createPropMaterial } from './materials.js';
import { initTextures } from './textures.js';
import { initHeights, heightAt, normalAt, raycastGround, isInsideCastle, castleDist, riverDist, forestDensity } from './terrainfn.js';
import { buildTerrain } from './terrain.js';
import { buildWalls } from './walls.js';
import { buildCastle, castleTowers } from './castle.js';
import { buildNature } from './nature.js';
import { buildSky, animateEnv } from './sky.js';
import { Weather } from './weather.js';
import { buildAir } from './air.js';
import { createTracks } from './tracks.js';
// ============================================================================
// WORLD MANAGER — see CONTRACTS.md section 4 for the public API.
// ============================================================================
const V = (x, y, z) => new THREE.Vector3(x, y, z);
export async function createWorld(game) {
  const { scene } = game; initTextures(game.renderer, game.quality); initHeights();
  const env = { night: 0, target: 0, lightning: 0, darken: 0, weather: new Weather() }, tracks = createTracks(game, env.weather);
  const terrain = buildTerrain(scene, game.renderer);
  const mats = { stone: createStoneMaterial(), prop: createPropMaterial({ name: 'castleProps', sway: true, side: THREE.FrontSide }) };
  const walls = buildWalls(scene, mats.stone), castle = buildCastle(scene, mats), { gate, keep, stairs } = castle;
  const nature = buildNature(game, scene);
  const sky = buildSky(game, env);
  const obstacles = [...castleTowers.map((t) => ({ type: 'circle', x: t.x, z: t.z, r: t.r + 0.9 })), { type: 'box', x: KEEP.x, z: KEEP.z, hw: KEEP.half + 1.2, hd: KEEP.half + 1.2, yaw: 0 }, { type: 'box', x: 3, z: KEEP.z + KEEP.half + 1.2, hw: 6, hd: 1.6, yaw: 0 }, ...castle.obstacles];
  const fires = castle.fires, campPoints = [], P = PLATEAU_Y;
  const _n = V(0, 1, 0); let time = 0;
  const hitObstacle = (x, z, r) => { for (const o of obstacles) { const dx = x - o.x, dz = z - o.z; if (o.type === 'circle') { if (Math.hypot(dx, dz) < o.r + r) return o; } else { const c = Math.cos(o.yaw || 0), s = Math.sin(o.yaw || 0), lx = Math.abs(dx * c - dz * s) - o.hw, lz = Math.abs(dx * s + dz * c) - o.hd; if (Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) < r && Math.max(lx, lz) < r) return o; } } return null; };
  const world = {
    env, walls, gate, keep, castleTowers, obstacles, stairs, fires, campPoints, weather: env.weather, tracks, air: null, terrain: terrain.inner, sun: sky.sun, sky, nature, materials: mats, meshes: castle.meshes,
    oilPoints: [V(-1.55, P + 11.5, 39.0), V(1.55, P + 11.5, 39.0)],
    heightAt, normalAt, raycastGround, isInsideCastle, castleDist, getWallSegment: (id) => walls.find((w) => w.id === id || w.index === id), getCastleHealth: () => keep.hp / keep.maxHp,
    canBuildAt(x, z, r) {
      if (Math.hypot(x, z - 10) > 95) return { ok: false, reason: 'Too far from the castle' };
      if (hitObstacle(x, z, r)) return { ok: false, reason: 'Blocked by the castle' };
      for (const w of walls) { const dx = x - w.def.x, dz = z - w.def.z, c = Math.cos(w.def.yaw), s = Math.sin(w.def.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < w.def.length / 2 + r && Math.abs(lz) < w.def.thickness / 2 + r + (lz > 0 ? 0.9 : 0.2)) return { ok: false, reason: 'Blocked by the wall' }; }
      if (Math.abs(x) < r + 3 && z > -2 && z < 52) return { ok: false, reason: 'Keep the gate road clear' };
      if (distToPolyline(x, z, LANES.center.points).d < r + 2.5) return { ok: false, reason: 'Keep the road clear' };
      if (riverDist(x, z) < 17 + r) return { ok: false, reason: 'The bank is too soft' };
      const h = heightAt(x, z); for (let i = 0; i < 6; i++) { const a = i * 1.047; if (Math.abs(heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r) - h) > 0.62 * r) return { ok: false, reason: 'The ground is too steep' }; }
      if (forestDensity(x, z) > 0.5) return { ok: false, reason: 'Too many trees' };
      return { ok: true };
    },
    setPhase(p) { env.target = p === 'night' || p === 'dusk' ? 1 : p === 'gameover' ? env.target : 0; },
    fixedUpdate() {},
    update(dt, realDt = dt) { time += dt; animateEnv(env, dt); env.weather.update(dt); sky.update(dt, time); nature.update(); tracks.update(dt); world.air?.update(dt); },
    onQuality(q) { sky.onQuality(q); nature.setGrass(q.grass); world.air?.onQuality(q); },
    reset() { env.target = 0; env.night = 0; env.darken = 0; env.lightning = 0; env.weather.reset(); tracks.reset(); world.air?.reset(); },
    postInit() { world.air = buildAir(game, env.weather); game.bus.on(EV.STATE, (e) => world.setPhase(e.to)); },
  };
  sky.update(0, 0); nature.update(); return world;
}
