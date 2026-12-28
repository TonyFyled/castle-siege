# Heroes — working notes
Done: four heroes with own model, clips, 16 abilities, skill trees; manager, HUD, control, own AI, commander tool and panel, heroes' page, introduction
films, lessons and guide. Armour from the armoury replaces the hero's own breastplate (mantles go over it).
Own AI (ai.js): holds the post; with nobody near and no order to hold it hunts, first inside the castle, then whoever hacks at gate and walls. Shooters
only pick targets with an open line past towers, gatehouse, keep and works, and move along the wall walk (or shoot from the yard) when there is none.
Badly hurt heroes recover behind the keep corner. A hero the player ordered somewhere stays there.
`calm` and `spare` in STYLE slow the Ranger's and Archmage's own shooting; the player's shots do not use them.

Tests (node tools/run.mjs --own heroes --script tests/…):
- heroes-abilities.mjs 17 checks, heroes-core.mjs 16, heroes-edge.mjs 12 (PART=a|b) and 8 more with PART=c (hold and hunt), all passing.
- heroes-measure.mjs: PART=cost (triangles, ms per step), PART=night (IDS, NIGHTS, XP).
- exp-heroes.mjs (integrator's, merged game): all parts pass for all four.
Alone, no towers, no soldiers (exp-campaign, BOT=alone, ARMY=0): Warlord and Paladin fall on night 5 or 6, the Ranger on 6, the Archmage on 6 to 8.

Known: with the general at the keep on night 5 a lone hero may need longer than 420 s, falling and returning. No cheer animation for soldiers when
Battle Cry sounds (they get the bonus and gather). Not tried by hand: real mouse feel with pointer lock, reduced motion.
For tests: `ff` moves only the simulation, use game.simulate(1/60) in a loop to move the camera too. Films do not play while the game is stepped by
tools (`game.hero.intro.always = true` forces them). Heroes other than the Warlord are locked until progress opens them.
