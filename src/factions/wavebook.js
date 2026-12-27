import { ENEMIES } from '@core/config.js';
import { makeRng } from '@core/utils.js';
// ============================================================================
// WAVE BOOK — pure data: composeWave(n, seed) -> { wave, level, boss, plan, hint, groups[{t,lane,type,count,squad,opts}], total, threat, lanes[] }
// Nights 1-5 are authored, later nights are drawn from tactical plans with a growing budget.
// ============================================================================
export const LANE_NAMES = { center: 'Main gate', left: 'South-west wall', right: 'South-east wall', farLeft: 'West wall', farRight: 'East wall' };
export const ENEMY_ORDER = ['infantry', 'archer', 'mage', 'skeleton', 'brute', 'ram', 'catapult', 'ogre'];
export const ENEMY_PLURAL = { infantry: 'Men-at-arms', archer: 'Longbowmen', mage: 'Dark mages', skeleton: 'Risen skeletons', brute: 'Ironclads', ram: 'Battering rams', catapult: 'Catapults', ogre: 'Ogres' };
export const enemyLevel = (n) => Math.max(0, n - 1) * 0.75 + Math.max(0, n - 5) + Math.max(0, n - 9) * 1.5 + Math.max(0, n - 15) ** 2 * 0.5;
// heads grow quickly until night 12, afterwards the host gets tougher rather than larger
export const threatBudget = (n) => 84 * Math.pow(1.17, Math.min(6, Math.max(0, n - 6))) * Math.pow(1.055, Math.max(0, n - 12));

class Plan {
  constructor(n, budget, rng) { this.n = n; this.B = budget; this.rng = rng; this.groups = []; this.sq = 0; this.t0 = 0; }
  // exact count
  add(t, lane, type, count, opts) { if (count > 0) this.groups.push({ t: this.t0 + t, lane, type, count, squad: `n${this.n}s${this.sq}`, opts }); return this; }
  // count from a share of the budget
  buy(t, lane, type, share, min = 1, opts) {
    if (type === 'infantry' && this.n >= 9) {                    // veterans in plate replace levies
      const plate = Math.min(0.5, 0.18 + (this.n - 9) * 0.03);
      this.add(t + 2, lane, 'brute', Math.round((this.B * share * plate) / ENEMIES.brute.threat)); share *= 1 - plate;
    }
    return this.add(t, lane, type, Math.max(min, Math.round((this.B * share) / ENEMIES[type].threat)), opts);
  }
  squad() { this.sq++; return this; }
}
const siegeCount = (n, from, every, max) => Math.min(max, n < from ? 0 : 1 + Math.floor((n - from) / every));

// each plan sketches one idea; `m` mirrors it so the same plan can come from either side
const PLANS = {
  pincer: { hint: 'Two columns march together. Neither wall can lend archers to the other.', build(p, m) {
    const L = m ? 'right' : 'left', R = m ? 'left' : 'right';
    p.buy(0, L, 'infantry', 0.2, 6).buy(6, L, 'archer', 0.09, 3).squad().buy(2, R, 'infantry', 0.2, 6).buy(9, R, 'archer', 0.09, 3).squad();
    p.buy(24, 'center', 'brute', 0.16, 2).add(26, 'center', 'ram', siegeCount(p.n, 6, 5, 3)).buy(32, L, 'mage', 0.1).buy(34, 'center', 'infantry', 0.12, 4);
  } },
  ladders: { hint: 'They carry ladders to the long side walls. Watch both flanks at once.', build(p, m) {
    p.buy(0, 'farLeft', 'infantry', 0.2, 7).squad().buy(0, 'farRight', 'infantry', 0.2, 7).squad().buy(14, m ? 'farLeft' : 'farRight', 'archer', 0.12, 4).squad();
    p.buy(22, m ? 'right' : 'left', 'infantry', 0.18, 6).buy(27, m ? 'right' : 'left', 'brute', 0.16, 2).squad().buy(34, 'center', 'mage', 0.12).buy(35, 'center', 'infantry', 0.1, 4);
  } },
  battery: { hint: 'Catapults will batter you from beyond bowshot. Reach them with cannon, or with fire.', build(p, m) {
    const k = 2 + siegeCount(p.n, 11, 5, 2), side = m ? ['right', 'left', 'center', 'farRight'] : ['left', 'right', 'center', 'farLeft'];
    p.buy(0, 'center', 'infantry', 0.2, 6).squad(); for (let i = 0; i < k; i++) p.add(6 + i * 7, side[i % side.length], 'catapult', 1).buy(5 + i * 7, side[i % side.length], 'brute', 0.07, 1).squad();
    p.buy(24, side[0], 'archer', 0.14, 4).buy(30, side[1], 'infantry', 0.18, 6).squad().buy(38, 'center', 'mage', 0.1);
  } },
  feint: { hint: 'A great noise on one side, the true blow on the other. Do not spend every spell early.', build(p, m) {
    const F = m ? 'farRight' : 'farLeft', T = m ? 'left' : 'right', T2 = m ? 'farLeft' : 'farRight';
    p.buy(0, F, 'infantry', 0.16, 6).buy(4, F, 'skeleton', 0.05, 6).squad().buy(26, T, 'brute', 0.2, 3).buy(28, T, 'infantry', 0.2, 6).buy(32, T, 'mage', 0.12).squad();
    p.buy(30, T2, 'infantry', 0.14, 5).buy(33, T2, 'archer', 0.1, 3).squad().add(36, T, 'catapult', siegeCount(p.n, 8, 4, 3));
  } },
  coven: { hint: 'Mages walk with the rams and shield them. Kill the robes first.', build(p, m) {
    const S = m ? 'left' : 'right';
    p.buy(0, 'center', 'skeleton', 0.08, 10).squad().add(8, 'center', 'ram', 1 + siegeCount(p.n, 9, 4, 2)).buy(9, 'center', 'mage', 0.2, 2).buy(10, 'center', 'infantry', 0.18, 6).squad();
    p.buy(22, S, 'mage', 0.14, 2).buy(22, S, 'infantry', 0.16, 5).squad().buy(34, m ? 'farRight' : 'farLeft', 'archer', 0.14, 4).buy(36, m ? 'farRight' : 'farLeft', 'infantry', 0.1, 4);
  } },
  ironTide: { hint: 'Ironclads shrug off arrows. Bring cannon, spikes and sorcery.', build(p, m) {
    const S = m ? 'right' : 'left';
    p.buy(0, 'center', 'brute', 0.22, 3).squad().buy(8, 'center', 'archer', 0.12, 4).add(12, 'center', 'ram', siegeCount(p.n, 7, 4, 3)).squad();
    p.buy(16, S, 'brute', 0.22, 3).buy(19, S, 'mage', 0.12).squad().buy(30, m ? 'left' : 'right', 'infantry', 0.2, 6).buy(38, 'center', 'infantry', 0.12, 4);
  } },
};
const PLAN_KEYS = Object.keys(PLANS);

const AUTHORED = {
  1: { hint: 'Footmen on the road, nothing more. Learn their pace.', build(p) { p.add(0, 'center', 'infantry', 6).squad().add(16, 'center', 'infantry', 7); } },
  2: { hint: 'Longbowmen outrange your spikes. Archers of your own will answer them.', build(p) { p.add(0, 'center', 'infantry', 8).add(5, 'center', 'archer', 4).squad().add(20, 'left', 'infantry', 7).add(25, 'left', 'archer', 3); } },
  3: { hint: 'Dark mages raise the dead and shield the living. Strike them early.', build(p) { p.add(0, 'center', 'infantry', 9).add(6, 'center', 'archer', 4).squad().add(14, 'right', 'infantry', 8).add(18, 'right', 'mage', 1).squad().add(32, 'center', 'mage', 1).add(33, 'center', 'infantry', 6); } },
  4: { hint: 'A ram for the gate, a catapult for the walls. Cannon break both.', build(p) { p.add(0, 'center', 'infantry', 8).add(4, 'center', 'ram', 1).squad().add(12, 'left', 'infantry', 9).add(16, 'left', 'archer', 5).squad().add(20, 'right', 'catapult', 1).add(18, 'right', 'brute', 2).squad().add(36, 'center', 'mage', 2).add(37, 'center', 'infantry', 6); } },
  5: { hint: 'An ogre walks with them. It will go for the walls, and it will not stop.', build(p) { p.add(0, 'center', 'infantry', 9).squad().add(8, 'left', 'infantry', 7).add(12, 'left', 'archer', 5).squad().add(20, 'center', 'ogre', 1).add(24, 'center', 'brute', 2).squad().add(34, 'right', 'mage', 2).add(34, 'right', 'infantry', 7); } },
};
const NAMED = { 6: 'pincer', 7: 'ladders', 8: 'battery', 9: 'coven' };
const BOSS_HINT = { 10: 'The ogre warlord. Wound him and he only grows worse.', 15: 'Two ogres march tonight. Split your fire, or lose a wall.' };

export function composeWave(n, seed = 1) {
  const rng = makeRng(seed * 7919 + n * 104729), boss = n % 5 === 0, p = new Plan(n, threatBudget(n), rng); let hint, plan;
  if (AUTHORED[n]) { AUTHORED[n].build(p); hint = AUTHORED[n].hint; plan = 'authored'; }
  else {
    const pick = (not) => { let k; do k = rng.pick(PLAN_KEYS); while (k === not); return k; };
    plan = NAMED[n] || pick(); const m = rng() < 0.5;
    if (boss) {
      const ogres = Math.min(4, 1 + Math.floor((n - 5) / 10)), phases = n >= 10 ? 2 : 1, lanes = m ? ['center', 'right', 'left', 'farLeft'] : ['center', 'left', 'right', 'farRight'];
      p.B *= 0.72; PLANS[plan].build(p, m); p.squad(); for (let i = 0; i < ogres; i++) p.add(22 + i * 9, lanes[i], 'ogre', 1, { phases, rank: Math.floor(n / 5) });
      hint = BOSS_HINT[n] || `${ogres > 1 ? 'Ogres lead' : 'An ogre leads'} them again, and this time they have learned your walls.`;
    } else if (n >= 11) {                                       // two ideas in one night
      p.B *= 0.62; PLANS[plan].build(p, m); const second = pick(plan); p.t0 = 40; p.squad(); PLANS[second].build(p, !m); hint = PLANS[plan].hint;
    } else { PLANS[plan].build(p, m); hint = PLANS[plan].hint; }
  }
  const groups = p.groups.sort((a, b) => a.t - b.t); let total = 0, threat = 0; const lanes = [];
  for (const g of groups) { total += g.count; threat += g.count * ENEMIES[g.type].threat; if (!lanes.includes(g.lane)) lanes.push(g.lane); }
  return { wave: n, level: enemyLevel(n), boss, plan, hint, groups, total, threat, lanes };
}
// digest for the scouting report: totals per type and per lane
export function digestWave(w) {
  const types = {}, lanes = {};
  for (const g of w.groups) { types[g.type] = (types[g.type] || 0) + g.count; const l = (lanes[g.lane] ||= { id: g.lane, name: LANE_NAMES[g.lane], types: {}, count: 0 }); l.types[g.type] = (l.types[g.type] || 0) + g.count; l.count += g.count; }
  const list = (o) => ENEMY_ORDER.filter((t) => o[t]).map((type) => ({ type, count: o[type], name: o[type] > 1 ? ENEMY_PLURAL[type] : ENEMIES[type].name }));
  return { wave: w.wave, boss: w.boss, hint: w.hint, total: w.total, threat: w.threat, types: list(types), lanes: ['center', 'left', 'right', 'farLeft', 'farRight'].filter((k) => lanes[k]).map((k) => ({ ...lanes[k], types: list(lanes[k].types) })) };
}
