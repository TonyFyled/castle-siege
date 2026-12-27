// ============================================================================
// JOBS — heavy one-off work (building a faction's models, baking poses) cut into slices so no frame stalls.
//   const job = game.jobs.add('faction:undead', function* () { buildSkeleton(); yield; buildKnight(); yield; … });   // yield wherever a slice may end
//   job.done · job.then(fn) · game.jobs.flush('faction:undead')  finishes it now (when the player got there first)
// Runs a few milliseconds per frame in list order; more while the title screen, a page or a film hides the cost.
// ============================================================================
export class Jobs {
  constructor(game) { this.game = game; this.list = []; this.known = new Map(); }
  add(name, gen, { front = false } = {}) {
    const old = this.known.get(name); if (old) return old; const job = { name, it: gen(), done: false, failed: null, wait: [], then(fn) { if (job.done) fn(); else job.wait.push(fn); return job; } }; this.known.set(name, job); if (front) this.list.unshift(job); else this.list.push(job); return job;
  }
  get(name) { return this.known.get(name) || null; }
  _slice(job) { let r; try { r = job.it.next(); } catch (e) { job.failed = e; console.error(`job ${job.name}:`, e); r = { done: true }; } if (r.done) { job.done = true; const i = this.list.indexOf(job); if (i >= 0) this.list.splice(i, 1); for (const f of job.wait.splice(0)) f(); } }
  flush(name) { const job = this.known.get(name); while (job && !job.done) this._slice(job); return job; }
  flushAll() { while (this.list.length) this._slice(this.list[0]); }
  update() { if (!this.list.length) return; const g = this.game, idle = g.state?.phase === 'menu' || g.ui?.blocking?.() || g.frames < 3, end = performance.now() + (idle ? 14 : 5); do this._slice(this.list[0]); while (this.list.length && performance.now() < end); }
}
