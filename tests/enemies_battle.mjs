// one lane battle, numbers every few seconds. env: TYPE, N, LANE, T, SHOT
export default async ({ ev, ff, cam, shot, log }) => {
  const E = process.env, T = +(E.T || 90), step = +(E.DT || 10); await ev(`game.state.startGame && game.state.startGame(); for (const s of ${JSON.stringify((E.SPAWN || 'infantry:12:center').split(',').map((s) => s.split(':')))}) game.enemies.spawnGroup(s[0], +s[1], s[2], { level: 0 });`);
  for (let t = 0; t < T; t += step) {
    await ff(step); const r = await ev(`const E=game.enemies,L=E.list,c={};let bad=0,worst='';for(const u of L){c[u.type+':'+u.state]=(c[u.type+':'+u.state]||0)+1;if(!u.route&&!u.air){const s=E.nav.insideSolid(u.position.x,u.position.z,0.05);if(s){bad++;worst=u.type+' '+u.position.x.toFixed(1)+','+u.position.z.toFixed(1)+' '+JSON.stringify(s).slice(0,80);}}}
      const a=L[0];return {t:game.time.toFixed(0),n:L.length,c,bad,worst,first:a&&[a.position.x,a.position.y,a.position.z].map(v=>+v.toFixed(1)),gate:Math.round(game.world.gate.hp),walls:game.world.walls.filter(w=>w.breached).map(w=>w.index),lowest:Math.round(Math.min(...game.world.walls.map(w=>w.hp))),keep:Math.round(game.world.keep.hp),lad:E.ladders.list.map(l=>l.state+l.seg+':'+l.climbers.length),ms:+E.stats.stepMs.toFixed(2),dr:+E.stats.drawMs.toFixed(2),corpses:E.stage.corpses.length}`); log(JSON.stringify(r));
    if (E.SHOT && E.AT && +E.AT === t + step) { const c = E.CAM.split(',').map(Number); await cam(c); log(JSON.stringify(await shot(E.SHOT))); }
  }
};
