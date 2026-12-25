export default async ({ ev, ff, log }) => {
  await ev(`game.state.startGame(); window.T=game.defense.place('archer',{x:-10,z:58},0);`); await ff(2.2);
  const r = await ev(`const V=game.world.keep.position.constructor, D=game.defense, W=game.world; const shootAt=(x,y,z,fx,fy,fz)=>{ const o=new V(fx,fy,fz), d=new V(x,y,z).sub(o).normalize(); const e=D.pick({origin:o,direction:d,intersectBox:null}); return e?(e.id||e.type):null; };
    const w=W.walls[4], n=w.def.normal; return { gate:shootAt(0,15,38,0,22,70), wall:shootAt(w.def.x,17,w.def.z,w.def.x+n.x*30,24,w.def.z+n.z*30), wallId:w.id, tower:shootAt(-10,T.position.y+5,58,-10,T.position.y+14,85), keep:shootAt(0,30,-13,0,60,30), ground:shootAt(40,W.heightAt(40,95),95,40,40,130), sky:shootAt(0,200,0,0,30,90) };`);
  log(JSON.stringify(r)); if (r.gate !== 'gate' || r.wall !== r.wallId || r.tower !== 'archer' || r.keep !== 'keep' || r.ground !== null || r.sky !== null) throw new Error('pick regression ' + JSON.stringify(r));
};
