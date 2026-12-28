# Army (src/army): notes

## Done
- classes.js numbers, formation.js slots, unit.js one man (own follower for stairs, landings and the wall walk), squad.js orders/tactics/mood, growth.js XP and gear, index.js manager and API (contract §4).
- stage.js/models.js/clips.js/horse.js/livery.js: five instanced crowds, 10 draw calls. marks.js: every ring, seal and planned place in one call. works.js: engineers and barricades (2 calls).
- orders.js: selection, marquee, context orders, front line by dragging, armed orders, rally flag, patrol, waypoints, groups. ui.js: plate, squad chips, barracks page. portraits.js: one still per class for the Recruit tab, taken from the real models when the page is first open and again when gear or colours change.
- Tests: tests/army.mjs (env PART=1|2, low quality is enough), tests/army-input.mjs (real mouse and keys, 1280x720).

## Next
- Squads on "defend" stand under arrows from beyond their 9 m leash; the player has to order the attack.
- Mounted knights bunch up on top of their targets after the charge.

## Known problems
- The north-west curtain (walls[16]) has no stair: orders onto it are refused with a message.
- core/paths.js `resolve` pushes a walker back at the foot and head of every stair; unit.js works around it, other walkers do not.
