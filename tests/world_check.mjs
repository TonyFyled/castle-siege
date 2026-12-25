// functional checks of the world API. node tools/run.mjs --own world --script tests/world_check.mjs
export default async ({ page, log }) => {
  const r = await page.evaluate(() => {
    const game = window.__game, w = game.world, out = {}, fail = [], ok = (c, m) => { if (!c) fail.push(m); };
    for (const k of ['heightAt', 'normalAt', 'raycastGround', 'isInsideCastle', 'canBuildAt', 'setPhase', 'update', 'reset', 'postInit']) ok(typeof w[k] === 'function', `missing ${k}()`);
    for (const k of ['walls', 'castleTowers', 'obstacles', 'stairs', 'fires', 'oilPoints', 'campPoints']) ok(Array.isArray(w[k]), `missing ${k}[]`);
    ok(w.walls.length === 24, 'walls'); ok(w.gate.doors.length === 2 && w.gate.portcullis, 'gate'); ok(w.keep.chunks.length > 10 && w.keep.chunks.every((c) => c.mesh), 'keep chunks');
    for (const s of w.walls) for (const c of s.chunks) if (c.indexStart + c.indexCount > s.mesh.geometry.index.count) { fail.push('chunk range ' + s.id); break; }
    ok(Math.abs(w.heightAt(0, 0) - 12) < 0.01, 'plateau height'); const p = w.sun.position.clone(), ray = { origin: p.clone().set(20, 60, 90), direction: p.clone().set(-0.1, -0.7, -0.5).normalize() }, hit = w.raycastGround(ray, p.clone()); ok(hit && Math.abs(hit.y - w.heightAt(hit.x, hit.z)) < 0.05, 'raycast');
    for (const [x, z] of [[14, 18], [-14, 16], [12, 56]]) ok(w.canBuildAt(x, z, 2.4).ok, `spot ${x},${z}: ${w.canBuildAt(x, z, 2.4).reason}`); ok(!w.canBuildAt(0, 20, 2.4).ok, 'gate road must be blocked'); ok(!w.canBuildAt(0, -13, 2.4).ok, 'keep must be blocked');
    for (const f of w.fires) ok(isFinite(f.position.x) && f.position.y > w.heightAt(f.position.x, f.position.z), 'fire height');
    const lights = () => { let n = 0; game.scene.traverse((o) => { if (o.isLight) n++; }); return n; }, L0 = lights();
    // CPU time of update with a travelling camera, and with a still one
    const c = game.camera, p0 = c.position.clone(), q0 = c.quaternion.clone(); let t = performance.now(); for (let i = 0; i < 300; i++) { c.position.x = p0.x + i * 0.3; c.updateMatrixWorld(); w.update(1 / 60); } out.updateMovingMs = +((performance.now() - t) / 300).toFixed(3); t = performance.now(); for (let i = 0; i < 300; i++) w.update(1 / 60); out.updateStillMs = +((performance.now() - t) / 300).toFixed(3); c.position.copy(p0); c.quaternion.copy(q0);
    w.setPhase('night'); for (let i = 0; i < 480; i++) w.update(1 / 60); ok(w.env.night === 1, 'night after 8 s'); out.nightSun = w.sun.intensity; w.env.darken = 1; w.update(1 / 60); out.darkSun = w.sun.intensity; ok(out.darkSun < out.nightSun, 'darken'); w.env.darken = 0; w.env.lightning = 1; w.update(1 / 60); ok(w.sun.intensity > out.nightSun, 'lightning');
    w.reset(); w.update(1 / 60); ok(w.env.night === 0 && w.env.darken === 0 && w.env.lightning === 0, 'reset'); out.daySun = w.sun.intensity; ok(lights() === L0, 'light count changed'); out.lights = L0; out.fires = w.fires.length; out.trees = w.nature.trees; return { out, fail };
  });
  log(JSON.stringify(r)); if (r.fail.length) throw new Error('world checks failed: ' + r.fail.join('; '));
};
