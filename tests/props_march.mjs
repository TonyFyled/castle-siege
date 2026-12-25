// Spawns a group on every lane, checks that nobody starts inside a prop and that all march on; then repeats full resets.
// node tools/run.mjs --own props --script tests/props_march.mjs --size 320x180 --quality low
export default async ({ ev, ff, log }) => {
  await ev(`game.state.startGame()`); await ff(0.2);
  const Q = `const P=game.world.obstacles.filter(o=>o.prop),ins=(x,z)=>P.some(o=>{const dx=x-o.x,dz=z-o.z; if(o.type==='circle') return Math.hypot(dx,dz)<o.r; const c=Math.cos(o.yaw),s=Math.sin(o.yaw); return Math.abs(dx*c-dz*s)<o.hw&&Math.abs(dx*s+dz*c)<o.hd;}); const T=window.__t; `;
  log('spawn', JSON.stringify(await ev(`window.__t={}; for(const l of ['center','left','right','farLeft','farRight']) window.__t[l]=(game.enemies.spawnGroup('infantry',14,l)||[]).map(u=>({u,x:u.position.x,z:u.position.z})); ${Q} return Object.fromEntries(Object.entries(T).map(([k,v])=>[k,{n:v.length,inside:v.filter(e=>ins(e.x,e.z)).length}]));`)));
  await ff(14); log('after 14 s', JSON.stringify(await ev(`${Q} return Object.fromEntries(Object.entries(T).map(([k,v])=>[k,{minMoved:+Math.min(...v.map(e=>Math.hypot(e.u.position.x-e.x,e.u.position.z-e.z))).toFixed(1),inside:v.filter(e=>e.u.alive&&ins(e.u.position.x,e.u.position.z)).length}]));`)));
  log('reset', JSON.stringify(await ev(`const c=()=>[game.world.obstacles.length,game.world.fires.length,game.world.campPoints.length,game.props.meshes.length,game.scene.children.filter(o=>game.props.meshes.includes(o)).length]; const a=c(); for(let i=0;i<3;i++) (game.reset||game.state.reset).call(game.reset?game:game.state); return {fn:!!game.reset,a,b:c()};`)));
};
