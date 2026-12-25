# Castle Siege

A 3D castle defence game that runs in the browser. You build by day and hold the walls by night.

![The castle by day](docs/day.jpg)
![Night six](docs/night.jpg)

The whole game is one HTML file. The stone, trees, soldiers, water, fire and sound are all generated in code, so there are no model, texture or audio files to download. The only outside dependency is Three.js, which loads from a CDN.

## Play

Play it at https://castle-siege-ochre.vercel.app, or open `castle-siege.html` in a desktop browser with an internet connection. You need a mouse and a keyboard.

| Key | Action |
| --- | --- |
| Right drag, scroll, W A S D | Turn, zoom and move the camera |
| 1 to 5 | Archer tower, cannon tower, mage tower, spikes, repair crew |
| C | Castle upgrades |
| Q, E, R | Lightning, frost, meteor |
| T | Boiling oil, once you have bought it |
| N | Sound the horn and start the night |
| L | Show the enemy routes |
| Space | Cinematic camera |
| P | Pause |
| Esc | Cancel or close |

Infantry bring ladders. Dark mages throw fireballs, shield their allies and raise skeletons. Rams go for the gate and catapults go for the walls. An ogre leads every fifth night. When a wall falls, the enemy comes through the gap until a crew closes it.

Quality starts on Auto, which lowers the detail when frames run slow. Pick a level in Settings and it stays there.

## Build

```
npm ci
npm run build        # writes public/index.html, which is what Vercel serves
npm run build:file   # writes castle-siege.html
```

## Test

`npm test` plays the built file in headless Chromium and needs Playwright. The checks measure results, such as wall hit points restored by a crew or damage absorbed by a mage's shield.

## Layout

| Folder | Contents |
| --- | --- |
| `src/core` | Game loop, layout and balance numbers, shared shader code |
| `src/world` | Terrain, castle, trees, sky and lighting |
| `src/props` | Courtyard, battlefield wreckage and enemy camp |
| `src/enemies` | Units, animation, pathfinding and siege engines |
| `src/defense` | Towers, spells, traps, crews and wall damage |
| `src/economy` | Gold, waves, building and the interface |
| `src/fx` | Particles, sound, camera, water and post-processing |

All balance numbers are in `src/core/config.js`.

## Known limits

- Frame rate has not been measured on a real graphics card.
- It has only been tested in Chromium.
- Towers do not repair themselves. You pay to fix them by day.
- Enemies can walk through the broken field fences.
