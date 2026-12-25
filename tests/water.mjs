// river gallery: node tools/run.mjs --own fx --script tests/water.mjs --size 960x540   (WATER=bank,mid,... NIGHT=0,1 to narrow it down)
const CAMS = { wade: [-137.5, -1.5, -63, -150, -3.8, -46], moon: [-200, 16, -28, -174, -4, 4], shore: [-137, 0.6, -57, -141, -3.4, -61.5], shoal: [-152, 3, -38, -158, -3.4, -33], bank: [-128, 1.2, -62, -152, -3.6, -44], down: [-160, -1.2, -52, -176, -3.4, 10], mid: [-95, 22, -30, -165, -4, -20], play: [78, 62, 108, 0, 10, 18], west: [-60, 45, 60, -170, 0, -30], sun: [-120, 14, -60, -178, -3, 0], top: [-140, 60, -40, -160, -3, -42], south: [-150, 70, 150, -230, -3, 250], north: [-10, 60, -100, 20, -3, -260] };
export default async ({ ev, ff, cam, shot, night, log }) => {
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame()`); await ff(1);
  log(JSON.stringify(await ev(`const w=game.fx.water; return { tris: w.mesh?.geometry.index.count/3, ...w.river }`)));
  const pick = (process.env.WATER || Object.keys(CAMS).join(',')).split(','), nights = (process.env.NIGHT || '0').split(',').map(Number);
  for (const n of nights) { await night(n); await ff(0.5); await night(n); for (const c of pick) { await cam(CAMS[c]); await ev('game.simulate(0.05)'); await cam(CAMS[c]); await shot(`shots/water/${c}${n ? '-n' + n : ''}.png`); } }
};
