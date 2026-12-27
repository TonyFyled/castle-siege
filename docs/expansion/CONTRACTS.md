# KINGDOM DEFENSE EXPANSION — engineering contract

Five agents build five systems at the same time; the integrator (`main`) owns the shared layer and puts everything together. Read, in this order: this file, the root `CONTRACTS.md` (still valid: tooling, materials, fx and audio names, visual bar), your section of `docs/expansion/DIRECTIVE.md` plus its sections *Integrator*, *Visual and animation*, *UI*, *Performance*, *Testing*. The directive is what the player asked for; this file says how the parts fit. When the two seem to disagree, the directive wins on WHAT, this file on HOW.

The finished game stays ONE html file, Three.js r170 from the CDN, no assets, no libraries. Everything that exists today must keep working and looking as it does.

## 1. Who owns what
| Agent | Folder (only you write there) | Attached as |
|---|---|---|
| army | `src/army` | `game.army` |
| heroes | `src/heroes` | `game.hero` |
| factions | `src/factions` **and** `src/enemies` | `game.factions`, `game.waves`, `game.enemies` |
| events | `src/events` **and** `src/world` | `game.events`, `game.world` |
| progress | `src/progress` | `game.progress` |
| integrator | `src/core`, `src/defense`, `src/economy` (all UI chrome), `src/fx`, `src/props`, `src/main.js`, `tools`, `docs` | the rest |

Also yours: `tests/<name>*.mjs`, `shots/<name>/`. **Never edit another folder, never use git, never `npm install`, never kill processes you did not start.** Need a change elsewhere? `SendMessage` to `main` with the file, the exact lines and why; carry on with a workaround meanwhile. Two agents may talk directly by name (`army`, `heroes`, `factions`, `events`, `progress`) about an interface between them; tell `main` when you change something written here.

Update order each step: mods, defenders, auras, jobs, paths, world, props, fx, audio, damage, projectiles, defense, enemies, state, economy, waves, build, ui, progress, factions, army, hero, events, cameraCtl, post. Create functions run in the order world → fx → defense → enemies → economy → progress → factions → army → heroes → events; `postInit()` runs after ALL managers exist (subscribe to the bus, build UI, look at other managers there, not in the create function).

`src/enemies/{mesh,rig,anim,armor,soldiers}.js` and `src/world/materials.js` are shared modelling libraries. Factions and events may add exports and fix bugs there, but must not rename, remove or change the behaviour of an existing export.

## 2. Shared layer (already built and tested; read the header comment of each file)
- `game.mods` (`core/mods.js`) — every number that research, relics, equipment, heroes, events or factions change. §3.
- `game.defenders` (`core/defenders.js`) — registry of everything that walks on the player's side. `add(entity)` once, `remove(entity)` when gone. Enemies, area damage, hostile arrows and the battlefield cursor find your units through it. `query(x,z,r,out)`, `nearest(x,z,r,filter)`, `applyStatus`, `push`.
- `game.auras` (`core/auras.js`) — effects tied to a place or a walking entity. `damage`, `taken`, `mend`, `heal` are applied for you everywhere; towers read `rate`; enemies read `rate`, `speed`. Army and heroes read `rate`, `speed`, `morale` for their own units with `game.auras.on(entity, key)`.
- `game.paths` (`core/paths.js`) — routes for friends: ground, gate, stairs, wall walk, tower tops. `find`, `next`, `surfaceAt`, `resolve`, `levelOf`, `wallPosts(seg,n)`, `towerPosts(id,n)`, `gatePosts(n,outside)`, `placeAt(x,y,z)`, `version`. `find` is an A*: a squad asks once, members steer to their slots. Never more than 2–3 searches per step in total for your system (queue them).
- `game.defense.passGate()` — call every step while a friend is in or near the gate passage; returns true once the leaves are open.
- `game.jobs` (`core/jobs.js`) — `jobs.add(name, function*(){…yield…})` for heavy building work, `jobs.flush(name)` when it is needed right now. **Boot time is budgeted**: at most ~0.4 s of synchronous work per new system during boot, everything heavier through jobs. New materials/meshes appear in the scene hidden first and are compiled with `game.renderer.compileAsync(object, game.camera, game.scene)` before their first use, so nothing hitches in battle.
- `game.input` (`core/input.js`) — who owns mouse and keyboard on the battlefield (hero control).
- `game.cameraCtl` — `takeover(rig)`, `release(at)`, `play(film)`, `bossIntro(enemy)`, `shake(k,pos)`, `focus`. Header comments in `src/fx/camera.js` lines ~124–130.
- `game.post.mood(id, {tint,sat,contrast,vignette,shimmer,exposure}|null, fadeSeconds)` — how the picture is graded; `shimmer` is heat haze over the distance.
- `game.fx.define(name, fn(pos, opts, kit))`, `fx.defineAttach(name, fn(ref, opts, kit) → kit.emitter(step, ref, opts, duration))` — new effects, used afterwards through `fx.spawn` / `fx.attach`. `kit` holds the building blocks of `src/fx/effects.js` (`puff`+`q`+`emit`, `sparks`, `embers`, `glow`, `fireball`, `smokePuffs`, `dustPuffs`, `ringDust`, `heatPuff`, `groundAdd(G.crack|…)`, `emitter`, `every`, `lodRate`, `alongPath`, `headGlow`, particle kinds `K`). Prefix your names (`hero…`, `inf…`). Particles are a shared budget: 60–80 per big ability, 5–15 per small hit.
- `game.audio.define(name, (k) => samples, {gain, gap, variants, ref, reverb, pitch, loop})` — new sounds. Call it inside your create function. The recipe gets the synthesis toolkit `k` (see `src/fx/audio/synth.js`: `buf, burst, tone, swell, modes, voice, brass, rumble, crackles, stones, pluck, sat, finish, finishLoop, loopify, padLoop, METAL, WOOD, rr`) and must not reference anything outside itself, because it is also run as text in a worker. Voices lines are wordless (shouts, chants, growls).
- `game.projectiles.register(type, spec)` for new missiles, `addWard/removeWard` for shields that stop them. Read the header of `src/defense/projectiles.js`.
- `SHARED` uniforms `uRain, uSnow, uStorm, uBlood, uArcane, uEclipse` (0..1, driven by events), `uNight`, `uWet`, `uWind`. Snow and wetness on surfaces are already in `core/surface.js`.
- `LIMITS.enemies` 130, `LIMITS.soldiers` 48 (hard caps).

## 3. Entities and modifiers
Damageable things follow `CONTRACTS.md` §3. Friends additionally carry `velocity:Vector3`, `kind:'soldier'|'hero'|'ally'|'cargo'`, `threat`, `mass`, `onStatus(name,opts)`, `onPush(dx,dz,f)`, `untouchable`. Enemies carry `faction` (id string or null) and `resist {physical,fire,frost,lightning,holy,arcane}` (multipliers: 1.5 weak, 0.5 resistant, 0 immune).

**Only `game.damage` changes hp.** Every hit names its type: `applyDamage(target, amount, source, {type, point, dir?, crit?})`, types `pierce slash blunt siege` (physical), `fire frost lightning holy arcane` (`magic` = arcane). `source` is the entity that caused it (never a string), so kills, grudges and faction bonuses work. The combat words “Weak”, “Resists”, “Immune” appear by themselves.

**Modifiers.** `game.mods.set('source:id', {key: 1.2, key2: {add: 5}, flag: true})`, `clear(source)`, `clearGroup(prefix)`, `mul(key)`, `add(key)`, `val(key, base)`, `flag(key)`. Sources are named `research:<id>`, `relic:<id>`, `equip:<hero>:<slot>`, `hero:<ability>`, `event:<id>`, `faction:<id>`, `army:<x>`. Mods are wiped by every restart: run-long sources are set again on `EV.RUN_START`. Never copy a modified number into your state without re-reading it on `EV.MODS`.

| Keys (multipliers unless noted) | Read by |
|---|---|
| `tower.damage/rate/range/hp/cost`, `tower.archer|cannon|mage|ballista|beacon.damage/rate/range/cost`, `trap.damage/hp/cost`, `worker.cost`, `build.cost`, `upgrade.cost`, `repair.speed/cost` | defense, economy ✔ |
| `spell.damage/cooldown/radius`, `spell.lightning|frost|meteor.damage/cooldown/radius` | defense ✔ |
| `structure.hp`, `wall.hp`, `gate.hp`, `keep.hp`, `structure.taken`, `wall|gate|keep|tower.taken` | defense ✔ |
| `damage.physical|fire|frost|lightning|holy|arcane` (dealt to attackers) | damage ✔ |
| `gold.gain`, `gold.kill`, `gold.wave`; add: `gold.start`, `gold.interest` (share per morning), `gold.interestCap` | economy ✔ |
| `renown.gain` | progress |
| `soldier.hp/damage/armor(add)/speed/rate/range/cost/xp/taken/recovery`, add: `soldier.morale`; also per class `soldier.<sword|spear|archer|crossbow|knight|engineer>.<stat>` | army |
| add: `army.capacity`; `army.upkeep`; flags `army.nightRecruit`, `army.fireArrows` | army |
| `hero.damage/hp/speed/cooldown/ult/xp/taken/recovery`, `hero.<slot q|e|r|f>.damage/cooldown/radius/duration`, flags named by relics and items (`hero.rebirth`, …) | heroes |
| `enemy.speed/damage/hp/rate/taken/range`, add: `enemy.armor`, `enemy.spread`; `enemy.<faction>.taken/damage/speed` | enemies ✔ (range, faction speed: factions) |
| add: `shot.spread` (friendly aim worsens, metres at the target) | projectiles ✔ |
| flags `castle.barrier`, `structure.ballista`, `structure.beacon` | integrator |

## 4. What the systems promise each other
Signatures other systems may rely on. Code defensively all the same: until an agent has published, the others see a stub.

**game.progress** (progress)
`renown`, `addRenown(n, reason) → n` · `isUnlocked(kind, id)` kinds `hero|class|structure|formation|start` · `unlockHint(kind, id) → text` · `research.level(id)`, `.has(id)`, `.status(id)` (`owned|available|locked|poor`), `.buy(id)` · `loadout(heroId) → {weapon, armour, accessory, relic}` each `null` or `{uid, id, name, slot, rarity 0..4, level, look, desc}` (`look` = `{shape, color, glow}` for the hero model) · `heroData(heroId) → {level, xp, points, skills:{}}` (persistent object owned by heroes: change it, then call `saveHero(heroId)`) · `store(key, defaults) → object` persistent bag for another system (codex seen, lessons …), `save()` · `grant({renown?, relic?, item?}, reason)` (events and bosses give rewards through it) · `difficulty → {id, name, enemyHp, enemyDamage, events, renown, gold}` and `difficultyPicker() → HTMLElement` shown on the hero page.
Progress applies the mods of research, relics and equipment itself on `RUN_START` and whenever they change (the loadout of the active hero only; two relic slots for the kingdom may exist, see directive). Drops: it listens to `FBOSS_DEAD`, `WAVE_DONE`, events.

**game.factions / game.waves / game.enemies** (factions)
`factions.list`, `byId(id) → {id, name, title, color, icon, blurb, traits[], weak[], strong[], tactics, units[], boss}`, `forWave(n) → faction`, `active` · `waves.preview(n)` keeps today's fields and adds `faction, factionName, factionIcon, color, bossLine, bossTitle, bossSub` (the scout report already shows them) · `waves.composition(n)` · `enemies.*` as today, plus `spawn(type, pos, {lane, level, squad, faction})` for all new types. Emit `INVASION` at the start of each night, `FBOSS_SPAWN` / `FBOSS_DEAD` besides the existing `BOSS_SPAWN` / `BOSS_DEAD`. Enemy definitions of new units live in `src/factions/` and are merged into the `ENEMIES` table object at create time (`Object.assign(ENEMIES, …)`), so panels and tools see them; each has `name, note` (one sentence for the panel). Boss entities offer `bossIcon, title, phaseMarks[0..1]` for the health bar.
Status effects from others: `enemies.applyStatus(e, 'frost'|'burn'|'stun'|'snag'|'fear'|'taunt', opts)`, `knockback(e,dx,dz,f)`, `mark(e, {duration, bonus, source})` = Hunter's Mark: towers, archers and soldiers prefer `e.markT > 0` and it takes `bonus` more damage.

**game.army** (army)
`units[]`, `squads[]`, `selection[]`, `capacity`, `used`, `classes` · `recruit(cls, n?) → {ok, reason}` · `spawnSquad(cls, n, {free, pos, level, temporary, seconds, name}) → squad` (reinforcements, deserters, relics) · `spawnAlly('skeleton'|'spirit', pos, {life, level}) → unit` (Necromancer's Grimoire) · `order(units|squad, {type:'move'|'defend'|'attack'|'hold'|'follow'|'return'|'retreat', x, z, y, target})` · `dispatch(squad, {to:{x,z}, work:seconds, onDone(squad), onLost()})` (caravans, emergency supplies) · `rally(pos, r, duration)` · `morale` 0..100, `setMorale(delta, why)`, `desert(n)` · `afflict('plague', {share, dps, slow}) / cure()` · `heal(share)`, `equip(n)` (soldier equipment from caravans) · `each(fn)`.

**game.hero** (heroes)
`active` (entity while a run lasts, `alive` false while knocked down), `id`, `list`, `controlling`, `takeControl()`, `releaseControl()`, `orderTo(x,z)`, `position`, `level`, `ult 0..1`, `revive(share)`. Emits `HERO_*`. The title's “Begin the siege” opens the hero page first (`ui.setGate('heroes')`), its button calls `ui.begin()`.

**game.events** (events)
`active[] {id, name, tier, left, dur}`, `trigger(id, {force}) → bool`, `end(id)`, `forecast()`, `weather → 'clear'|'rain'|'storm'|'fog'|'blizzard'|…`, `is(id)`. World gains whatever the weather needs (`world.env.*`), driven only by events. An event changes real numbers through mods, auras, world and the APIs above, and undoes them when it ends or the run is reset.

**integrator** provides: two extra structures (`ballista` key 6, `beacon` key 7: a chapel tower that heals and burns the unholy) unlocked by the flags above; `castle.barrier`; minimap dots; music.

### Fixed ids
Classes `sword spear archer crossbow knight engineer` · heroes `warlord archmage ranger paladin` · factions `iron undead orc infernal` · bosses `general lichking warchief overlord` · events `rain storm fog blizzard quake caravan reinforcements plague sabotage deserters supplies bloodmoon arcanestorm eclipse` · relics `dragonHeart kingsCrown frozenSoul titansHammer grimoire guardiansSigil phoenixFeather` · rarities `common uncommon rare epic legendary` = 0..4.
Research: Military `mil_swords mil_armor mil_shields mil_archery mil_crossbow mil_knights mil_capacity mil_muster mil_morale` (muster level 2 = `army.nightRecruit`) · Engineering `eng_walls eng_gates eng_battlements eng_cannons eng_repair eng_siege eng_range eng_ballista` · Arcane `arc_power arc_haste arc_frost arc_lightning arc_meteor arc_barrier arc_resist arc_hero` + `arc_beacon` · Economy `eco_purse eco_spoils eco_builder eco_merchant eco_storage eco_caravan eco_renown`.

## 5. Interface (integrator owns the chrome; you fill it)
Call from `postInit`. Look: iron, oak, parchment, engraved serif; small caps for labels; every number explained by a tooltip. Use the kit in `ui.dom` (`h, txt, html, cls, sty, button, tip, num`), CSS variables and classes of `src/economy/ui.css` (`.plate .btn .chip .tabs .sheet .scroll .fac .badge`, `--phys --fire --frost --lightning --holy --arcane --good`, `--r-common … --r-legendary`). Your own rules: `ui.css('<name>', text)`, every selector starting with a class prefixed with your name.
- **Slots** `ui.slot(name)`: `dock` (use `addDock`), `events` (under the clock: running events), `side` (decision cards, right), `squads` (left column), `hero` (portrait, bottom left), `heroBar` (abilities, bottom centre; only visible in hero mode), `army` (compact army HUD), `over`.
- `ui.addDock({id, icon, label, key, tip(), run(), order, active(), badge(), show()})`. Order: army 10 (V), hero 20 (G), kingdom/technology 30 (K), armoury 40 (I), enemy codex 50 (J).
- `ui.addPage(name, el, label, {onOpen, onClose})`, `openPage`, `closePage`, `back`. A page is a `.sheet` with header, `.tabs`, `.body` and pauses the siege. Names: `barracks` (army), `heroes`, `codex` (factions), `realm` (technology), `armoury` (relics + equipment).
- `ui.addPanel(kind, fn(entity, kit) → elements[])` for the selection panel (`kind` 'soldier', 'hero', 'ally', 'foe' appends to enemy panels), `ui.claimLeft/releaseLeft` for your own left panel.
- `ui.addIcon(name, svgInner)`, `ui.icon(name)`, `ui.addKey(code, fn)`, `ui.addGuide(title, prose[], rows[])`, `ui.lesson(id, text, targetEl|null, {when, done, dur})` one-time tutorials, `ui.word(pos, text, tone, dur)`, `ui.toast`, `ui.banner(title, sub)`, `ui.addTitleItem(label, fn, sub)`.
- `game.build.addTool({priority, click, dragStart, drag, dragEnd, cancel})` for mouse work on the battlefield: army 10, hero 20. Selection goes through `EV.SELECT {entity}`; when the army selects units it emits `UNIT_SELECTED` and clears the building selection with `build.select(null)`; the reverse on `EV.SELECT` with an entity.
- **Keys.** Taken: 1–5 (6, 7 new structures), Q E R T N L C F P H M Z X Tab Space Esc [ ] WASD arrows. Free and allotted: army `V B U Y Backquote Digit8 Digit9 Digit0`; hero `G` (take / leave control; inside hero mode the hero owns WASD, mouse, Q E R F Space Shift 1–4); factions `J`; progress `K I`; events `O`. Nothing else.
- Every click gives feedback (sound comes by itself on `button`), disabled buttons say why, nothing is a dead end. Test at 1600×900, 1280×720 and 2560×1080 with `game.ui.testVisible = true` (the HUD is hidden in manual mode otherwise).

## 6. Budgets (high quality, 100 enemies, 40 soldiers, hero, one event)
Draw calls: army ≤ 14, heroes ≤ 12, all visible faction units ≤ 30, events ≤ 8 (whole game ≤ 340 with shadows). Triangles: soldier ≤ 9k, hero ≤ 45k, boss ≤ 60k; use LOD or fewer casters where it does not show. CPU per step: enemies ≤ 5 ms with 130 units, army ≤ 1.5 ms with 48, everything else ≤ 1 ms. No allocations per step or per frame. No new lights (use `fx.flash`), no new render targets without asking `main`.
Units are GPU-skinned `Crowd`s: one draw call per look, bone poses from the CPU, dye by `setTint`. Decide at squad level (targets, formation slots, routes) at 2–4 Hz, steer every step, stagger thinking by `uid`.

## 7. Balance frame
START_GOLD 650; night n pays 120+20n plus kills (≈ 600–900 gold by night 5). Infantry 95 hp / 12 dmg / 9 gold; brute 260/34; ram 900; ogre boss 4200. Archer tower 120 gold, 17 dmg ×1/s. A defence with towers alone must still be able to win the early nights; soldiers, hero and research open other ways to win, and none of them may be free wins.
- Six swordsmen ≈ one archer tower in price and worth. An equal number of infantry should lose narrowly to swordsmen behind a shield wall and win against scattered ones.
- A hero is worth about one and a half well-upgraded towers early, three late; never kills a boss alone.
- Enemy strength per night (sum of hp·dps) stays within ±15 % of today's `composeWave` for nights 1–10, so the old economy still fits; later nights may grow up to 25 % because the player has more tools.
- First renown after night 1 (about 25), first research node after 1–2 runs of 3–5 nights, a full tree after 40+ runs. Permanent bonuses in total no more than about +60 % power.

## 8. Look
The bar is the existing game: open `shots/exp/hud_slots.png` and take your own shots of today's soldiers and ogre before you model. New units must stand beside them without looking like another game, and must be told apart by silhouette from the strategic camera (60–110 m) first, by detail up close (8–15 m) second. The player's colours are the castle's red and gold (surcoats, shields, plumes); enemies never wear that combination. Reuse `loft`, `bladeShape`, `humanSkin`, `rod`, `twoSided`, `bakeWear`, `createArmorMaterial`, `Rig`, `human()` clips; write new clips where the directive asks for them and blend every change of state (0.12–0.25 s). Feet do not slide, weapons touch what they hit, damage lands on the frame of contact, dead bodies settle and fade.

## 9. Working and testing
- Build your copy against the published rest: `node tools/run.mjs --own <name> …` (agents with two folders: `--own factions,enemies`, `--own events,world`; the same comma list works for `publish.mjs` and publishes both together). All flags in root `CONTRACTS.md` §1. Four cores and three GL slots are shared by six workers: keep runs under a minute, 640×360 low quality while iterating, one run at a time, high quality only for looks.
- LOOK at your screenshots (Read tool), compare them with the existing art, be hard on yourself, iterate. Take motion strips of animations, not one lucky frame.
- Write `tests/<name>.mjs`: a script that plays your system in the real game and prints `PASS`/`FAIL` for every item of your directive section and every testing item that touches you. No item counts as done without a check that ran. Balance claims need a measured fight.
- `reset()` must restore a fresh game: run `game.reset()` twice mid-battle and check for leftovers (units, mods, auras, DOM, sounds, timers).
- **Publish early and often**: `node tools/publish.mjs <name>` (smoke test, then snapshot). First publish within your first third, with real behaviour even if the art is not final, because the others build on it.
- Finish with a message of at most 60 lines: what is in, measured numbers (draw calls, triangles, CPU, boot ms), the test output summary, known gaps in plain words, requests to `main`. Do not call anything done that you have not seen working in the game.
- Comments explain why, in plain English; no TODOs, no dead code, no placeholder text. Never write model names or tool names into the code.
