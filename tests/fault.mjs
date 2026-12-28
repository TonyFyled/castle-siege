// One broken system must not freeze the siege: the army fails on purpose, everything else goes on, the fault is reported once.
export default async ({ ev, ff, log }) => {
  await ev(`game.state.startGame(); return 1`); await ff(1);
  const r = await ev(`const real=console.error; let said=0; console.error=(...a)=>{ said++; }; const fu=game.army.fixedUpdate, up=game.army.update; game.army.fixedUpdate=()=>{ throw new Error('on purpose'); }; game.manual=false; const t0=game.time, f0=game.frames; const e=game.enemies.spawn('infantry',{x:0,z:100},{lane:'center'}), z0=e.position.z; for(let i=0;i<120;i++) game.tick(1/60); const o={time:+(game.time-t0).toFixed(2),frames:game.frames-f0,moved:+(z0-e.position.z).toFixed(1),said}; game.manual=true; let loud=false; try { game.simulate(1/60); } catch { loud=true; } game.army.fixedUpdate=fu; console.error=real; game.simulate(1/60); return {...o,loudInTests:loud}`);
  const ok = r.time > 1.9 && r.frames === 120 && r.moved > 1 && r.said === 1 && r.loudInTests; log((ok ? 'PASS ' : 'FAIL ') + JSON.stringify(r)); if (!ok) throw new Error('fault stops the game');
};
