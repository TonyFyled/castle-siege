# Heroes — working notes
Done: all four heroes with own model, clips, 16 abilities, skill trees; manager, HUD, control, AI, commander tool and panel, heroes' page (page.js:
live stage in the game's own camera, abilities, skill tree, equipment strip, difficulty, gate before the siege), introduction films (intro.js),
lessons and guide. Seen in the running game: every ability at its peak, page at 1600x900, all four films, title → page → siege → title.
Next: tests/heroes.mjs (PASS/FAIL per item), soldiers beside the hero, edge cases (pause, page, dawn, game over, death during control),
balance over nights 1–5, page at 1280x720 and 2560x1080, night look, trimming models to 45k triangles, cost per step.
Known problems: ragged pale triangles at the archmage's hem; skill tree needs a little scrolling at 900 px height.
For tests: `ff` moves only the simulation, use game.simulate(1/30) in a loop to move the camera too. Films do not play while the game is stepped by
tools (`game.hero.intro.always = true` forces them). Heroes other than the Warlord are locked until progress opens them.
