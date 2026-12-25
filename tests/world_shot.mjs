// SH="name:x,y,z,tx,ty,tz[:night];..." node tools/run.mjs --own world --script tests/world_shot.mjs
export default async ({ ev, shot, cam, night, page, log }) => {
  await page.evaluate(() => { const u = document.getElementById('ui'); if (u) u.style.display = 'none'; });
  if (process.env.EV) { const r = await ev(process.env.EV); if (r !== undefined) log(JSON.stringify(r)); }
  let cur = 0; for (const s of process.env.SH.split(';')) { const [n, c, nt = '0'] = s.split(':'); if (+nt !== cur) { cur = +nt; } await cam(c.split(',').map(Number)); await night(cur); await shot(`shots/world/${n}.png`); }
};
