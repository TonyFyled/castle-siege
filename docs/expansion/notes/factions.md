# Factions: state of work

**Done and seen in the game**
- Core (src/enemies): lazy looks (`defineLooks`, `lookSteps`), roles and controllers for new armies, statuses taunt/fear/mark/snag, fights with soldiers, heroes, allies.
- Iron Legion: 6 units, General (exp-legion 8/8 on the merged game). Undead: 7 units, Lich King (shards, bolts, raising, frost; dies, FBOSS_DEAD). Orc Horde: 7 units, War Chief. Infernal Legion: 6 units, Overlord.
- All four are in the rotation (`BY_FACTION` in looks.js); night composition in wavebook.js, targets in tactics.js.
- Codex page (J): codex.js, stills in portraits.js, icons in icons.js; test tests/factions_codex.mjs.

**How to test**
- Portraits: `tests/factions_look.mjs` (LOOKS, GAP, SHOTS). Battles and nights: `tests/factions_battle.mjs` (NIGHT or SPAWN, T, DT, TOWERS, SHOTS, PRE, DO, IMMORTAL). Strength per night: `tests/factions_balance.mjs`.

**Next**
- Real nights 6 to 20 and mixed nights, double reset, balance against the old table, 130 units CPU and draw calls, old QA parts, camp banners per army.

**Known problems**
- None open that stops a night. Update this list when something is found.
