// triangle / draw breakdown and buildable spots. node tools/run.mjs --own world --script tests/world_tris.mjs
export default async ({ page }) => {
  const r = await page.evaluate(() => {
    const game = window.game || window.__game, o = {}; let main = 0, sh = 0;
    game.scene.traverse((m) => { if (!m.isMesh || !m.visible) return; const g = m.geometry; let n = (g.index ? g.index.count : g.attributes.position.count) / 3; n *= m.isInstancedMesh ? m.count : g.isInstancedBufferGeometry ? g.instanceCount : 1; const k = (m.name || m.material.name || '?').replace(/[0-9]+/g, '#'), e = o[k] || (o[k] = [0, 0, 0]); e[0]++; e[1] += n / 1000; main += n; if (m.castShadow) { e[2] += n / 1000; sh += n; } });
    const w = game.world, spots = []; for (let z = -44; z <= 30; z += 1) for (let x = -46; x <= 46; x += 1) if (w.isInsideCastle(x, z) && w.canBuildAt(x, z, 3.5).ok && spots.every((s) => Math.hypot(s[0] - x, s[1] - z) >= 7)) spots.push([x, z]);
    return { main, sh, list: Object.entries(o).filter((e) => e[1][1] > 1).sort((a, b) => b[1][1] - a[1][1]).map(([k, e]) => `${k} x${e[0]} ${e[1].toFixed(1)}k shadow ${e[2].toFixed(1)}k`), spots, named: [[14, 18], [-14, 16], [12, 56]].map(([x, z]) => w.canBuildAt(x, z, 3.5).ok), stairs: w.obstacles.filter((q) => q.stair).map((q) => [q.x, q.z, q.hw, q.hd, q.yaw].map((v) => +v.toFixed(1))) };
  });
  console.log(JSON.stringify(r, null, 1));
};
