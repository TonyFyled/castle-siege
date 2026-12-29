# Castle Siege

A 3D castle defence game that runs in the browser. You build by day and hold the walls by night.

![Soldiers before the gate on the first day](docs/day.jpg)
![Night twelve: the Orc Horde in a thunderstorm](docs/night.jpg)

The whole game is one HTML file. The stone, trees, soldiers, water, fire and sound are all generated in code, so there are no model, texture or audio files to download. The way people and animals move comes from an open library of hand-made animations, packed into the same file. The only outside dependency is Three.js, which loads from a CDN.

## Play

Play it at https://castle-siege-ochre.vercel.app, or open `castle-siege.html` in a desktop browser with an internet connection. You need a mouse and a keyboard.

| Key | Action |
| --- | --- |
| Right drag, scroll, W A S D | Turn, zoom and move the camera |
| 1 to 5 | Archer tower, cannon tower, mage tower, spikes, repair crew |
| 6, 7 | Ballista tower and holy beacon, once researched |
| C | Castle upgrades |
| Q, E, R | Lightning, frost, meteor |
| T | Boiling oil, once you have bought it |
| N | Sound the horn and start the night |
| V | Barracks |
| Click, drag a box | Select a squad or several |
| Right click | Give the order that makes sense there: attack, man the wall, repair, stand here |
| U | Next formation |
| G | Take control of your hero, or let go |
| J | Codex of enemies |
| K | Technology tree, unlocks and deeds |
| I | Equipment and relics |
| O | Chronicle of events |
| P, Esc, H | Pause, close, guide |

While you control the hero, W A S D walks, the left button strikes, Q, E and R are the hero's abilities, F is the ultimate and Space dodges.

## What is in it

**Soldiers.** Six classes: swordsmen, spearmen, archers, crossbowmen, knights and engineers. They fight in formation, gain experience, lose their nerve and run when a squad is cut in half. A shield wall halves arrows. A spear wall stops a charge.

**Heroes.** The Warlord, the Archmage, the Ranger and the Paladin. Each has three abilities, an ultimate and a skill tree. They fight on their own until you press G and take over.

**Four enemy armies.** The Iron Legion holds its ranks and breaks walls with powder. The Undead stand up again unless holy light burns them. The Orc Horde comes from several sides at once. The Infernal Legion sets your buildings on fire and flies over the walls. Each army marches for five nights and its commander leads the fifth.

**Events.** Fourteen of them, from rain and fog to a Blood Moon. They change the numbers of the fight: rain drowns fire and helps lightning, a blizzard slows the enemy and feeds your frost.

**A kingdom that remembers.** Every night you survive earns renown, even when the castle falls. Renown buys levels in a technology tree of 33 studies and opens the other heroes. Commanders drop relics. Equipment changes how a hero looks and fights. Progress is saved in your browser. The siege itself is saved too: at every dawn and after every change you make by day. Close the tab and "Continue the siege" waits on the title screen with your towers, damage, soldiers, hero and gold. A night that is cut short is fought again.

Infantry bring ladders. Rams go for the gate. When a wall falls, the enemy comes through the gap until a crew closes it.

Quality starts on Auto, which lowers the detail when frames run slow. Pick a level in Settings and it stays there.

## Build

```
npm ci
npm run build        # writes public/index.html, which is what Vercel serves
npm run build:file   # writes castle-siege.html
```

## Test

`npm test` plays the built file in headless Chromium and needs Playwright. The checks measure results, such as wall hit points restored by a crew or damage absorbed by a mage's shield. The `tests/exp-*.mjs` files cover the soldiers, heroes, armies, events and progression. `tests/exp-campaign.mjs` plays a whole siege with a scripted player and prints how each night went.

## Layout

| Folder | Contents |
| --- | --- |
| `src/core` | Game loop, layout and balance numbers, shared shader code |
| `src/world` | Terrain, castle, trees, sky and lighting |
| `src/props` | Courtyard, battlefield wreckage and enemy camp |
| `src/enemies` | How enemies move, fight, climb and die |
| `src/factions` | The four armies, their commanders, the codex and what marches each night |
| `src/army` | Your soldiers: recruiting, orders, formations, morale |
| `src/heroes` | The four heroes, their abilities, skill trees and page |
| `src/events` | Weather, magical nights, caravans and other visitors |
| `src/progress` | Renown, technology, relics, equipment, saving |
| `src/defense` | Towers, spells, traps, crews and wall damage |
| `src/economy` | Gold, building and the interface |
| `src/fx` | Particles, sound, camera, water and post-processing |

Balance numbers for towers and gold are in `src/core/config.js`. The strength of each night is in `src/factions/wavebook.js`.

## Movement

Every soldier, hero, villager, horse and beast has its own skeleton. Walks, runs, sword cuts, falls and gallops are hand-made animations from [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app). `tools/motion` turns them into `src/core/motion-data.js`: where the hips, feet and hands go in each frame. The game fits that to the build of the body, its weapon, its speed and the ground under it, and a foot that stands stays where it is.

To bake them again, download the Mesh2Motion animations and run `node tools/motion/bake.mjs <its folder static/assets/human/animations>`.

## Credits

The animations come from Mesh2Motion, whose assets are released under CC0. Three.js is MIT licensed.

## Known limits

- Frame rate has not been measured on a real graphics card.
- It has only been tested in Chromium.
- Towers do not repair themselves. You pay to fix them by day, or send engineers.
- Enemies can walk through the broken field fences.
