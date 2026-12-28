export default async ({ ev, ff, cam, shot, log }) => {
  await ev(`game.state.startGame(); game.ui && document.body.classList.add('noui');`); await ff(1);
  const V = { strategic: [78,62,108,0,10,18], wall: [15,25,43,-2,9,95], sky: [20,24,46,38,60,100], sun: [44,24,40,-26,66,80], ward: [16,15.2,30,-6,15,-8] };
  const list = (process.env.LIST || 'rain,fog,blizzard').split(','), when = (process.env.WHEN || '0,1').split(',').map(Number), views = (process.env.VIEWS || 'strategic,wall').split(',');
  const S = { rain: { over: .9, gloom: .3, rain: .8, gust: .45 }, storm: { over: 1, gloom: .85, rain: 1, gust: 1, storm: 1 }, fog: { over: .55, gloom: .1, fog: 1 }, blizzard: { over: 1, gloom: .55, snow: 1, gust: 1 }, blood: { blood: 1 }, arcane: { arcane: 1, gust: .4 }, eclipse: { eclipse: 1 } };
  for (const w of list) for (const n of when) { await ev(`const W=game.world.env.weather; W.reset(); W.set('t', ${JSON.stringify(S[w])}, .05); game.world.env.target=${n}; game.world.env.night=${n}; W.update(1); W.now.wet=W.now.rain; W.now.pools=W.now.rain; W.now.cover=W.now.snow;`); await ff(1.2); for (const v of views) { await cam(V[v]); await shot(`shots/events/w_${w}_${n ? 'night' : 'day'}_${v}.png`); } log(w, n, await ev(`return JSON.stringify([game.renderer.info.render.calls, game.world.air.drawCalls])`)); }
};
