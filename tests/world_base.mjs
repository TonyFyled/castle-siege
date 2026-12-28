// Clear-weather reference pictures: node tools/run.mjs --own events,world --script tests/world_base.mjs   (BASE=name of the set)
export const VIEWS = { strategic: [78, 62, 108, 0, 10, 18], wall: [7, 24.5, 31, -3, 6, 90], ward: [16, 15.2, 30, -6, 15, -8] };
export default async ({ ev, ff, shot, cam }) => {
  const set = process.env.BASE || 'base'; await ev(`game.state.startGame()`); await ff(1);
  for (const [n, t] of [[0, 'day'], [1, 'night']]) { await ev(`const e=game.world.env; e.target=${n}; e.night=${n}`); await ff(1.5); for (const v in VIEWS) { await cam(VIEWS[v]); await shot(`shots/events/${set}_${t}_${v}.png`); } }
};
