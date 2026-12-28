# Events and weather: state of the work
Folders: `src/events/`, `src/world/`. Tests: `tests/events.mjs` (PART=weather|kingdom|army|rules), `tests/events-run.mjs` (ten nights, nothing forced),
`tests/world_weather.mjs` (pictures), `tests/world_base.mjs` (clear-weather reference), `tests/world_light.mjs` + `.py` (night brightness).

## Done
- World weather layer: `world.env.weather.set/clear/flashAt`; sky, air (rain, snow, fog), wet and snowy surfaces, tracks. At most 2 draw calls.
- Event frame: catalogue, plan per night from the run seed, limits by difficulty, cooldowns, clashes, countdown, end, reset. All 14 events with real numbers.
- Interface: chips, cards, chronicle (O), guide, lessons, forecast, accuse tag; seen at 1600x900, 1280x720, 2560x1080.
- Raiders attack caravan and carters (status `taunt`); carters drop half the load and run, a squad fights and brings 40 % more.
- Rain streaks near the lens capped at about 2 px; splashes half the size, soft, gone beyond 38 m; fog without hatching, thinner by day.

## Night brightness (0..255 as displayed, lower two thirds, no interface, medium, at the peak of each weather: soaked ground, full puddles, lying snow)
Mean / median as share of a clear night. Rule: never below 85 %.

| | default camera | open field | toward the camp |
|---|---|---|---|
| clear night | 47.8 / 39.5 | 37.2 / 36.7 | 46.0 / 46.0 |
| rain | 98 / 98 % | 100 / 99 % | 104 / 104 % |
| storm | 96 / 95 % | 96 / 96 % | 103 / 105 % |
| fog | 110 / 116 % | 121 / 125 % | 126 / 129 % |
| blizzard, snow lying | 222 / 272 % | 308 / 318 % | 262 / 272 % |
| blood moon | 103 / 104 % | 101 / 102 % | 104 / 106 % |
| arcane storm | 114 / 118 % | 112 / 113 % | 114 / 116 % |
| eclipse | 110 / 122 % | 112 / 114 % | 107 / 109 % |

## Known problems
- River has no rain rings or ice (src/fx/water.js); dust motes still drift in rain and snow (src/fx/ambient.js). Both read SHARED.uRain / uSnow easily.
- Frame time on a real graphics card is not measured, only draw calls and CPU time.
