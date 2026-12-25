# CASTLE SIEGE — engineering contracts (READ FULLY BEFORE CODING)

Single-page Three.js r170 game. Sources are ES modules in `src/`, bundled by `tools/build.mjs` into ONE html (three comes from the CDN; everything else inlined).
Never use external models/textures/audio/fonts. Everything is procedural.

## 0. Ground rules
- You own exactly one folder: `src/<yourname>/` (`world`, `enemies`, `defense`, `economy`, `fx`) plus `tests/<yourname>*.mjs` and `shots/<yourname>/`. Never edit `src/core`, `src/main.js`, `src/shell.html`, `tools`, or another agent's folder. If a core change is really needed, SendMessage to `main` with the exact patch you want and carry on with a workaround.
- Your entry file `src/<name>/index.js` currently holds a small STUB. Replace it, keep the exported signature. Split your work into several files in your folder.
- Imports: `three`, `three/addons/...` (bundled), `@core/...`, relative files in your own folder, `@world/materials.js`, `@enemies/armor.js`. Reach every other subsystem at runtime through `game.*` only.
- Other subsystems resolve to `published/<name>` (last good snapshot), yours to `src/<name>` when you pass `--own <name>`. **Publish early and often**: `node tools/publish.mjs <name>` (runs a smoke test, then snapshots). First publish as soon as you have something better than the stub, so the others integrate against real code. Always code defensively against stubs (`opts?.x`, missing optional members).
- No second rAF loop, no setInterval game logic, no own renderer. `fixedUpdate(h)` = gameplay at 60 Hz fixed; `update(dt, realDt)` = visuals (dt is 0 while paused, scaled by game speed; realDt is wall time for camera/UI). Deterministic gameplay lives in fixedUpdate only.
- `reset()` on every manager must return it to a pristine new-game state (free all pools, restore geometry, clear timers). Restart is `game.reset()` and is tested repeatedly.
- No allocations in per-frame/per-step hot paths (reuse module-level temporaries). InstancedMesh / merged geometry / pooled objects. Dispose what you drop.
- NEVER change the number of lights after init (it recompiles all shaders). World creates: 1 DirectionalLight (sun/moon, shadowed), 1 HemisphereLight, 6 PointLights (torches). Fx creates: 4 pooled PointLights (flashes). Nobody else creates lights. No PointLight shadows.
- No TODOs, no placeholders, no fake features. Comments only where they help a reader.
- Units metres, seconds. +Z = south = toward the enemy, +X east, +Y up. Characters and props face local +Z.

## 1. Testing (no GPU here: SwiftShader software rendering, 4 shared cores)
- `node tools/run.mjs --own <name> --cam x,y,z,tx,ty,tz --shot shots/<name>/a.png [--eval "js using game"] [--ff seconds] [--after "js"] [--night 0..1] [--size 960x540] [--quality low|medium|high]`, or `--script tests/foo.mjs` with `export default async ({page, ev, ff, cam, shot, night, log})`. Prints console errors, exits 1 on any. Two GL slots are shared by all agents: keep runs short, use 640x360–960x540, low/medium while iterating.
- LOOK at your screenshots with the Read tool, critique them hard, iterate. Visual quality is the top requirement of this project. Also verify behaviour numerically with `ev('return ...')`.
- Never measure fps here; it is meaningless on SwiftShader. Watch draw calls / triangles / CPU time instead (printed by shot).
- Do not install browsers or kill processes you did not start.

## 2. Core you should use
- `@core/config.js` — ALL layout + balance numbers (PLATEAU_Y, CORNERS, GATE, WALL, KEEP, WALL_SEGMENTS, LANES, ROAD, WORLD.river, ENEMIES, STRUCTURES, CASTLE_UPGRADES, SPELLS, HP, LIMITS, HUMAN_SCALE). Read it now.
- `@core/events.js` — `EV` names. Only these may be emitted. `game.bus.on(EV.X, fn)`, `game.bus.emit(EV.X, data)`. Subscribe in `postInit()` (all managers exist by then) or via the bus in your create function.
- `@core/shared.js` — `SHARED` uniforms (uTime,uNight,uWind,uSunDir,uSunColor,uAmbSky,uAmbGround,uFog*,uWet,uNoiseTex,uCellTex); `GLSL_NOISE`, `GLSL_SHARED`, `GLSL_ATMOS` chunks; `withShared({...})`. World drives the values; others read.
- `@core/bake.js` — `bakeTexture(renderer,{size,glsl,...})` → mip-mapped tileable texture from GLSL. PREFER baked detail (albedo/height/normal) sampled triplanar over heavy per-pixel procedural noise: it is faster and does not shimmer.
- `@core/surface.js` — `createSurfaceMaterial({name, base, layers, defines})`: MeshStandardMaterial + stacked custom GLSL layers with full scene lighting, shadows, IBL and shared atmosphere. This is how every opaque/lit surface in the game is made (no naked MeshStandardMaterial with flat colour). `createSurfaceDepthMaterial(mat)` → mesh.customDepthMaterial when a layer displaces vertices or discards.
- Unlit/transparent effects: `THREE.ShaderMaterial` with `uniforms: withShared({...})`, include GLSL_NOISE+GLSL_SHARED+GLSL_ATMOS, call `applyAtmosphere(col, worldPos)` (for additive: multiply by `1.-atmosphereAmount(worldPos)`), respond to uNight/uAmbSky/uSunColor when they represent lit matter (smoke, dust, steam), and end with `#include <tonemapping_fragment>` + `#include <colorspace_fragment>`.
- `@core/geo.js` — `GeoBuilder` (merge parts with colour/material id/bones/chunk id), `bevelBox` (chamfered, optionally jittered: use instead of BoxGeometry for anything visible), `limb`, `tube`, `displace`, `weldNormals`, `rockGeometry`.
- `@core/crowd.js` — `Crowd`: GPU skinned instanced characters, one draw call per crowd, bone sockets, per-instance fx (hit, frost, burn, fade) and tint. Read its header.
- `@core/utils.js` — rng, noise2/fbm2/ridged2, damp, angleLerp, easing, distToPolyline, pointInPoly, SpatialGrid, Pool, nextId.
- Colour: work in linear; renderer outputs sRGB. ACES tone mapping happens in post. Stone albedo ≈ 0.18–0.42 linear, grass ≈ 0.05–0.14, wood ≈ 0.06–0.2. Emissives 2–8 for flames; restrained bloom.

## 3. Entity shape (every damageable thing)
```
{ uid, kind:'enemy'|'siege'|'boss'|'wall'|'gate'|'keep'|'tower'|'trap'|'worker', type, team:'attacker'|'defender', def,
  position:Vector3 (base, live), radius, height, hp, maxHp, armor:0..1, alive,
  aimPoint?(outVec3)            // where projectiles aim; default position + 0.6*height
  onDamage?(amount, source, info), onDeath?(source, info) }     // called by DamageSystem
```

## 4. Managers on `game` and their public API (minimum; owners may add more)
**game.world** (Agent 1, `createWorld(game) → world`, async)
- `heightAt(x,z)`, `normalAt(x,z,out)`, `raycastGround(ray,out)→Vector3|null`, `isInsideCastle(x,z)`, `canBuildAt(x,z,r)→{ok,reason?}`
- `walls[]` wall entities `{id:'W0',index,def:WALL_SEGMENTS[i],position,hp,maxHp,stage:0..3,breached,mesh,chunks[]}`; mesh origin at `(def.x, PLATEAU_Y, def.z)`, `rotation.y=def.yaw`, local +X along the wall, local +Z = OUTWARD, y up. Geometry is ONE indexed BufferGeometry made of closed chunks; `chunks[k]={index,indexStart,indexCount,center:Vector3(local),size:Vector3,kind:'foundation'|'body'|'walk'|'parapet'|'merlon'|'core',row,col}`; vertex attribute `aChunk` = k. Material from `createStoneMaterial`. (Agent 1 builds the intact look, Agent 3 owns ALL damage: hides chunks by rewriting the index buffer, adds its damage layer, debris, rubble, repair.)
- `gate` entity `{position,hp,doors:[{pivot,side,mesh}],portcullis:Object3D,stage,breached}`, `keep` entity `{position,hp,meshes?,chunks[]}` where keep chunks use the same format plus `mesh` (which mesh the index range belongs to) for parts that may break off (merlons, turret tops, roof pieces, balcony...).
- `castleTowers[] {id,x,z,r,height}`, `obstacles[] ({type:'circle',x,z,r}|{type:'box',x,z,hw,hd,yaw})` static blockers, `stairs[] {segId?,top,bottom}` wall-walk to courtyard, `fires[] {position,kind:'torch'|'brazier'|'campfire'|'window',scale}` where Fx must draw flames, `oilPoints[]` spouts above the gate, `campPoints[]` enemy camp fires.
- `env {night, target, darken(0..1 set by meteor), lightning(0..1 flash)}`; world animates `night`→`target` over ~7 s when EV.STATE changes and drives SHARED.
- materials: `@world/materials.js` exports `createStoneMaterial, createWoodMaterial, createIronMaterial, createRoofMaterial ({name,layers,base})`. Everyone uses these for stone/wood/iron so the game looks coherent. World-space by default; pass `objectSpace:true` for things that move/instances.

**game.enemies** (Agent 2)
- `spawn(type,{x,z},{lane,level,squad})→entity|null`, `spawnGroup(type,count,laneId,opts)→[]`, `getActiveEnemies()`, `queryRadius(x,z,r,out)`, `nearest(x,z,r,filter)`, `grid`, `pick(ray)→entity|null`
- `applyStatus(enemy,'frost'|'burn'|'stun',{duration,factor,dps,source})`, `knockback(enemy,dirX,dirZ,force)`
- enemy extras: `state` (idle|forming|approaching|attacking|climbing|casting|staggered|retreating|dead), `lane`, `velocity`, `boss`. Emits ENEMY_SPAWN, ENEMY_KILLED (exactly once per death), BOSS_SPAWN, BOSS_DEAD.
- `armor.js` exports `createArmorMaterial(crowdLayer,{name,layers})`; material ids in aMat: 0 cloth,1 steel,2 leather,3 skin,4 wood,5 bone,6 emissive,7 hair/fur,8 brass. Colour comes from vertex colour * vTint for cloth.

**game.damage** (Agent 3): `applyDamage(target,amount,source,{type:'pierce'|'blunt'|'fire'|'frost'|'lightning'|'siege'|'magic', point})→dealt`, `applyArea(point,radius,amount,source,{team:'attacker'|'defender' = who gets HURT, type, falloff})`, `heal(target,amount)`. Only this system changes hp. It emits DAMAGE, WALL_STAGE, WALL_BREACH, GATE_BREACH, KEEP_DAMAGED, KEEP_DESTROYED, *_REPAIRED, NAV_DIRTY.
**game.projectiles** (Agent 3): `fire({type:'arrow'|'cannonball'|'fireball'|'boulder'|'rock', from:Vector3, to?:Vector3, target?:entity, speed, arc?(0..1 loft), damage, damageType, radius?(splash), team, source, onImpact?(point,hitEntity)})`. Handles ballistic flight, hit tests vs terrain/walls/enemies, trails, impact fx + sound + damage. Used by towers AND enemies.
**game.defense** (Agent 3): `structures[]`, `crews[]`, `place(type,{x,z},yaw)→entity`, `canPlace(type,x,z)→{ok,reason}`, `remove(s)`, `upgrade(s,track)`, `stat(s,track)`, `range(s)`, `createGhost(type)→Object3D with setValid(bool)`, `pick(ray)→entity|null` (structures, walls, gate, keep), `setCastleUpgrade(key,level)`, `upgrades`, spells: `castSpell(name,point|null,{manual})→bool`, `spellStatus(name)→{available,ready,remaining,cooldown,auto}`, `setAuto(name,bool)`; oil: `pourOil()→bool`, `oilStatus()`. It never touches gold.
**game.state / economy / waves / build / ui** (Agent 4): `state.phase` ('menu','day','dusk','night','dawn','gameover'), `state.set(phase)`, `state.startGame()`, `state.restart()`, `state.toMenu()`; `economy.gold, addGold(n,reason), spend(n,reason)→bool, canAfford(n), stats{kills,goldEarned,bosses,built,nights}`; `waves.wave, startNextWave(), preview(n)`; `build.begin(type), cancel(), placing`.
**game.fx / audio / cameraCtl / post** (Agent 5)
- `fx.spawn(name,pos,opts)` one-shots: dust, dustBig, stoneHit, stoneBurst, woodHit, woodBurst, sparks, hit, muzzle{dir,scale}, cannonSmoke{dir}, explosion{scale}, fireburst{scale}, meteorImpact{scale}, shockwave{radius,color}, groundSlam{radius}, frostNova{radius,duration}, lightningImpact, runeCircle{radius,duration,color,kind:'summon'|'meteor'|'cast'}→handle, summon{duration}, magicBurst{color}, steam{scale,duration}, oilSplash, groundFire{radius,duration}→handle, embers, smokeColumn{duration,scale}→handle, bonePuff, arrowImpact{dir}, footDust, repairDust, buildDust, splash
- `fx.attach(kind, vec3Ref, opts)→{stop()}` follows a LIVE Vector3 you keep mutating: arrowTrail, cannonTrail, boulderTrail, fireballTrail, meteorTrail, handGlow{color}, charge{color,duration}, shield{radius,color}, burning, frozen
- `fx.lightning(points[],{width,duration,branches})`, `fx.flash(pos,color,intensity,range,duration)`, `fx.decal('scorch'|'crater'|'frost'|'crack'|'oil',pos,{radius,duration})`, `fx.debris('stone'|'wood'|'iron'|'bone'|'ice',pos,count,{dir,speed,spread,size,life})` pooled bouncing chunks, `fx.fire(pos,{scale,kind})→handle` persistent flame
- `audio.play(name,pos|null,{volume,pitch})`: bow, arrowHit, cannon, catapult, woodHit, woodBreak, stoneHit, stoneCollapse, fireWhoosh, explosion, lightning, frost, meteorFall, meteorImpact, ogreStep, ogreRoar, ogreSlam, sword, shieldBlock, armorHit, death, skeleton, magicCast, summon, shieldUp, ramHit, gateBreak, portcullis, oilPour, sizzle, spikes, hammer, build, upgrade, sell, coin, uiClick, uiHover, uiDeny, warHorn, victory, defeat, bell, charge, splash, footstep. `audio.loop(name,pos,opts)→{stop,setPosition}`; `audio.setVolume(channel,v)`, `audio.toggleMute()`, `audio.setMusicIntensity(0..1)`, `audio.unlock()`
- `cameraCtl.mode`, `setMode('strategic'|'inspect'|'cinematic')`, `focus(vec3,dist)`, `inspect(entity)`, `shake(amount 0..1,pos)`, `bossIntro(enemy)`, `wallCollapse(wall)`, `free` (tests set true: controller must not touch the camera), `reset()`
Unknown fx/audio names must be ignored with a single console.warn, never throw.

## 5. Input ownership
Fx/camera: RMB drag orbit, MMB drag or Shift+RMB pan, wheel zoom (toward cursor), WASD/arrows pan, Z/X rotate, Space cinematic toggle, F inspect selection. UI/build: LMB select/place, Escape cancel/close/menu, 1–5 build hotkeys, Q/E/R spells, T oil, N start night, P pause, Tab speed, H help, L lanes, wheel while placing + Shift rotates (UI calls preventDefault+stopPropagation in capture phase), `[`/`]` rotate the ghost. UI elements are in `#ui` (pointer-events:none container; panels set auto).

## 6. Budgets at 'high' quality with ~100 enemies (main pass)
World ≤ 110 draw calls / 900k tris. Enemies ≤ 30 / 450k. Defense ≤ 60 / 250k. Fx ≤ 30. Whole game ≤ 300 calls incl. shadows where possible. CPU ≤ 5 ms per step for enemies, ≤ 2 ms for each other system. At most ~10 texture fetches per layer stack per pixel for large surfaces.

## 7. Visual bar
Premium medieval strategy game: grounded, painterly-realistic, golden-hour warmth vs deep blue torch-lit night. Reference feel: Stronghold / Manor Lords / Total War sieges. Avoid: primitive-looking shapes, plastic speculars, neon saturation, uniform repetition, floating or sliding things, hard particle edges, bloom soup.
