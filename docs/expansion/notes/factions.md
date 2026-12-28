# Factions — state of work
## Done
- Enemy core opened for new units (`src/enemies`): lazily built looks, `def.hooks`, `brains.roles`, `siege.controllers`, `strategist`, `squadStep`, flight, dashes, ghosts, fear / taunt / mark.
- `src/factions`: kit, layer, poses, data, iron (models), fx, field, roles, shots, bosses (all four written), tactics, wavebook (rotation + strength per night), index.
- Iron Legion runs in real nights 1–5 with the General (three phases, standard, volley, charge). Published.
## Next
1. Undead models (`undead.js`), then orc.js, infernal.js; each: portraits, battle, boss fight, publish. `wavebook.CYCLE` only uses armies whose looks exist in `looks.js`.
2. Codex page (J), icons, guide. 3. Balance with `tests/economy_balance.mjs`, performance, QA parts siege boss ladders ogre magic perf, reset test.
## Known problems
- Bosses other than the General are written but not yet run (their bodies are missing).
## Tests
- `tests/factions_look.mjs` portraits, `tests/factions_battle.mjs` one night or spawn list, `tests/factions_balance.mjs` table of all nights.
