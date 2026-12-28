# Factions: state of work

**Done and seen in the game**
- Core (src/enemies): lazy looks (`defineLooks`, `lookSteps`), roles and controllers for new armies, statuses taunt/fear/mark/snag, fights with soldiers, heroes, allies.
- Iron Legion: 6 units, General. Undead: 7 units, Lich King. Orc Horde: 7 units, War Chief. Infernal Legion: 6 units, Overlord.
- Rotation: nights 1–5, 6–10, 11–15, 16–20, then two armies together with returning commanders. Composition in wavebook.js, targets in tactics.js.
- Commanders carry a faint light of their own at night (`leaderLayer` in layer.js), so they read from the battlements on low quality.
- Codex page (J): codex.js, stills in portraits.js, icons in icons.js. Camp standards per army in index.js.

**How to test** (`node tools/run.mjs --own enemies,factions --script tests/…`)
- `factions_look` portraits (LOOKS, GAP, SHOTS); `factions_leaders` the four commanders at night; `factions_flight` the Overlord's flight.
- `factions_battle` battles and nights with numbers (NIGHT or SPAWN, T, DT, TOWERS, SHOTS, PRE, DO, IMMORTAL). In SHOTS the last field is darkness 0..1.
- `factions_traits` 18 rules of units; `factions_reset` nights broken off; `factions_codex` (FACS="['orc']", PAGES=orc).
- `factions_balance` table of nights; `factions_compare` the same fortress in any build (NIGHTS, TOWERS); `factions_perf` CPU, draw calls, triangles of a full field (NIGHTS).

**Balance: how to read the numbers**
- `composition(n).hp` and `.might` are book values: level 0, no nightly bonus. Real hit points = base x (1 + 0.085 level) x group hp x rank (commanders, +12 % per five nights) x mods `enemy.hp`.
- The nightly bonus (`vigour`) is set when dusk ends, about 5 s after `startNextWave`; read it later than that.
- By night 20 the bonus is x1.96 health and x1.48 damage for the men, on top of a book that matches the old table.

**Known limits**
- Ten well upgraded towers alone (no soldiers, hero or technology) hold night 16 and lose nights 18 and 20.
- Nights above about 130 heads arrive in parts: the field holds 130, the rest wait. A commander never waits.
