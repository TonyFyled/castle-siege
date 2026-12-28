// Every sound of the game is synthesised, all its takes: one invalid sample would kill the mixer for the rest of the siege
export default async ({ ev, log }) => {
  const r = await ev(`const A = game.audio, bad = [], quiet = []; let n = 0, takes = 0; for (const name of [...A.names, 'wind', 'crickets', 'river', 'army', 'fire', 'rumble', 'hum', 'drone', 'choir']) { n++; for (let v = 0; v < A.takes(name); v++) { takes++; let d; try { d = A.sample(name, v); } catch (e) { bad.push(name + ': ' + e.message); break; } let m = 0, ok = d.length > 480; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (!(a <= 1.5)) { ok = false; break; } if (a > m) m = a; } if (!ok) bad.push(name + ' take ' + v); else if (m < 0.02) quiet.push(name + ' take ' + v); } } return { n, takes, bad, quiet }`);
  log(`${r.bad.length ? 'FAIL' : 'PASS'}  ${r.n} sounds in ${r.takes} takes have only valid samples${r.bad.length ? '  — ' + r.bad.join(', ') : ''}`); log(`${r.quiet.length ? 'FAIL' : 'PASS'}  none is silent${r.quiet.length ? '  — ' + r.quiet.join(', ') : ''}`);
  log(r.bad.length || r.quiet.length ? 'FAILED' : 'ALL PASSED');
};
