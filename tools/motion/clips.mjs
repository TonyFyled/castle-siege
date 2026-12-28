// Which source clips the game uses. gait: a cycle in place whose ground speed is measured; hit: the moment (seconds of the source) the blow lands; fk: whole-body motion, kept bone by bone
const gait = (src, o = {}) => ({ src, loop: 1, gait: 1, ...o }), idle = (src, o = {}) => ({ src, loop: 1, fps: 12, ...o }), act = (src, from, to, hit, o = {}) => ({ src, from, to, hit, fps: 24, ...o }), fall = (src, from, to, o = {}) => ({ src, from, to, fk: 1, fps: 18, ...o });
export const CLIPS = {
  walk: gait('walk'), run: gait('polearm-run'), sprint: gait('sprint'), walkBig: gait('walk-large'), dead: gait('zombie-walk'), deadRun: gait('zombie-run'), walkLady: gait('walk-female'),
  idle: idle('idle-a'), ready: idle('fighting-idle'),
  cutA: act('sword-attack', 0.08, 1.22, 0.54), cutB: act('one-hand-slash-combo', 0, 0.75, 0.42), cutC: act('one-hand-slash-combo', 0.8, 1.5, 1.08), cutD: act('melee-hook', 0, 0.458, 0.26),
  stab: act('spear-thrust', 0.15, 0.95, 0.44), slam: act('two-handed-overhead-slam', 0, 1.6, 0.74), sweep: act('two-handed-horizontal-swing', 0, 1.45, 0.6), hammer: act('hammering', 0, 0.958, 0.3), bash: act('shield-oneshot', 0, 0.79, 0.17), cheer: act('cheer-two-arms', 0, 1.567, 0.5, { fps: 16 }), cheer1: act('cheer-one-arms', 0, 2.15, 0.5, { fps: 14 }),
  fallKnees: fall('death-a', 1.6, 3.9), fallBlown: fall('death-b', 0, 1.5), fallFlat: fall('death-c', 0, 2.1), fallSit: fall('death-d', 0.75, 2.167), fallSpin: fall('death-spin-rm', 0.4, 3.1), rise: fall('zombie-rise', 1.2, 3.75, { ground: 1 }),
};
