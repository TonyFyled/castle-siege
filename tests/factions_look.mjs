// Portraits of faction bodies. env: LOOKS="legionary:2,…"  SHOTS="name|camera|night|mode;…"  camera x,y,z,tx,ty,tz relative to the parade ground (0,h,104)
//   mode: rest walk guard clip:<name>:<t>   GAP metres between bodies   YAW degrees (0 = facing the camera at +Z)
import fs from 'fs';
export default async ({ page, ev, cam, shot, night, log }) => {
  const E = process.env, looks = (E.LOOKS || 'legionary').split(',').map((s) => { const [k, n] = s.split(':'); return [k, +n || 1]; }), gap = +(E.GAP || 2.4), Z = +(E.Z || 104), yaw = +(E.YAW || 0);
  fs.mkdirSync('shots/factions', { recursive: true });
  await ev('game.state.startGame()'); await page.addStyleTag({ content: 'body > *:not(canvas):not(:has(canvas)){visibility:hidden !important} #ui,#hud,.hud,.menu{visibility:hidden !important}' });
  const info = await page.evaluate(({ looks, gap, Z, yaw }) => {
    const G = window.__game, S = G.enemies.stage, out = {}; G.ui && G.ui.setVisible && G.ui.setVisible(false); window.P = []; let n = 0; for (const [, c] of looks) n += c; let i = 0; const t0 = performance.now();
    for (const [k, c] of looks) for (let j = 0; j < c; j++) { const t = performance.now(); if (!S.roster[k]) G.enemies.need(k); if (!out[k]) out[k] = [S.roster[k].tris, Math.round(performance.now() - t)]; const A = S.spawn(k); A.x = (i - (n - 1) / 2) * gap; A.z = Z; A.y = G.world.heightAt(A.x, A.z); A.yaw = (yaw * Math.PI) / 180; const d = [[0.098, 0.0062, 0.0075], [0.03, 0.04, 0.04], [0.2, 0.105, 0.035], [0.09, 0.016, 0.01]][+(window.DYE || 0)]; A.look.crowd.setTint(A.slot, d[0], d[1], d[2], 0.13 + 0.17 * j); A.a.seed = 0.3; window.P.push(A); i++; }
    G.world.env.shadowFocus?.(0, G.world.heightAt(0, Z), Z, 24); return out;
  }, { looks, gap, Z, yaw }); log('tris / build ms', JSON.stringify(info));
  const h0 = await ev(`return game.world.heightAt(0,${Z})`);
  for (const s of (E.SHOTS || 'front|0,2,9,0,1.2,0|0.1|rest').split(';')) {
    const [name, c, nt, mode = 'rest', yw] = s.split('|'), v = c.split(',').map(Number); await night(+(nt ?? 0.1)); await cam([v[0], v[1] + h0, v[2] + Z, v[3], v[4] + h0, v[5] + Z]);
    await page.evaluate(({ mode, yw }) => { const G = window.__game, dt = 1 / 60, [m, clip, t] = mode.split(':'), N = m === 'walk' ? 50 + Math.round(12 * (+clip || 0)) : 60; for (let f = 0; f < N; f++) { for (const A of window.P) { if (yw !== undefined && yw !== '') A.yaw = (+yw * Math.PI) / 180; A.guard = m === 'guard' || m === 'clip' ? 1 : 0; const a = A.a; if (window.SET) window.SET(A, a); if (m === 'walk') { const sp = 2.6; A.x += Math.sin(A.yaw) * sp * dt; A.z += Math.cos(A.yaw) * sp * dt; A.wz = (A.wz || 0) + sp * dt; A.y = G.world.heightAt(A.x, A.z); } if (m === 'clip') { a.clip = clip; a.ct = Math.min(+t, f / 45); } else a.clip = null; } G.enemies.stage.update(dt); } }, { mode, yw });
    if (mode.startsWith('walk')) await page.evaluate(() => { const A = window.P; const G = window.__game; for (const q of A) { q.x -= Math.sin(q.yaw) * q.wz; q.z -= Math.cos(q.yaw) * q.wz; q.px = q.x; q.pz = q.z; q.wz = 0; q.y = G.world.heightAt(q.x, q.z); } G.enemies.stage.update(0); });
    await shot(`shots/factions/${name}.png`);
  }
  log(JSON.stringify(await ev('const r=game.renderer.info.render;return {calls:r.calls,tris:r.triangles}')));
};
