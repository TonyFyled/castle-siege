import { inject } from '@vercel/analytics';
import { Game } from '@core/game.js';
import { createWorld } from '@world/index.js';
import { createProps } from '@props/index.js';
import { createFx } from '@fx/index.js';
import { createDefense } from '@defense/index.js';
import { createEnemies } from '@enemies/index.js';
import { createEconomy } from '@economy/index.js';
import { createProgress } from '@progress/index.js';
import { createFactions } from '@factions/index.js';
import { createArmy } from '@army/index.js';
import { createHeroes } from '@heroes/index.js';
import { createEvents } from '@events/index.js';

const bar = document.getElementById('boot-bar'), label = document.getElementById('boot-label'), boot = document.getElementById('boot');
const progress = (f, text) => { if (bar) bar.style.transform = `scaleX(${f})`; if (label) label.textContent = text; return new Promise((r) => setTimeout(r, 16)); };
async function main() {
  // Initialize Vercel Analytics
  inject();
  await progress(0.05, 'Grinding pigments and quarrying stone');
  const game = (window.__game = new Game(document.getElementById('view')));
  await progress(0.15, 'Raising the fortress');
  game.attach('world', await createWorld(game));
  await progress(0.35, 'Stocking the bailey');
  game.attach('props', await createProps(game));
  await progress(0.45, 'Lighting the braziers');
  const F = await createFx(game); game.attach('fx', F.fx); game.attach('audio', F.audio);
  await progress(0.6, 'Drilling the garrison');
  const D = await createDefense(game); game.attach('damage', D.damage); game.attach('projectiles', D.projectiles); game.attach('defense', D.defense);
  await progress(0.75, 'The enemy musters beyond the hills');
  game.attach('enemies', await createEnemies(game));
  await progress(0.88, 'Opening the war ledger');
  const E = await createEconomy(game); for (const k of ['state', 'economy', 'waves', 'build', 'ui']) game.attach(k, E[k]);
  await progress(0.9, 'Calling the captains');
  game.attach('progress', await createProgress(game)); game.attach('factions', await createFactions(game)); game.attach('army', await createArmy(game)); game.attach('hero', await createHeroes(game)); game.attach('events', await createEvents(game));
  game.attach('cameraCtl', F.cameraCtl); game.attach('post', F.post);      // camera + post run last
  for (const m of game.managers) if (m.postInit) await m.postInit();       // every manager exists now; subscribe to events here
  await progress(0.95, 'Tempering steel'); game.resize();
  // compile every shader up front so the first battle does not stutter
  try { if (!game.params.has('nocompile')) await game.renderer.compileAsync(game.scene, game.camera); } catch (e) { console.warn('precompile skipped', e); }
  await progress(1, 'To arms');
  game.start(); game.ready = true; if (boot) { boot.classList.add('done'); setTimeout(() => boot.remove(), 900); }
}
main().catch((e) => { console.error(e); if (label) { label.textContent = 'The siege could not begin: ' + e.message; label.classList.add('err'); } });
