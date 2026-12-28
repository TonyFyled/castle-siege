import { Figure } from './figure.js';
import * as warlord from './model-warlord.js';
export async function createHeroes(game) { const api = { active: null, controlling: false, id: null, lab: (id, gear) => { const f = new Figure(game, id, { warlord }[id], gear); return f; } }; return api; }
