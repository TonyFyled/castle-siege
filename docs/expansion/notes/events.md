# Events and weather: state of the work
Folders: `src/events/`, `src/world/`. Tests: `tests/events.mjs` (PART=weather|kingdom|army|rules), `tests/world_weather.mjs` (pictures), `tests/world_base.mjs` (clear-weather reference).

## Done
- World weather layer: `world.env.weather.set/clear/flashAt`, sky, air (rain, snow, fog), wet and snowy surfaces, tracks. At most 2 draw calls.
- Event frame: catalogue `book.js`, plan per night from the run seed, limits by difficulty, cooldowns, clashes, countdown, end, reset.
- All 14 events with real numbers and both ways through (with a real army, and with nobody recruited).
- Interface: chips, cards, chronicle (O), guide, lessons, forecast, accuse tag.

## Next
- Look at every event in pictures, tune; QA parts build walls camera.

## Known problems
- Raiders attack wagons only with the enemy version that knows the status `taunt`.
