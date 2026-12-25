// Camera tour of the props. Usage: PROPS_VIEWS=hall,chapel node tools/run.mjs --own props --script tests/props_shots.mjs
import { PACK } from './props_probe.mjs';
export const VIEWS = {
  over: [58, 50, 62, 0, 12, -8], hall: [-14, 19, -2, -33, 14.5, -17], chapel: [-10, 18, -22, -21, 15.5, -33], market: [-22, 17, 10, -27, 13.2, -3], stables: [18, 17, -9, 34, 13.6, -18], smithy: [25, 15.5, 1, 36, 13.8, -3.5], store: [18.5, 17.5, -21, 24, 13.6, -30.5], yard: [-10, 17, -30, -20, 13, -16], well: [12, 15, 9, 18, 13.2, 1], back: [2, 22, -24, 0, 12, -34],
  front: [0, 34, 60, 0, 12, 4], cottage: [14, 14, 106, 29, 8, 92], tower: [-10, 14, 90, -24, 9, 74], field: [0, 22, 128, 0, 6, 80], cata: [22, 14, 72, 16.5, 8.5, 63], graves: [-12, 4, 112, -18, 0, 103], cross: [-2, 6.5, 87, -8, 4.6, 80], cart: [18, 4.5, 124, 14, 0.5, 117], cott2: [36, 6, 101, 27, 1.5, 92], slope: [-2, 30, 34, 0, 4, 84], camp: [-24, 30, 138, -36, 0, 184], camp2: [-33, 6.5, 166, -41, 1, 186], camp3: [12, 7, 170, 25, 0, 184], camp4: [-46, 7, 184, -33, 0.5, 181], outpost: [-86, 7, 166, -98, -1, 180], fromcastle: [0, 34, 62, -20, 2, 180], wide: [78, 62, 108, 0, 10, 18],
};
export default async ({ ev, ff, cam, shot, night, log }) => {
  const names = (process.env.PROPS_VIEWS || 'over').split(','), n = +(process.env.PROPS_NIGHT || 0), tag = process.env.PROPS_TAG || (n ? 'n' : 'd');
  await ev(`document.getElementById('ui').style.display='none'; game.state.startGame()`); await ff(0.5); if (n) await night(n);
  log(JSON.stringify(await ev(`return {init:Math.round(game.props.initMs), parts:game.props.meshes.map(m=>[m.name,'view',(m.geometry.userData.view??m.geometry.index.count)/3,'shadow',(m.geometry.userData.cast??0)/3]), tris:Math.round(game.props.meshes.reduce((s,m)=>s+(m.geometry.userData.view??m.geometry.index.count)/3,0)), obstacles:game.world.obstacles.length}`)));
  if (process.env.PROPS_PACK) log('build spots', JSON.stringify(await ev(PACK)));
  for (const v of names) { await cam(VIEWS[v]); if (n) await ev(`game.simulate(0.016)`); await shot(`shots/props/${tag}_${v}.png`); }
};
