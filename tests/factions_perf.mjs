// A full field: 120 and more units of each army on screen. CPU per simulated step and per drawn frame, draw calls and triangles that the army adds (with its shadows).
export default async ({ ev, ff, cam, night, log }) => {
  for (const n of (process.env.NIGHTS || '5,10,15,20,25').split(',').map(Number)) {
    await ev(`game.state.restart(); game.state.startGame(); game.world.keep.maxHp=game.world.keep.hp=1e6; game.world.gate.maxHp=game.world.gate.hp=1e6; game.waves.wave=${n - 1}; game.waves.startNextWave(); return 1`); let alive = 0; for (let i = 0; i < 14; i++) { await ff(6); alive = await ev('return game.enemies.list.length'); if (alive >= 112) break; }
    await cam([30, 46, 20, 0, 6, 92]); const r = await ev(`const E=game.enemies, R=game.renderer, L=Object.values(E.stage.roster).map((k)=>k.crowd.mesh);
      const cost=()=>{ game.renderFrame(0); return [R.info.render.calls,R.info.render.triangles]; };
      let t=performance.now(); for(let i=0;i<120;i++) E.fixedUpdate(1/60); const step=(performance.now()-t)/120; t=performance.now(); for(let i=0;i<30;i++) E.update(1/60,1/60); const draw=(performance.now()-t)/30;
      t=performance.now(); for(let i=0;i<120;i++) game.factions.fixedUpdate(1/60); const fac=(performance.now()-t)/120; cost(); const a=cost(), par=L.map((m)=>m.parent); L.forEach((m)=>m.parent&&m.parent.remove(m)); const b=cost(); L.forEach((m,i)=>par[i]&&par[i].add(m)); const looks=new Set(E.stage.actors.map((q)=>q.look.name));
      return {units:E.list.length, bodies:E.stage.actors.length, looks:looks.size, stepMs:+step.toFixed(2), drawMs:+draw.toFixed(2), factionsMs:+fac.toFixed(3), scene:a, army:[a[0]-b[0], a[1]-b[1]]};`); log(`night ${n}`, JSON.stringify(r));
  }
};
