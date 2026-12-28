# Progress (src/progress) — notes

## Done and published
- save.js: one key `cs_kingdom`, checked field by field, backup, migration, letters (export/import), several tabs, full or missing store.
- kingdom.js: renown, research, charters (unlocks), relics, equipment, deeds, oaths, difficulty, run recap. powers.js: what named pieces do. heraldry.js: banner colours.
- ui/: realm (K: tree, charters, deeds, chronicle, archive), armoury (I: equipment, relics), cards, unveiling, recap, `difficultyPicker()`, `loadoutStrip(hero)`, `unlockButton(kind, id)`.
- Study costs from level 3 on were raised by 30 % after the income simulation: whole tree 11,785 renown.
- The army of the first night pays no "first met" renown, so night 1 stays near 25–30.

## Tests (all `node tools/run.mjs --own progress --quality low --script …`)
- progress.mjs: every research, relic and item id applied, measured, removed; caps; drop odds.
- progress-live.mjs: military studies on real soldiers, the Warlord's items and all relics on the real hero.
- progress-run.mjs: four real nights, lost and abandoned sieges, gifts, difficulties, named powers.
- progress-world.mjs: five nights with real armies, forced events and the Iron General.
- progress-save.mjs: PART=1 reloads, damage, versions; PART=2 letters, reset, two tabs, full and missing store.
- progress-ui.mjs: keys, clicks, buying, wearing, borrowed pieces (SFX=_x names the shots).
- progress-pace.mjs: income over many sieges with a modelled player; prints, does not judge.

## Not covered
- Items of Archmage, Ranger and Paladin on their own bodies; lords other than the Iron General; the eclipse and the twelfth night (Phoenix Feather).
- Banner recolouring was not looked at. Sounds were not heard. No frame times were taken.
