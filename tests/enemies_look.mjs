// SPAWN=.. SHOTS="t|name|x,y,z,tx,ty,tz|night;..."  cam relative to unit k when starting with @k
export default async ({ ev, ff, cam, shot, night, log }) => {
  const E = process.env; await ev(`game.state.startGame && game.state.startGame(); ${E.PRE || ''}; for (const s of ${JSON.stringify((E.SPAWN || '').split(',').filter(Boolean).map((s) => s.split(':')))}) game.enemies.spawnGroup(s[0], +s[1], s[2], { level: 0 });`);
  let t = 0; for (const s of E.SHOTS.split(';')) { let [at, name, c, n] = s.split('|'); if (+at > t) { await ff(+at - t); t = +at; } if (n !== undefined) await night(+n); if (E.DO) await ev(E.DO); if (c[0] === '@') { const [k, ...r] = c.slice(1).split(','); const p = await ev(`const u=game.enemies.list[${+k}]||{position:{x:0,y:12,z:50}};return [u.position.x,u.position.y,u.position.z]`); c = r.map(Number).map((v, i) => v + p[i % 3]); } else c = c.split(',').map(Number); await cam(c); const r = await shot(`shots/enemies/${name}.png`); log(name, JSON.stringify(r)); }
  if (E.END) log(JSON.stringify(await ev(E.END)));
};
