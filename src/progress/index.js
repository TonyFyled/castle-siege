// stub until the progression system is published
export async function createProgress(game) {
  const P = { renown: 0, addRenown() { return 0; }, isUnlocked: () => true, unlockHint: () => '', research: { level: () => 0, has: () => false }, loadout: () => ({ weapon: null, armour: null, accessory: null, relic: null }), heroData: (id, init) => (P._h ||= {})[id] ||= { ...init }, saveHero() {}, store: (key, init) => (P._s ||= {})[key] ||= { ...init }, save() {} };
  void game; return P;
}
