import { ENEMIES } from '@core/config.js';
import { makeRng } from '@core/utils.js';
import { FACTIONS } from './data.js';
import { BY_FACTION } from './looks.js';
// ============================================================================
// WAVE BOOK — pure data: composeWave(n, seed, lanes) -> { wave, level, boss, bosses[], faction, ally, pact, plan, hint, groups[{t,lane,type,count,squad,opts}], total, threat, might, lanes[] }
// Twenty nights belong to the four armies, five each, the fifth to the commander. Afterwards they march together. Every night is drawn from the plans of the army that comes,
// on the lanes its commanders chose (tactics.js), and is then brought to the strength the calendar allows: `budget(n)`, the sum of hit points x damage per second of all heads.
// ============================================================================
export const LANE_NAMES = { center: 'Main gate', left: 'South-west wall', right: 'South-east wall', farLeft: 'West wall', farRight: 'East wall' }, LANE_IDS = ['center', 'left', 'right', 'farLeft', 'farRight'];
export const CYCLE = ['iron', 'undead', 'orc', 'infernal'].filter((f) => BY_FACTION[f]), NIGHTS = 5;
export const leadOf = (n) => CYCLE[Math.floor((Math.max(1, n) - 1) / NIGHTS) % CYCLE.length];
const fac = (id) => FACTIONS.find((f) => f.id === id);
export const enemyLevel = (n) => Math.max(0, n - 1) * 0.75 + Math.max(0, n - 5) + Math.max(0, n - 9) * 1.5 + Math.max(0, n - 15) ** 2 * 0.5;
// strength of a night in thousands; the first twenty are set by hand, later ones grow by a twentieth each
const MIGHT = [12, 16, 25, 66, 282, 118, 124, 142, 176, 430, 285, 325, 360, 380, 890, 430, 455, 490, 525, 1060];
export const budget = (n) => (n <= 20 ? MIGHT[n - 1] : (n % NIGHTS ? 545 * Math.pow(1.047, n - 20) : 1180 * Math.pow(1.05, n - 20))) * 1000;
// The player brings soldiers, a hero and technology to the later nights, so every man of them is tougher and hits harder; from night 20 on `enemyLevel` alone does it.
// Measured with tests/exp-campaign.mjs: a sensible player without technology falls around night 15. Commanders take half of the extra health.
export const vigour = (n) => { const k = Math.min(16, Math.max(0, n - 4)); return { hp: 1 + 0.06 * k, damage: 1 + 0.03 * k, lead: (1 + 0.03 * k) / (1 + 0.06 * k) }; };
// what the plain numbers do not show: bones that stand up again, the dead that are called back, powder, blows that reach a whole crowd
const POWER = { bonewarrior: 1.25, bonearcher: 1.2, shieldguard: 1.3, engineer: 3, necromancer: 2, flamecaster: 1.3, winged: 1.3, abomination: 1.1, general: 1.3, lichking: 1.7, warchief: 1.35, overlord: 1.35 };
export const mightOf = (type, k = 1) => { const d = ENEMIES[type]; return ((d.hp * k * d.dmg) / d.rate) * (POWER[type] || 1); };
// the night a unit is first seen; a plan that names it earlier simply goes without
const FROM = { crossbow: 2, shieldguard: 3, heavyram: 4, engineer: 4, ironknight: 5, wraith: 7, abomination: 8, bonegiant: 9, stonethrower: 12, troll: 12, orcogre: 13, winged: 17, flamecaster: 17 };
const CROWD = (n) => Math.min(300, 66 + 9 * Math.max(0, n - 6));

class Plan {
  constructor(n, rng) { this.n = n; this.rng = rng; this.groups = []; this.sq = 0; this.t0 = 0; this.k = 1; this.tag = 'a'; }
  // exact count, not scaled
  add(t, lane, type, count, opts) { if (count > 0 && (FROM[type] || 0) <= this.n) this.groups.push({ t: this.t0 + t, lane, type, count, squad: `n${this.n}${this.tag}${this.sq}`, opts }); return this; }
  // men by weight; the final head count follows from the strength of the night
  men(t, lane, type, weight, opts) { if ((FROM[type] || 0) <= this.n) this.groups.push({ t: this.t0 + t, lane, type, count: (weight * this.k) / ENEMIES[type].threat, scaled: true, squad: `n${this.n}${this.tag}${this.sq}`, opts }); return this; }
  squad() { this.sq++; return this; }
}
const more = (n, from, every, top) => Math.min(top, n < from ? 0 : 1 + Math.floor((n - from) / every)), RES = { reserve: true };

// L: { main, side, far, wide, all[] } — the lanes the commander picked, best first
const PLANS = {
  iron: {
    anvil: { hint: 'One gate, and all of them at it. The shields are there to keep the ram alive.', build(p, L) {
      p.men(0, L.main, 'shieldguard', 16).men(3, L.main, 'legionary', 30).men(6, L.main, 'crossbow', 14).add(8, L.main, 'heavyram', more(p.n, 4, 9, 3)).squad(); p.men(20, L.main, 'ironknight', 22, RES).men(22, L.main, 'engineer', 8).squad().men(12, L.side, 'legionary', 16).men(16, L.side, 'crossbow', 8); } },
    sappers: { hint: 'Men with powder walk between the shields. Shoot the ones who carry something.', build(p, L) {
      p.men(0, L.main, 'shieldguard', 22).men(4, L.main, 'engineer', 16).men(8, L.main, 'crossbow', 16).squad().men(14, L.side, 'shieldguard', 12).men(17, L.side, 'engineer', 10).squad(); p.men(30, L.main, 'legionary', 30, RES).men(33, L.main, 'ironknight', 18, RES).add(26, L.main, 'heavyram', more(p.n, 21, 10, 2)); } },
    siege: { hint: 'The machines come first and the men wait behind them. Break the ram and the attack stops.', build(p, L) {
      p.add(0, L.main, 'heavyram', more(p.n, 4, 10, 2)).men(1, L.main, 'legionary', 24).squad().add(6, L.side, 'catapult', more(p.n, 4, 8, 3)).men(8, L.side, 'crossbow', 14).men(9, L.side, 'shieldguard', 10).squad(); p.men(26, L.main, 'ironknight', 24, RES).men(28, L.main, 'legionary', 18, RES); } },
  },
  undead: {
    tide: { hint: 'Bones in front, robes behind. What falls gets up again while a necromancer stands.', build(p, L) {
      p.men(0, L.main, 'bonewarrior', 30).men(5, L.main, 'necromancer', 14).men(8, L.main, 'bonearcher', 12).squad().men(12, L.side, 'bonewarrior', 20).men(15, L.side, 'boneknight', 12).squad(); p.men(28, L.main, 'abomination', 14, RES).men(30, L.main, 'wraith', 8, RES).add(24, L.main, 'bonegiant', p.n >= 26 ? more(p.n, 26, 20, 2) : 0); } },
    haunting: { hint: 'Pale shapes that walk through walls. Magic and holy light hold them, stone does not.', build(p, L) {
      p.men(0, L.main, 'bonewarrior', 24).men(6, L.main, 'bonearcher', 14).squad().men(10, L.far, 'wraith', 14).squad().men(16, L.side, 'wraith', 10).men(18, L.side, 'boneknight', 16).men(22, L.side, 'necromancer', 12).squad(); p.men(32, L.main, 'bonewarrior', 16, RES).men(34, L.main, 'abomination', 12, RES); } },
    grave: { hint: 'Something very large walks in the last rank. It will go for the wall that is already cracked.', build(p, L) {
      p.men(0, L.main, 'bonewarrior', 24).men(4, L.main, 'boneknight', 12).men(8, L.main, 'necromancer', 12).squad().add(14, L.main, 'bonegiant', more(p.n, 9, 12, 3), p.n < 10 ? { hp: 0.7 } : undefined).men(20, L.side, 'abomination', 18).men(23, L.side, 'bonearcher', 12).squad().men(34, L.main, 'bonewarrior', 14, RES); } },
  },
  orc: {
    flood: { hint: 'They come from everywhere at once and they run. Spread your crews before the horns.', build(p, L) {
      p.men(0, L.main, 'orc', 22).men(1, L.side, 'orc', 18).men(2, L.far, 'orc', 16).squad().men(10, L.main, 'berserker', 14).men(11, L.wide, 'berserker', 12).squad(); p.men(18, L.main, 'troll', 18).men(20, L.side, 'warbeast', 16).add(22, L.side, 'logcrew', more(p.n, 11, 5, 3)).add(24, L.main, 'orcogre', more(p.n, 13, 8, 3)); } },
    stampede: { hint: 'Horned beasts break any line that is not braced. Spears, spikes and snares stop them.', build(p, L) {
      p.men(0, L.main, 'warbeast', 24).men(4, L.main, 'orc', 20).squad().men(6, L.side, 'warbeast', 16).men(9, L.side, 'berserker', 16).squad(); p.add(16, L.far, 'logcrew', 1 + more(p.n, 16, 6, 2)).men(18, L.far, 'orc', 16).squad().men(26, L.main, 'troll', 16, RES).add(24, L.main, 'orcogre', more(p.n, 14, 8, 2)); } },
    hammers: { hint: 'Crude engines and heavy fists. They pick the weakest thing you built and hit it until it is gone.', build(p, L) {
      p.men(0, L.main, 'orc', 22).add(4, L.main, 'logcrew', 1 + more(p.n, 15, 6, 2)).squad().add(8, L.side, 'stonethrower', more(p.n, 12, 4, 4)).men(9, L.side, 'orc', 16).squad(); p.men(16, L.main, 'troll', 26).add(20, L.far, 'orcogre', more(p.n, 13, 7, 3)).men(22, L.far, 'berserker', 18); } },
  },
  infernal: {
    wildfire: { hint: 'Everything they touch burns, and it goes on burning. Frost puts it out.', build(p, L) {
      p.men(0, L.main, 'hellguard', 26).men(4, L.main, 'infernalarcher', 14).men(8, L.main, 'flamecaster', 12).squad().men(6, L.side, 'hellhound', 18).men(12, L.side, 'hellguard', 16).squad(); p.men(22, L.main, 'firedemon', 26, RES).men(26, L.far, 'winged', 16); } },
    wings: { hint: 'Look up. They fly over the wall and land where your archers stand.', build(p, L) {
      p.men(0, L.main, 'hellguard', 22).men(3, L.main, 'infernalarcher', 12).squad().men(8, L.side, 'winged', 20).squad().men(20, L.far, 'winged', 16).squad(); p.men(14, L.main, 'firedemon', 22).men(24, L.side, 'hellhound', 18).men(28, L.side, 'flamecaster', 12); } },
    hunt: { hint: 'Hounds ahead, giants of coal behind. The casters look for towers that stand close together.', build(p, L) {
      p.men(0, L.main, 'hellhound', 18).men(1, L.side, 'hellhound', 16).squad().men(8, L.main, 'firedemon', 24).men(10, L.main, 'hellguard', 20).squad(); p.men(16, L.side, 'flamecaster', 16).men(18, L.side, 'hellguard', 16).squad().men(30, L.far, 'winged', 14).men(31, L.far, 'infernalarcher', 12); } },
  },
};
// the first nights teach one thing each; the lanes are fixed so that nobody has to guess on the first evening
const AUTHORED = {
  1: { hint: 'Legionaries on the road, in step. Learn their pace.', build(p) { p.add(0, 'center', 'legionary', 6).squad().add(16, 'center', 'legionary', 7); } },
  2: { hint: 'Crossbowmen shoot slowly and hit hard. Archers of your own will answer them.', build(p) { p.add(0, 'center', 'legionary', 9).add(5, 'center', 'crossbow', 3).squad().add(20, 'left', 'legionary', 7).add(25, 'left', 'crossbow', 3); } },
  3: { hint: 'Shield guards close their wall when arrows fall. Cannon, magic and spikes open it.', build(p) { p.add(0, 'center', 'shieldguard', 4).add(3, 'center', 'legionary', 8).add(7, 'center', 'crossbow', 4).squad().add(18, 'right', 'legionary', 8).squad().add(34, 'center', 'shieldguard', 3); } },
  4: { hint: 'A roofed ram for the gate, and engineers with powder. Shoot whoever pushes.', build(p) { p.add(0, 'center', 'shieldguard', 4).add(3, 'center', 'heavyram', 1).add(6, 'center', 'legionary', 9).squad().add(14, 'left', 'legionary', 8).add(17, 'left', 'engineer', 2).add(20, 'left', 'crossbow', 5).squad().add(36, 'center', 'legionary', 5); } },
  5: { hint: 'The General walks with them. He breaks walls with his own hands and he does not stop.', build(p) { p.add(0, 'center', 'legionary', 8).add(4, 'center', 'shieldguard', 3).squad().add(8, 'left', 'legionary', 7).add(12, 'left', 'crossbow', 5).squad().add(28, 'center', 'ironknight', 2).squad().add(36, 'right', 'legionary', 6).add(38, 'right', 'engineer', 2); } },
};
const FIRST = { 6: 'tide', 7: 'haunting', 8: 'tide', 9: 'grave', 11: 'flood', 12: 'hammers', 13: 'stampede', 16: 'wildfire', 17: 'wings', 18: 'hunt' };
const BOSS_HINT = { general: 'When he plants his standard, bring it down before you turn on him. After his charge he stands open.', lichking: 'He cannot be hurt while the shards circle him. Break them, then strike at once.', warchief: 'He leaps where your men stand thickest, and in the end every blow he lands heals him.', overlord: 'He takes to the air and draws a line of fire. Leave the line, and hit him when he lands.' };
// two armies, one night
const PACTS = { 'iron+undead': ['The Levy of the Dead', 'The Legion pays its soldiers once, and then again after they die.'], 'iron+orc': ['The Hired Horde', 'Discipline in the middle, tribes on both sides. The flanks move first.'], 'infernal+iron': ['The Forge Pact', 'Closed ranks with fire walking behind them.'], 'orc+undead': ['The Feast of Bones', 'The tribes rush in, and what they leave on the field stands up again.'], 'infernal+undead': ['Ash and Bone', 'Holy light hurts both of them. Little else does.'], 'infernal+orc': ['The Burning Stampede', 'Beasts on the ground, wings above. Do not look at only one of them.'] };
export const DEFAULT_LANES = (rng) => { const m = rng() < 0.5; return m ? { main: 'center', side: 'left', far: 'farRight', wide: 'right' } : { main: 'center', side: 'right', far: 'farLeft', wide: 'left' }; };

const CEILING = { firedemon: 15, abomination: 11, troll: 9, flamecaster: 8, winged: 22, hellhound: 32, warbeast: 10, engineer: 12, necromancer: 7, boneknight: 24, ironknight: 24 };
export function composeWave(n, seed = 1, lanesFor = null) {
  const rng = makeRng(seed * 7919 + n * 104729), boss = n % NIGHTS === 0, lead = leadOf(n), F = fac(lead), p = new Plan(n, rng), late = n > CYCLE.length * NIGHTS && CYCLE.length > 1; let hint, plan, ally = null, pact = null; const bosses = [], goal = budget(n);
  const L = (f) => (lanesFor && lanesFor(f, rng)) || DEFAULT_LANES(rng), other = (f, not) => { const K = Object.keys(PLANS[f]).filter((k) => k !== not); return rng.pick(K); };
  if (AUTHORED[n]) { AUTHORED[n].build(p); hint = AUTHORED[n].hint; plan = 'authored'; }
  else {
    const at = L(lead); plan = PLANS[lead][FIRST[n]] ? FIRST[n] : other(lead); if (boss) p.k = 0.7; PLANS[lead][plan].build(p, at); hint = PLANS[lead][plan].hint;
    if (late) { ally = rng.pick(CYCLE.filter((f) => f !== lead)); const P = PACTS[[lead, ally].sort().join('+')]; pact = P[0]; hint = P[1]; p.k *= 0.8; p.t0 = 26; p.tag = 'b'; PLANS[ally][other(ally)].build(p, L(ally)); }
    else if (n >= 11 && !boss) { p.k = 0.55; p.t0 = 42; p.tag = 'b'; const o = L(lead); PLANS[lead][other(lead, plan)].build(p, { main: o.side, side: o.main, far: o.wide, wide: o.far }); }   // two ideas in one night
  }
  p.t0 = 0;
  if (boss) {
    bosses.push(F.boss); if (late) { bosses.push(fac(ally).boss); if (n >= 40) bosses.push(rng.pick(CYCLE.filter((f) => f !== lead && f !== ally).map((f) => fac(f).boss))); }
    const rank = Math.floor(n / NIGHTS), raw = bosses.reduce((s, b) => s + mightOf(b, 1 + 0.12 * rank), 0), hp = Math.min(late ? 2.4 : 1.3, Math.max(1, (0.62 * goal) / raw)); p.tag = 'c'; p.squad();
    bosses.forEach((b, i) => p.add((n === 5 ? 20 : 24) + i * 16, i === 0 ? 'center' : i === 1 ? 'left' : 'right', b, 1, { rank, hp, intro: i === 0 })); hint = late ? `${fac(lead).name} and ${fac(ally).name.replace('The ', 'the ')} have sent their commanders. Do not let them stand together.` : BOSS_HINT[F.boss];
  }
  // head counts: large ones stand as planned, the men fill the night up to its strength
  let big = 0, men = 0; const val = (g) => g.count * mightOf(g.type, g.opts && (g.opts.hp || 1) * (g.opts.rank ? 1 + 0.12 * g.opts.rank : 1)); for (const g of p.groups) if (g.scaled) men += val(g); else big += val(g);
  if (men > 0) {
    // later nights bring better soldiers, not only more of them: `up` shifts the weights toward the strong until the crowd fits
    const S = p.groups.filter((g) => g.scaled), room = CROWD(n) - (p.groups.length - S.length), want = Math.max(goal * 0.22, goal - big); let k = 1; for (let up = 0; up < 1; up += 0.08) { let s = 0, c = 0; for (const g of S) { g.c = g.count * Math.pow(mightOf(g.type) / 900, up); s += g.c * mightOf(g.type); c += g.c; } k = want / s; if (c * k <= room) break; }
    for (const g of S) { g.count = Math.max(ENEMIES[g.type].threat >= 4 ? 1 : 2, Math.round(g.c * k)); delete g.scaled; delete g.c; }
    // a field full of giants is neither fair nor readable: beyond the ceiling they come fewer and tougher
    for (const t in CEILING) { let c = 0; for (const g of S) if (g.type === t) c += g.count; if (c <= CEILING[t]) continue; const q = CEILING[t] / c; let left = 0; for (const g of S) if (g.type === t) { g.count = Math.max(1, Math.round(g.count * q)); left += g.count; } for (const g of S) if (g.type === t) g.opts = { ...g.opts, hp: Math.min(2.6, c / left) }; }
  }
  const groups = p.groups.sort((a, b) => a.t - b.t); let total = 0, threat = 0, might = 0, hp = 0; const lanes = []; for (const g of groups) { total += g.count; hp += g.count * ENEMIES[g.type].hp * ((g.opts && g.opts.hp) || 1) * (g.opts && g.opts.rank ? 1 + 0.12 * g.opts.rank : 1); threat += g.count * ENEMIES[g.type].threat; might += val(g); if (!lanes.includes(g.lane)) lanes.push(g.lane); }
  return { wave: n, level: enemyLevel(n), boss, bosses, faction: lead, ally, pact, plan, hint, groups, total, threat, might, hp: Math.round(hp), lanes };
}
// digest for the scouting report: totals per type and per lane
export function digestWave(w) {
  const types = {}, lanes = {}; for (const g of w.groups) { types[g.type] = (types[g.type] || 0) + g.count; const l = (lanes[g.lane] ||= { id: g.lane, name: LANE_NAMES[g.lane], types: {}, count: 0 }); l.types[g.type] = (l.types[g.type] || 0) + g.count; l.count += g.count; }
  const rank = (t) => (ENEMIES[t].kind === 'boss' ? 1e6 : 0) + ENEMIES[t].threat, list = (o) => Object.keys(o).sort((a, b) => rank(a) - rank(b)).map((type) => ({ type, count: o[type], name: o[type] > 1 ? ENEMIES[type].plural || ENEMIES[type].name + 's' : ENEMIES[type].name })), F = fac(w.faction), A = w.ally && fac(w.ally), B = w.boss ? ENEMIES[w.bosses[0]] : null;
  return { wave: w.wave, boss: w.boss, hint: w.hint, total: w.total, threat: w.threat, types: list(types), lanes: LANE_IDS.filter((k) => lanes[k]).map((k) => ({ ...lanes[k], types: list(lanes[k].types) })), faction: w.faction, factionName: A ? w.pact : F.name, factionIcon: F.icon, color: F.color, ally: w.ally, allyName: A ? A.name : null, bossType: B ? w.bosses[0] : null, bossTitle: B ? B.name : null, bossSub: B ? B.title : null, bossLine: B ? (w.bosses.length > 1 ? w.bosses.map((b) => ENEMIES[b].name).join(' and ') : `${B.name}, ${B.title}`) : null };
}
