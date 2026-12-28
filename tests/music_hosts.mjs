// The score per invading host, recorded offline without the battle: levels stay in range, nothing clips, every host sounds measurably different, the boss lifts the score, dawn clears it.
// node tools/run.mjs --own fx --quality low --size 480x270 --script tests/music_hosts.mjs
export default async ({ page, ev, ff, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'PASS ' : 'FAIL ') + n + (x === undefined ? '' : ' — ' + JSON.stringify(x))); };
  await page.waitForFunction(() => window.__game.audio.stats().worker !== 'busy', null, { timeout: 90000 });
  await ev(`game.state.startGame()`); await ff(0.2); await ev(`game.waves.startNextWave()`); await ff(5);
  await page.evaluate(() => { window.AudioContext = class { constructor() { return (window.__oc = new OfflineAudioContext(2, 44100 * 60, 44100)); } }; });
  await ev(`game.audio.unlock(); game.audio.setVolume('ambience',0); game.audio.setVolume('effects',0); game.audio.setVolume('music',0.8)`);
  const r = await page.evaluate(`(async()=>{const game=window.__game,oc=window.__oc,A=game.audio,E=game.EV||{},emit=(n,d)=>game.bus.emit(n,d);
    const seg=[null,'iron','undead','orc','infernal'],act=seg.map((id,i)=>[i*10,()=>emit('faction:invasion-started',{faction:id?{id}:null,wave:6})]);act.push([50,()=>emit('faction:boss-spawned',{enemy:null,faction:null})]);const dt=1/30;let k=0,info=[];
    const tick=()=>{const t=k*dt;while(act.length&&act[0][0]<=t)act.shift()[1]();A.setMusicIntensity(t>50?0.2:0.75);A.update(dt,dt);if(k%300===150)info.push([t,A.stats().score,A.stats().bossScore,A.stats().intensity]);k++;};
    const Q=128/44100,plan=()=>{const t=Math.ceil(k*dt/Q)*Q+Q;if(t<59.8)oc.suspend(t).then(()=>{tick();plan();oc.resume();});};tick();plan();const b=await oc.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1),out=[];
    for(let i=0;i<6;i++){const a=(i*10+3)*44100,z=(i*10+9.8)*44100|0,kk=[120,500,2000].map(f=>1-Math.exp(-6.2832*f/44100));let x=0,y=0,w=0,rms=0,pk=0,nan=0,B=[0,0,0,0];for(let j=a;j<z;j++){const v=(L[j]+R[j])/2;if(!Number.isFinite(v)){nan++;continue;}pk=Math.max(pk,Math.abs(L[j]),Math.abs(R[j]));rms+=v*v;x+=(v-x)*kk[0];y+=(v-y)*kk[1];w+=(v-w)*kk[2];B[0]+=x*x;B[1]+=(y-x)**2;B[2]+=(w-y)**2;B[3]+=(v-w)**2;}const s=B.reduce((p,q)=>p+q,1e-12);out.push({host:seg[i]||(i?'boss':'plain'),rms:+Math.sqrt(rms/(z-a)).toFixed(4),peak:+pk.toFixed(3),nan,bands:B.map(q=>+(q/s*100).toFixed(1))});}
    return {out,info};})()`);
  for (const o of r.out) ok('level ' + o.host, !o.nan && o.peak < 0.99 && o.rms > 0.015 && o.rms < 0.3, o);
  const d = (a, b) => a.bands.reduce((s, v, i) => s + Math.abs(v - b.bands[i]), 0) + Math.abs(a.rms - b.rms) * 300; let min = 1e9; for (let i = 0; i < 5; i++) for (let j = 0; j < i; j++) min = Math.min(min, d(r.out[i], r.out[j])); ok('hosts differ', min > 3, +min.toFixed(1));
  ok('style follows the host', r.info.map((q) => q[1]).join() === ',iron,undead,orc,infernal,infernal' || r.info.slice(1, 5).map((q) => q[1]).join() === 'iron,undead,orc,infernal', r.info); ok('boss holds the score up', r.info.at(-1)[2] && r.info.at(-1)[3] > 0.6, r.info.at(-1));
  await ev(`game.bus.emit('game:day-started',{day:2})`); ok('dawn clears it', await ev(`const s=game.audio.stats(); return !s.score && !s.bossScore`)); log(bad ? bad + ' FAILED' : 'ALL PASS'); if (bad) throw new Error('music');
};
