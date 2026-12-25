import { setup } from './qa-lib.mjs';
// The player's own camera, at its closest and flattest, must stay above water and ground along the whole reachable river and around the castle.
export default async (api) => {
  const { ev, ff } = api; const { ok, done } = await setup(api, 'camera'); await ev(`game.state.startGame()`); await ff(1); await ev(`game.cameraCtl.setMode&&game.cameraCtl.mode!=='strategic'&&game.cameraCtl.setMode('strategic')`);
  const pts = await ev(`const r=${JSON.stringify([[-20, -165], [-55, -142], [-90, -120], [-120, -92], [-150, -65], [-168, -22], [-186, 20], [-197, 70]])}; return r`); let low = 1e9, wet = 0; const seen = [];
  for (const [x, z] of pts) { await ev(`game.cameraCtl.focus({x:${x},y:0,z:${z}},13)`); await ff(1.6);
    // flatten the view as far as a right-button drag allows
    await ev(`const c=document.querySelector('canvas'),o=(t,x,y,b)=>c.dispatchEvent(new PointerEvent(t,{clientX:x,clientY:y,button:b,buttons:b===2?2:0,pointerId:1,pointerType:'mouse',bubbles:true})); o('pointerdown',300,200,2); for(let i=1;i<=12;i++) window.dispatchEvent(new PointerEvent('pointermove',{clientX:300,clientY:200-i*25,button:-1,buttons:2,pointerId:1,pointerType:'mouse',bubbles:true})); window.dispatchEvent(new PointerEvent('pointerup',{clientX:300,clientY:-100,button:2,buttons:0,pointerId:1,pointerType:'mouse',bubbles:true}));`); await ff(1.6);
    const r = await ev(`const p=game.camera.position; return [p.x,p.y,p.z,game.world.heightAt(p.x,p.z)]`); const over = r[3] < -3.4, h = r[1] - Math.max(r[3], -3.4); if (over) wet++; low = Math.min(low, h); seen.push(`${h.toFixed(1)}${over ? 'w' : ''}`); }
  ok('22b', 'Camera stays above the river and the ground', low > 0.8 && wet > 0, `lowest clearance ${low.toFixed(2)} m, ${wet} of ${pts.length} views over water [${seen.join(' ')}]`); await done();
};
