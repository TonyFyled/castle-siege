import { EV } from '@core/events.js';
import { createSave } from './save.js';
import { createKingdom } from './kingdom.js';
import { createPowers } from './powers.js';
import { createSiege } from './siege.js';
import { createHeraldry } from './heraldry.js';
import { createRealm, defineSounds } from './ui/realm.js';
// ============================================================================
// PROGRESSION — game.progress: the public face of everything that outlives a siege. Rules: kingdom.js · memory: save.js · the siege that waits: siege.js · pages: ui/
// ============================================================================
export async function createProgress(game) {
  const { bus } = game, heard = []; defineSounds(game.audio); let realm = null, saveT = 0;
  const tell = (kind, data) => (realm ? realm.tell(kind, data) : heard.push([kind, data]));      // deeds may be noticed before the pages exist
  const save = createSave({ onChange: () => bus.emit(EV.PROGRESS, {}), onAdopt: () => { K?.adopted(); heraldry.apply(); } }), K = createKingdom(game, save, tell), powers = createPowers(game, K, tell), heraldry = createHeraldry(game, () => save.data.banner), siege = createSiege(game, K, powers, save);
  const P = {
    // ---- for the other systems (CONTRACTS.md §4)
    get renown() { return save.data.renown; }, addRenown: (n, reason = 'A gift', o = {}) => K.earn(n, reason, o.src || 'other', !!o.flat), isUnlocked: K.unlocked, unlockHint: (kind, id) => { const s = K.state(kind, id); return s.open ? '' : s.text; },
    research: K.research, loadout: K.loadout, heroData: (id) => save.hero(id), saveHero: () => save.flush(), store: (key, defaults) => save.bag(key, defaults), save: () => save.flush(), grant: K.grant,
    get difficulty() { return K.difficulty; }, difficultyPicker: () => realm.difficultyPicker(), loadoutStrip: (hero) => realm.loadoutStrip(hero), unlockButton: (kind, id) => realm.unlockButton(kind, id),
    relics: K.relics, items: K.items, heraldry, applyHeraldry: () => heraldry.apply(true),
    // ---- for the pages and the tests
    kingdom: K, memory: save, powers, siege, get run() { return K.run; }, get realm() { return realm; }, heroBag: K.heroBag,
    postInit() { realm = createRealm(game, P, save, K, powers, heraldry); K.listen(); powers.listen(); siege.listen(); realm.listen(); for (const [k, d] of heard.splice(0)) realm.tell(k, d); heraldry.apply(); },
    // heroes and other systems change their own bags in place: look for differences now and then, never every step
    fixedUpdate(h) { K.fixedUpdate(h); if (K.run) powers.fixedUpdate(h); }, update(dt, real) { siege.update(real); realm?.update(dt, real); if ((saveT += real) > 5) { saveT = 0; save.flush(); } }, reset() { powers.reset(); realm?.reset(); },
  };
  return P;
}
