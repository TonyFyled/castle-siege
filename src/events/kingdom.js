import * as THREE from 'three';
import { GATE } from '@core/config.js';
import { EV } from '@core/events.js';
import { clamp } from '@core/utils.js';
// ============================================================================
// KINGDOM EVENTS — caravan, reinforcements, emergency supplies, deserters, plague, sabotage. People come up the road, and what the player decides has a price.
// Each works with the army, the hero and the relics when they are there, and has its own worth when they are not.
//   e.choices  [{ key, label, text, cost()?, off()? -> why not, stay? (card stays open after it), run() }]     e.hold  the clock waits for the story     e.clock()  what the card shows instead
// ============================================================================
const TOWN = [[0, 21], [-13, 15], [12, 17], [-19, 5], [18, 6], [8, 10], [-9, 4], [20, 15], [-22, 11], [13, 1.5], [-12, 22], [16, 22]];
const ROAD_IN = [[-3, 152], [-6, 132], [2, 110], [5, 98], [3, 83], [1, 70], [0, 56], [0, 46], [0, 34], [0, 24], [-0.4, 14], [-3.6, 7.6], [-9.5, 5.6], [-16.2, 7.6], [-20.6, 12.4], [-17.5, 17.5], [-11, 18.8], [-4.5, 20.8], [-0.6, 26.5], [0, 34], [0, 46], [0, 56], [1, 70], [3, 83], [5, 98], [2, 110], [-6, 132], [-3, 152]];
const STEEL = [0.07, 0.085, 0.12], GREEN = [0.05, 0.15, 0.065], round5 = (x) => Math.max(5, Math.round(x / 5) * 5);

export function createKingdom(game, events, people) {
  const V = new THREE.Vector3(), bus = game.bus, say = (text, tone = 'info') => bus.emit(EV.TOAST, { text, tone });
  const army = () => (game.army && typeof game.army.recruit === 'function' ? game.army : null), men = () => (army() ? game.army.units.filter((u) => u.kind === 'soldier' && u.alive).length : 0), hero = () => { const a = game.hero?.active; return a && a.alive ? a : null; };
  const night = () => Math.max(1, game.waves.wave + (game.state.phase === 'day' || game.state.phase === 'dawn' ? 1 : 0)), price = (a, b) => () => round5(a + b * night()), gain = () => game.mods.mul('caravan.gain'), H = (x, z) => V.set(x, game.world.heightAt(x, z), z).clone();
  const plus = () => (Math.abs(gain() - 1) > 0.004 ? ` (caravan bonus ×${gain().toFixed(2)} included)` : '');
  const crowdOff = (e) => { for (const f of e.data.folk || []) if (people.list.includes(f) && !f.gone) people.leave(f, 0, -2); };
  const works = () => { const L = [...game.world.walls, game.world.gate, ...game.defense.structures.filter((s) => s.kind === 'tower')]; return L.filter((t) => (t.alive || t.breached) && t.hp < t.maxHp - 1); };
  // stone and timber from the road: every damaged wall, gate and tower gets back a share of its full strength
  const mend = (share) => { let n = 0; for (const t of works()) { n += game.damage.heal(t, t.maxHp * share); game.fx.spawn('repairDust', t.position, { scale: 1.1 }); } return Math.round(n); };
  function raid(e, x, z, n, target) { const out = []; for (let i = 0; i < n; i++) { const a = (i / n) * 6.28, u = game.enemies.spawn(i % 4 === 3 ? 'archer' : 'infantry', { x: x + Math.cos(a) * 2.4, z: z + Math.sin(a) * 2.4 }, { lane: x < 0 ? 'left' : 'right' }); if (u) out.push(u); } if (out.length) { game.audio.play('warHorn', H(x, z), { volume: 0.7 }); e.data.raiders = (e.data.raiders || []).concat(out); hunt(e, target); } return out.length; }
  // raiders came for the wagons, not for the walls
  function hunt(e, target) { for (const u of e.data.raiders || []) if (u.alive) { const t = target(u); if (t) game.enemies.applyStatus(u, 'taunt', { duration: 2.5, source: t }); } }
  const raidersLeft = (e) => (e.data.raiders || []).reduce((n, u) => n + (u.alive ? 1 : 0), 0);
  const nearestFoe = (p, r) => { let b = null, d = r * r; for (const q of game.enemies.getActiveEnemies()) if (q.alive && !q.inside) { const k = (q.position.x - p.x) ** 2 + (q.position.z - p.z) ** 2; if (k < d) { d = k; b = q; } } return b; };

  // ==== supply caravan ================================================================================================================
  const caravan = {
    begin(e) {
      const D = e.data; D.stage = 'road'; e.hold = true; D.hp = Math.round(230 * (1 + 0.10 * night())); D.lost = 0; D.think = 0; D.folk = [];
      D.train = people.train({ n: 3, path: ROAD_IN, speed: 3.5, hp: D.hp, onLose: () => { D.lost++; if (!e.over) say(D.lost < 3 ? 'A supply wagon is lost. The rest press on.' : 'The caravan is lost.', 'danger'); }, onHit: () => { if (!D.cried) { D.cried = true; say('The caravan is under attack!', 'warn'); game.audio.play('bell'); } } });
      const pts = D.train.pts; let k = 0; while (pts[k].z > 23) k++; D.train.stopAt = k + D.train.gap * 2 + 3; D.gateAt = k;
      for (let i = 0; i < 4; i++) { const f = people.add({ dress: 'archer', x: 0, z: 150, free: false, tint: STEEL, hp: 70 + 9 * night(), name: 'Caravan guard', speed: 1.75, data: { damage: 13 + 2 * night(), side: i % 2 ? 1 : -1, back: i < 2 ? -2 : 17 } }); if (f) { D.folk.push(f); f.lead = { x: 0, z: 0, v: 0, yaw: 0 }; pace(D.train, f); f.position.set(f.lead.x, game.world.heightAt(f.lead.x, f.lead.z), f.lead.z); } }
      D.ambush = !e.quiet && e.rng() < 0.42 * e.power; D.at = 34 + 22 * e.rng(); game.audio.play('evCall', H(0, 120), { volume: 1 });
      const gold = round5((55 + 17 * night()) * gain()); e.effects = [{ good: true, text: 'For all three wagons', num: `${gold} gold` + plus() }, { good: true, text: 'Then trade: stone, steel, salves, rarities', num: '' }, { good: false, text: 'Raiders may strike on the road; each wagon', num: `${D.hp} strength` }];
      e.note = 'On the road. Soldiers sent to the road can escort it; towers cover the last stretch.'; e.clock = () => (D.stage === 'road' ? `${Math.max(0, Math.round(D.gateAt - D.train.s))} m` : null);
    },
    step(e, h) {
      const D = e.data, T = D.train; for (const f of D.folk) if (!f.down && !f.gone) pace(T, f);
      if (D.stage === 'road') {
        T.speed = (game.state.phase === 'day' ? 3.5 : 4.6) * (D.foe ? 0.55 : 1); if (D.ambush && T.s > D.at) { D.ambush = false; const p = T.at(T.s + 30, V).clone(), side = e.rng() < 0.5 ? -1 : 1; raid(e, p.x + side * 27, p.z - 3, 3 + Math.min(5, (night() / 3) | 0), () => wagonOf(T)); say('Raiders break from the hedges. They want the wagons!', 'danger'); e.note = 'Ambush! Help the guards with soldiers, spells or towers.'; }
        if ((D.think -= h) <= 0) { D.think = 0.4; hunt(e, () => wagonOf(T)); D.foe = false; for (const f of D.folk) if (!f.down && f.ent) { const q = nearestFoe(f.position, 30); if (q) { D.foe = true; people.shoot(f, q); } } const lead = wagonOf(T); T.halt = !!lead && T.s < D.gateAt && !!nearestFoe(lead.position, 7); if (T.s > D.gateAt + T.gap * 2 + 3) T.shelter(); }
        if (!T.alive) { e.outcome = 'All three wagons were lost on the road.'; events.finish(e, false); return; } if (T.arrived) arrive(e);
      } else if (D.stage === 'market' && !e.choices?.length) e.left = Math.min(e.left, 4);
    },
    // night has come while they are still on the road: they whip the oxen, and everybody can see them
    dusk(e) { if (e.data.stage === 'road') { say('The caravan is still on the road. Hold the lane open for it.', 'warn'); e.note = 'Caught outside at nightfall. The wagons are running for the gate.'; } },
    stop(e, hard) { const D = e.data; if (hard) return; for (const f of D.folk) if (f.ent) { game.defenders.remove(f.ent); f.ent = null; } D.train.shelter(); if (D.train.alive) homeward.push({ train: D.train, folk: D.folk }); else crowdOff(e); if (!e.outcome) e.outcome = D.paid ? `${D.paid} gold and ${D.bought || 'no'} purchase${D.bought === 1 ? '' : 's'}.` : 'Turned back.'; },
  };
  const wagonOf = (T) => { const L = T.cars.filter((c) => c.ent && c.ent.alive); return L.length ? L[L.length - 1].ent : null; };
  function pace(T, f) { T.at(T.s + 6 - f.data.back, V); const x = V.x, z = V.z; T.at(T.s + 8 - f.data.back, V); const yaw = Math.atan2(V.x - x, V.z - z); f.lead.x = x + Math.cos(yaw) * 2.35 * f.data.side; f.lead.z = z - Math.sin(yaw) * 2.35 * f.data.side; f.lead.v = T.v; f.lead.yaw = yaw; }
  function arrive(e) {
    const D = e.data, share = D.train.alive / 3, A = army(), n = night(); D.stage = 'market'; D.train.shelter(); e.hold = false; e.dur = e.left = 70; D.paid = game.economy.addGold(round5((55 + 17 * n) * gain() * share), 'event'); D.bought = 0; game.audio.play('evGood'); game.audio.play('coin'); say(`${D.train.alive} of 3 wagons reached the ward: ${D.paid} gold${plus()}.`, 'gold');
    const stone = 0.34 * share * gain(), P = game.progress, L = [];
    L.push({ key: 'stone', stay: true, label: 'Dressed stone and timber', text: `Every damaged wall, gate and tower regains ${Math.round(stone * 100)} % of its strength at once.`, cost: price(35, 6), off: () => (works().length ? '' : 'Nothing is damaged'), run: () => { D.bought++; say(`${mend(stone)} strength restored to the works.`, 'gold'); } });
    if (A && men()) L.push({ key: 'steel', stay: true, label: 'Steel for the men', text: 'Better arms and mail: soldiers gain a level of equipment.', cost: price(50, 8), run: () => { D.bought++; A.equip(1); say('New steel for the garrison.', 'gold'); } });
    else L.push({ key: 'steel', stay: true, label: 'Bodkin arrows and good powder', text: 'Every tower hits 12 % harder until the next dawn.', cost: price(45, 7), run: () => { D.bought++; events.boon('steel', { name: 'Bodkins and powder', icon: 'evCaravan', mods: { 'tower.damage': 1.12 } }); } });
    L.push({ key: 'salve', stay: true, label: 'Salves and bandages', text: A && men() ? 'Heals every soldier and the hero, and ends any sickness.' : 'Heals hero and crews, ends any sickness; crews repair 30 % faster until dawn.', cost: price(25, 4), run: () => { D.bought++; heal(1); if (!(A && men())) events.boon('salve', { name: 'Rested crews', icon: 'evCaravan', mods: { 'repair.speed': 1.3 } }); } });
    const relic = n >= 4 && e.rng() < 0.22 ? P?.relics?.wares?.(1)?.[0] : null, ware = relic ? null : P?.items?.wares?.(1)?.[0];
    if (relic) L.push({ key: 'relic', stay: true, label: relic.name, rare: 4, text: `A relic, and he knows what it is worth. ${relic.desc || ''}`, cost: price(210, 16), run: () => { D.bought++; P.grant({ relic: relic.id }, 'Bought from the caravan'); } });
    else if (ware) L.push({ key: 'item', stay: true, label: ware.name, rare: ware.rarity, text: ware.desc || 'For the hero’s armoury.', cost: () => round5(ware.gold || 60 + 9 * n), run: () => { D.bought++; P.grant({ item: ware.id }, 'Bought from the caravan'); } });
    L.push({ key: 'done', label: 'Send them on their way', text: 'They rest their oxen and leave by daylight.', run: () => { e.left = 1; } });
    e.choices = L; e.note = 'The wagons stand in the ward. Buy what you need.'; e.effects = [{ good: true, text: 'Delivered', num: `${D.paid} gold` }]; events.changed(e);
  }
  function heal(share) { const A = army(); if (A) { A.heal(share); A.cure(); } const u = game.hero?.active; if (u && u.alive) game.damage.heal(u, u.maxHp * share); for (const c of game.defense.crews) for (const m of c.members || []) if (m.alive !== false && m.maxHp) game.damage.heal(m, m.maxHp * share); if (events.is('plague')) { const p = events.get('plague'); p.outcome = 'Cured with salves from the caravan.'; events.finish(p, true); } game.audio.play('evGood'); }

  // ==== reinforcements ================================================================================================================
  const OFFERS = [
    { key: 'spears', label: 'Six spearmen', cls: 'spear', n: 6 }, { key: 'bows', label: 'Five bowmen', cls: 'archer', n: 5 }, { key: 'swords', label: 'Six swordsmen', cls: 'sword', n: 6 }, { key: 'knights', label: 'Three knights', cls: 'knight', n: 3, level: 2, cost: price(45, 7) },
  ];
  const reinforcements = {
    begin(e) {
      const D = e.data, A = army(); D.folk = []; e.hold = false; for (let i = 0; i < 3; i++) { const f = people.add({ dress: 'archer', x: -2.2 + i * 2.2, z: 92, tint: GREEN, speed: 2.1 }); if (f) { D.folk.push(f); people.walk(f, -2 + i * 2, 47 + (i % 2) * 1.6, { then: (q) => { q.want = Math.PI; } }); } } game.audio.play('evCall', H(0, 80));
      const three = (c) => { const L = [...c], out = []; while (L.length && out.length < 2) out.push(L.splice((e.rng() * L.length) | 0, 1)[0]); return out; };
      if (A) e.choices = three(OFFERS).map((o) => ({ key: o.key, label: o.label, text: `${o.level ? 'Veterans who want pay up front. They' : 'They'} fight for you until dawn, then march home.`, cost: o.cost, run: () => { const s = A.spawnSquad(o.cls, o.n, { free: true, temporary: true, seconds: 260, level: o.level || 1, pos: { x: 0, z: 58 }, name: 'The loyal banner' }); e.outcome = s ? `${o.label} joined for the night.` : 'There was no room for them.'; if (s) A.order(s, { type: 'move', x: 0, z: 18 }); take(e); } }));
      else e.choices = [{ key: 'bows', label: 'Five bowmen for the wall', text: 'They take post above the gate and shoot at whatever comes within 46 m, until dawn.', run: () => { e.outcome = 'Five bowmen hold the wall above the gate tonight.'; post(e); } }, { key: 'gunners', label: 'Master gunners', text: 'Cannons load 25 % faster and all towers 8 % faster until dawn.', cost: price(20, 5), run: () => { events.boon('gunners', { name: 'Master gunners', icon: 'evBanner', mods: { 'tower.cannon.rate': 1.25, 'tower.rate': 1.08 } }); e.outcome = 'Master gunners serve the towers tonight.'; take(e); } }];
      e.choices.push({ key: 'thanks', label: 'Decline with thanks', text: `They leave a gift for the road: ${30 + 6 * night()} gold.`, run: () => { const g = game.economy.addGold(30 + 6 * night(), 'event'); e.outcome = `They marched on and left ${g} gold.`; events.finish(e, true); } }); e.note = 'Without an answer they march on.'; e.effects = [];
    },
    step() {}, timeout(e) { e.outcome = 'Nobody answered. The banner marched on.'; events.finish(e, false); },
    stop(e, hard) { if (hard) return; for (const f of e.data.folk) if (!f.data.post && !f.gone) people.leave(f, 0, 126); },
  };
  function take(e) { game.audio.play('evCheer', H(0, 40), { volume: 0.7 }); for (const f of e.data.folk) { people.walk(f, -6 + 6 * e.rng(), 12, { then: (q) => { q.gone = true; } }); f.data.post = true; } events.finish(e, true); }
  // the volunteers climb to the wall walk beside the gate and shoot from there all night
  function post(e) {
    const spots = game.world.walls.filter((w) => w.def.normal.z > 0.5 && !w.breached).sort((p, q) => Math.hypot(p.def.x, p.def.z - 34) - Math.hypot(q.def.x, q.def.z - 34)).slice(0, 2).flatMap((w) => game.paths.wallPosts(w.def.index, 3)), D = e.data; if (!spots.length) { take(e); return; } while (D.folk.length < 5) { const f = people.add({ dress: 'archer', x: D.folk.length - 2, z: 50, tint: GREEN, speed: 2.1 }); if (!f) break; D.folk.push(f); }
    D.folk.forEach((f, i) => { const p = spots[i % spots.length]; f.data.post = true; f.data.damage = 12 + 2.2 * night(); f.data.guard = true; people.walk(f, p.x, p.z, { y: p.y, run: true, then: (q) => { q.want = p.yaw; q.data.up = true; } }); }); posted.push(...D.folk); game.audio.play('evCheer', H(0, 44), { volume: 0.7 }); events.finish(e, true);
  }

  // ==== emergency supplies ==============================================================================================================
  const SPOTS = [[-36, 90], [34, 86], [-18, 106], [42, 72], [-46, 72], [20, 102]];
  const supplies = {
    begin(e) {
      const D = e.data, s = SPOTS[(e.rng() * SPOTS.length) | 0], [x, z] = game.paths.nearestFree(s[0], s[1]); D.x = x; D.z = z; D.folk = []; D.stage = 'ask'; D.w = people.wagons.add(); if (D.w) { D.w.team = 0; D.w.wreck = 0.6; D.w.place(x, z, e.rng() * 6.28, { roll: 0.36, lift: -0.18 }); wrecks.push(D.w); } D.smoke = game.fx.spawn('smokeColumn', H(x, z), { scale: 0.7, duration: 30 });
      const gold = D.gold = round5((40 + 13 * night()) * gain()), A = army(); e.effects = [{ good: true, text: 'Everything brought home', num: `${gold} gold` + plus() }, { good: true, text: 'And timber: damaged walls regain', num: '+15 %' }, { good: false, text: `${Math.round(38 * e.power)} % chance that raiders come for it too`, num: '' }];
      const squad = () => (A ? A.squads.find((q) => q.units.length >= 3 && !q.away && !q.leaving && !q.def?.ally) : null);
      e.choices = [{ key: 'folk', label: 'Send five carters', text: 'Quick and unarmed. They run from raiders and carry home what they can hold.', run: () => party(e) }];
      if (A) e.choices.push({ key: 'squad', label: 'Send a squad', text: 'Soldiers fight for the load and bring 40 % more, but they are away from the walls.', off: () => (squad() ? '' : 'No squad of three or more is free'), run: () => { const q = squad(); D.stage = 'squad'; e.hold = true; e.clock = () => 'out'; e.note = `${q.name} are on the way to the wreck.`; D.danger = e.rng() < 0.38 * e.power; D.t = 0; if (!A.dispatch(q, { to: { x: D.x, z: D.z }, work: 9, onDone: () => haul(e, 1.4), onLost: () => { e.outcome = 'The squad never came back.'; events.finish(e, false); } })) party(e); } });
      e.choices.push({ key: 'leave', label: 'Leave it', text: 'Nobody risks their neck. The enemy picks it clean.', run: () => { e.outcome = 'Left to the crows.'; events.finish(e, true); } }); e.note = 'Seen from the wall: a broken wagon, its load still under the canvas.';
    },
    step(e, h) {
      const D = e.data; if (D.stage === 'ask') return; D.t += h; if (D.danger && (D.stage === 'squad' ? D.t > 9 : D.busy > 3)) { D.danger = false; const s = D.x < 0 ? -1 : 1; raid(e, D.x + s * 24, D.z + 9, 2 + Math.min(4, (night() / 3) | 0), (u) => people.list.find((f) => D.folk.includes(f) && f.ent && f.ent.alive && Math.hypot(f.position.x - u.position.x, f.position.z - u.position.z) < 40)?.ent || null); say('Raiders are making for the wreck.', 'warn'); }
      if (D.stage === 'squad') return; hunt(e, (u) => { let b = null, bd = 1e9; for (const f of D.folk) if (f.ent && f.ent.alive) { const d = (f.position.x - u.position.x) ** 2 + (f.position.z - u.position.z) ** 2; if (d < bd) { bd = d; b = f.ent; } } return b; });
      let live = 0, home = 0, busy = 0; for (const f of D.folk) { if (f.down || f.gone) { if (f.data.home) home++; continue; } live++; if (f.data.home) { home++; continue; } if (f.act === 'gather') { busy++; if (busy === 1) D.busy = (D.busy || 0) + h; f.data.load = Math.min(1, (f.data.load || 0) + h / 11); const q = nearestFoe(f.position, 13); if (f.data.load >= 1 || q) back(f, !!q); } }
      const out = D.folk.length - home; e.note = busy ? `${busy} at the wreck, loading.` : out ? (D.folk.some((f) => f.run && !f.down && !f.data.home) ? `Raiders! ${out} running for the gate.` : `${out} on the way.`) : 'All home.'; if (!live && !home) { e.outcome = 'None of the carters came back.'; events.finish(e, false); return; } if (D.folk.every((f) => f.data.home || f.down || f.gone)) { let share = 0; for (const f of D.folk) if (f.data.home) share += (f.data.load || 0) / D.folk.length; haul(e, share); }
    },
    timeout(e) { e.outcome = 'Nobody gave the order. The enemy fetched it.'; events.finish(e, false); },
    stop(e, hard) { const D = e.data; if (hard) return; if (D.smoke?.stop) D.smoke.stop(); for (const f of D.folk) if (f.ent) { game.defenders.remove(f.ent); f.ent = null; } crowdOff(e); },
  };
  function party(e) { const D = e.data; D.stage = 'folk'; e.hold = true; e.clock = () => 'out'; D.t = 0; D.danger = !e.quiet && e.rng() < 0.38 * e.power; for (let i = 0; i < 5; i++) { const f = people.add({ x: -3 + i * 1.5, z: 20 + (i % 2) * 1.5, apron: i % 2 === 0, cap: i !== 1, speed: 2.5, hp: 45, name: 'Carter' }); if (!f) continue; D.folk.push(f); const a = (i / 5) * 6.28; people.walk(f, D.x + Math.cos(a) * 2.6, D.z + Math.sin(a) * 2.6, { then: (q) => { q.act = 'gather'; people.face(q, D.x, D.z); } }); } }
  function back(f, scared) { f.act = 'stand'; people.walk(f, -4 + 8 * f.seed, 17, { run: scared, then: (q) => { q.data.home = true; if (q.ent) { game.defenders.remove(q.ent); q.ent = null; } q.act = 'cheer'; } }); }
  function haul(e, share) { const D = e.data; if (share <= 0.02) { e.outcome = 'They came back with empty hands.'; events.finish(e, false); return; } const g = game.economy.addGold(D.gold * share, 'event'), r = mend(0.15 * Math.min(1.2, share * gain())); e.outcome = `${g} gold${r ? ` and ${r} strength of repairs` : ''} brought home.`; say(e.outcome, 'gold'); game.audio.play('evGood'); events.finish(e, true); }

  // ==== deserters =======================================================================================================================
  const deserters = {
    begin(e) {
      const D = e.data, A = army(), m = men(); D.folk = []; D.n = m >= 3 ? clamp(Math.round(m * 0.22 * e.power), 2, 6) : 0; for (let i = 0; i < 4; i++) { const f = people.add({ x: -4.5 + i * 1.3, z: 22.5 + (i % 2) * 1.3, cap: i % 2 === 0, tint: STEEL, speed: 1.5 }); if (f) { f.act = 'look'; f.want = 0.2 * i; D.folk.push(f); } }
      const lose = D.n ? `${D.n} soldiers leave for good` : 'The towers shoot 10 % slower tonight', pay = price(18, 5); e.effects = [{ good: false, text: 'If they go', num: D.n ? `−${D.n} soldiers, morale −8` : 'towers −10 % speed' }];
      e.choices = [{ key: 'pay', label: 'Pay them what they are owed', text: D.n ? 'They unpack. Morale +4.' : 'They unpack and go back to their posts.', cost: pay, run: () => { A?.setMorale(4, 'The pay chest was opened'); stayOn(e, 'Paid, and back at their posts.'); } },
        { key: 'hero', label: 'Let the hero speak to them', text: 'Free. A hero in good health sways them for certain, a wounded one half the time.', off: () => (hero() ? '' : 'No hero stands in the castle'), run: () => { const u = hero(); if (u.hp / u.maxHp > 0.5 || e.rng() < 0.5) { A?.setMorale(8, 'The hero’s words'); stayOn(e, 'The hero shamed them into staying.'); } else go(e, 'They heard the hero out, and went.'); } },
        { key: 'bar', label: 'Bar the postern', text: 'Nobody leaves. They fight sullenly: soldiers −8 % damage, towers −4 % speed until dawn.', run: () => { events.boon('sullen', { name: 'Sullen garrison', icon: 'evDesert', bad: true, mods: { 'soldier.damage': 0.92, 'tower.rate': 0.96 } }); A?.setMorale(-4, 'The postern is barred'); stayOn(e, 'Held against their will.'); } },
        { key: 'go', label: 'Let them go', text: `${lose}. No quarrel, no cost.`, run: () => go(e, 'They were allowed to leave.') }]; e.note = 'Ignored, they leave anyway and take the mood with them.';
    },
    step(e, h) { const D = e.data; if ((D.t = (D.t || 0) - h) <= 0) { D.t = 4 + 4 * e.rng(); const f = D.folk[(e.rng() * D.folk.length) | 0]; if (f && !f.route) f.act = f.act === 'look' ? 'stand' : 'look'; } },
    timeout(e) { go(e, 'Nobody spoke to them. They slipped out.', true); }, stop(e, hard) { if (!hard) for (const f of e.data.folk) if (!f.route && !f.gone) people.leave(f, 8, -2); },
  };
  function stayOn(e, text) { e.outcome = text; for (const f of e.data.folk) { f.act = 'cheer'; people.walk(f, 7 + 3 * f.seed, 2, { then: (q) => { q.gone = true; } }); } events.finish(e, true); }
  function go(e, text, ignored = false) { const D = e.data, A = army(); let n = 0; if (D.n && A) { n = A.desert(D.n) || 0; A.setMorale(ignored ? -10 : -8, 'Men have deserted'); } else events.boon('deserted', { name: 'Missing hands', icon: 'evDesert', bad: true, mods: { 'tower.rate': 0.9 } }); e.outcome = `${text}${n ? ` ${n} soldiers fewer.` : ' The towers are short of hands tonight.'}`; for (const f of D.folk) people.leave(f, 4, 110); events.finish(e, false); }

  // ==== plague ==========================================================================================================================
  const plague = {
    begin(e) {
      const D = e.data, A = army(); D.folk = []; D.fires = []; for (const [x, z, act] of [[-14, 14, 'sit'], [-12.2, 15.5, 'cough'], [-15.5, 16, 'sit'], [11, 18, 'cough'], [14, 13, 'sit']]) { const f = people.add({ x, z, cap: act !== 'cough', tint: [0.12, 0.125, 0.09], speed: 0.9, data: { sick: 0.12 } }); if (f) { f.act = act; f.want = e.rng() * 6.28; D.folk.push(f); } } for (const [x, z] of [[-13.2, 12.6], [12.4, 15.6]]) { const p = H(x, z); D.fires.push(game.fx.fire(p, { kind: 'campfire', scale: 0.8 }), game.fx.spawn('smokeColumn', p, { scale: 0.55, duration: 130 })); } D.at = H(-13, 15);
      D.sick = A ? A.afflict('plague', { share: clamp(0.3 * e.power, 0.2, 0.5), dps: 0.8 * e.power, slow: 0.8 }) || 0 : 0; if (D.sick) e.effects.unshift({ good: false, text: 'Soldiers sick and losing health', num: String(D.sick) }); game.audio.play('evToll', null, { volume: 0.8 });
      e.choices = [{ key: 'cure', label: 'Send for the physicians', text: 'Everybody is well again at once.', cost: price(38, 8), run: () => { A?.cure(); e.outcome = 'The physicians earned their fee.'; events.finish(e, true); } }, { key: 'quarantine', label: 'Close the barracks', text: 'Free. The sick stay in: effects are halved and it ends after 45 s.', run: () => { const bag = {}; for (const k in e.bag) bag[k] = 1 + (e.bag[k] - 1) * 0.5; events.rebag(e, bag); e.dur = 45; e.left = Math.min(e.left, 45); e.note = 'Barracks closed. The worst is over.'; e.outcome = 'It burnt itself out behind closed doors.'; } }, { key: 'endure', label: 'Endure it', text: 'It runs its course.', run: () => { e.note = 'Untreated. It runs its course.'; } }];
      e.note = 'Untreated it lasts to the end of the count, day or night.';
    },
    step(e, h) { const D = e.data; if ((D.t = (D.t || 2) - h) <= 0) { D.t = 3 + 4 * e.rng(); game.audio.play('evCough', D.at); } }, timeout(e) { if (!e.outcome) e.outcome = 'The fever ran its course.'; },
    stop(e, hard) { army()?.cure(); for (const f of e.data.fires) f?.stop?.(hard ? 0 : 2); if (!hard) for (const f of e.data.folk) { f.data.sick = 0; f.act = 'stand'; people.leave(f, 7, 2); } },
  };

  // ==== sabotage ========================================================================================================================
  // Seven people about their business and one who only pretends. Three honest clues: what they do, what they wear, where they drift to.
  const CLOAKS = [['a moss-green coat', [0.06, 0.13, 0.05]], ['a russet coat', [0.24, 0.07, 0.035]], ['a dark blue coat', [0.045, 0.06, 0.16]]], TARGETS = [['the gate windlass', 5.5, 24], ['the powder store', -17, 21], ['the pay chest by the keep', 11, 1.5]];
  const sabotage = {
    begin(e) {
      const D = e.data, spots = [...TOWN].sort(() => e.rng() - 0.5), c = (e.rng() * 3) | 0; D.coat = CLOAKS[c]; D.goal = TARGETS[(e.rng() * 3) | 0]; D.folk = []; D.wrong = 0; D.clue = 0; const twin = 1 + ((e.rng() * 3) | 0);
      for (let i = 0; i < 8; i++) { const false1 = i === 0, sameCoat = false1 || i === twin || i === twin + 1, t = sameCoat ? D.coat[1] : people.DYES[i % people.DYES.length], f = people.add({ x: spots[i][0], z: spots[i][1], tint: t, apron: i % 3 === 1, cap: i % 4 !== 2, speed: 1.45 + 0.3 * e.rng(), data: { suspect: true, bad: false1, wait: 1 + 4 * e.rng(), task: 'work' } }); if (f) { D.folk.push(f); if (false1) D.spy = f; } }
      if (!D.spy) { e.outcome = 'The stranger thought better of it.'; events.finish(e, true); return; } D.coated = D.folk.filter((f) => f.tint === D.coat[1]).length; e.effects = [{ good: true, text: 'Catch the stranger: gold, and their plans', num: `${40 + 8 * night()} gold, towers +10 % damage` }, { good: false, text: 'Unmasked too late', num: `${D.goal[0]} is sabotaged` }, { good: false, text: 'Accusing an honest soul', num: '−15 gold, −10 s' }];
      e.note = 'Watch the ward. Honest folk stop to work. One never does, and keeps looking over a shoulder.'; e.hint = 'Click on a person in the ward to accuse them';
    },
    step(e, h) {
      const D = e.data, u = 1 - e.left / e.dur; if (D.done) return;
      for (const f of D.folk) { if (f.route || f.gone || f.down) continue; if ((f.data.wait -= h) > 0) { f.act = f.data.bad ? 'look' : f.data.task; continue; } if (f.data.bad && u > 0.62) { const [, x, z] = D.goal, a = e.rng() * 6.28; people.walk(f, x + Math.cos(a) * 3, z + Math.sin(a) * 3); f.data.wait = 1.5 + 2 * e.rng(); } else { const s = TOWN[(e.rng() * TOWN.length) | 0]; people.walk(f, s[0] + 3 * (e.rng() - 0.5), s[1] + 3 * (e.rng() - 0.5)); f.data.wait = f.data.bad ? 1.6 + 1.6 * e.rng() : 4 + 5 * e.rng(); f.data.task = e.rng() < 0.72 ? 'work' : 'gather'; } }
      if (D.clue < 1 && u > 0.3) { D.clue = 1; e.note = `A gate guard remembers: the stranger wore ${D.coat[0]}. ${D.coated} people in the ward do.`; events.changed(e); game.audio.play('uiClick'); } if (D.clue < 2 && u > 0.62) { D.clue = 2; e.note = `Seen again and again near ${D.goal[0]}, in ${D.coat[0]}. Quickly now!`; events.changed(e); game.audio.play('evKnife', null, { volume: 0.5 }); }
    },
    timeout(e) { strikeNow(e); },
    stop(e, hard) { if (!hard) for (const f of e.data.folk) if (!f.gone && !f.down) people.leave(f, 7, 2); },
  };
  function accuse(e, f) {
    const D = e.data; if (D.done || !f.data.suspect) return false; if (f === D.spy) {
      D.done = true; f.down = 0.001; f.route = null; game.fx.spawn('dust', f.position, { scale: 1.2 }); game.audio.play('evGood'); const g = game.economy.addGold(40 + 8 * night(), 'event'); events.boon('plans', { name: 'Captured plans', icon: 'evDagger', mods: { 'tower.damage': 1.1 } }); army()?.setMorale(5, 'The saboteur is caught'); e.outcome = `Caught in time: ${g} gold, and the plans of tonight’s attack.`; say(e.outcome, 'gold'); events.finish(e, true); return true;
    }
    D.wrong++; f.data.suspect = false; f.act = 'cheer'; f.data.wait = 3; const c = Math.min(15, game.economy.gold); if (c) game.economy.spend(c, 'event'); e.left = Math.max(2, e.left - 10); say(`An honest ${f.apron ? 'carpenter' : 'carter'}. ${c} gold soothes the insult, and the stranger is warned.`, 'warn'); game.audio.play('uiDeny'); game.ui?.word?.(V.set(f.position.x, f.position.y + 2.8, f.position.z).clone(), 'Innocent', 'resist', 1.6); events.changed(e); return true;
  }
  function strikeNow(e) {
    const D = e.data, id = TARGETS.indexOf(D.goal); D.done = true; const p = H(D.goal[1], D.goal[2]); let text; game.audio.play('evKnife');
    if (id === 0) { const gate = game.world.gate, a = game.damage.applyDamage(gate, Math.min(gate.hp - 1, gate.maxHp * 0.4 * e.power), null, { type: 'siege', point: H(0, GATE.passageZ0) }); text = `The windlass is wrecked: the gate lost ${Math.round(a)} strength.`; game.fx.spawn('woodBurst', H(0, 28), { scale: 1.6 }); }
    else if (id === 1) { const L = game.defense.structures.filter((s) => s.kind === 'tower' && s.alive), t = L[(e.rng() * L.length) | 0]; if (t) { const a = game.damage.applyDamage(t, Math.min(t.hp - 1, t.maxHp * 0.45 * e.power), null, { type: 'fire', point: t.position }); game.fx.spawn('fireburst', V.copy(t.position).setY(t.position.y + 4).clone(), { scale: 1.4 }); text = `Powder stolen and lit: a tower lost ${Math.round(a)} strength.`; } else { const w = game.world.walls[(e.rng() * 24) | 0]; game.damage.applyDamage(w, w.hp * 0.3, null, { type: 'siege', point: p }); text = 'A mine under the curtain wall: a third of its strength is gone.'; } events.boon('powder', { name: 'Powder spoilt', icon: 'evDagger', bad: true, mods: { 'tower.cannon.rate': 0.75, 'tower.rate': 0.95 } }); }
    else { const g = Math.round(game.economy.gold * clamp(0.25 * e.power, 0.15, 0.4)); game.economy.spend(g, 'event'); text = `The pay chest is empty: ${g} gold gone.`; }
    game.fx.spawn('explosion', p, { scale: id === 2 ? 0.5 : 0.9 }); game.audio.play('explosion', p, { volume: 0.8 }); game.cameraCtl.shake(0.3, p); if (D.spy) { D.spy.run = true; people.leave(D.spy, 6, 108); D.spy.run = true; } e.outcome = text; say(text, 'danger'); events.finish(e, false);
  }
  // eyes on the ward: a click on a person is an accusation as long as a stranger is about
  game.build?.addTool?.({ priority: 40, click(c) { const e = events.get('sabotage'); if (!e || game.build.placing || game.build.targeting) return false; const f = people.under(c.x, c.y, 34, (q) => q.data.suspect); return f ? accuse(e, f) : false; } });

  // ==== things that outlast their event ==================================================================================================
  const homeward = [], posted = [], wrecks = []; let think = 0;
  return {
    handlers: { caravan, reinforcements, supplies, deserters, plague, sabotage }, accuse,
    step(h) {
      // wagons leave by daylight only; the last traces of a wreck are cleared with the morning
      for (let i = homeward.length - 1; i >= 0; i--) { const w = homeward[i], T = w.train; if (T.gone) { for (const f of w.folk) if (!f.gone) f.gone = true; homeward.splice(i, 1); continue; } const home = game.state.phase === 'day' || T.s > T.stopAt + 6; if (home) T.stopAt = 1e9; T.speed = game.state.phase === 'day' ? 3.8 : 6; for (const f of w.folk) if (!f.down && !f.gone) pace(T, f); }
      if ((think -= h) <= 0) { think = 0.35; for (let i = posted.length - 1; i >= 0; i--) { const f = posted[i]; if (f.gone || !people.list.includes(f)) { posted.splice(i, 1); continue; } if (f.data.up && f.shot < 0) { const q = nearestFoe(f.position, 46 * game.mods.mul('tower.range')); if (q) people.shoot(f, q); } } }
    },
    dawn() { for (const f of posted.splice(0)) people.leave(f, 0, 126); for (const w of wrecks.splice(0)) people.wagons.remove(w); },
    reset() { homeward.length = posted.length = wrecks.length = 0; think = 0; }, get posted() { return posted; }, get homeward() { return homeward; },
  };
}
