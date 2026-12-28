// Night light: the default camera, soldiers and raiders on the field, once under a clear sky and once under every weather and dark event. The pictures are measured
// afterwards (mean and median of the lower two thirds, share of the clear night):   python3 tests/world_light.py
//   IDS=rain,storm node tools/run.mjs --own events,world --size 960x540 --quality medium --script tests/world_light.mjs
export default async ({ ev, ff, shot }) => {
  const ids = (process.env.IDS || 'rain,storm,fog,blizzard,bloodmoon,arcanestorm,eclipse').split(',');
  await ev(`game.state.startGame(); game.army.spawnSquad('spear',6,{free:true,pos:{x:3,z:62}}); game.army.spawnSquad('sword',6,{free:true,pos:{x:9,z:70}}); game.waves.wave=4; game.state.set('night'); for(let i=0;i<18;i++){const u=game.enemies.spawn('infantry',{x:-22+(i%6)*2.2,z:78+((i/6)|0)*2.4},{lane:'center'});} return 1`); await ff(9);
  const still = () => ev(`for(const u of game.enemies.getActiveEnemies()){u.hp=u.maxHp;game.enemies.applyStatus(u,'stun',{duration:60})} const c=game.cameraCtl; return [game.camera.position.x,game.camera.position.y,game.camera.position.z].map(Math.round)`);
  console.log('camera', JSON.stringify(await still())); await ff(0.5); if (!process.env.SKIP) await shot('shots/events/l_clear.png');
  for (const id of ids) { await ev(`game.events.trigger('${id}',{force:true,quiet:true}); const e=game.events.get('${id}'); if(e.data){e.data.next=999;e.data.flick=999} return 1`); await still(); await ff(4); await shot(`shots/events/l_${id}.png`); await ev(`game.events.end('${id}'); game.world.env.weather.reset(); game.post.mood('event:${id}',null,.01); game.world.env.target=1; game.world.env.night=1; return 1`); await ff(1); }
};
