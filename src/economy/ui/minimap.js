import * as THREE from 'three';
import { CORNERS, GATE, KEEP, WORLD, ROAD, PLATEAU_Y } from '@core/config.js';
import { fbm2 } from '@core/utils.js';
import { h } from './dom.js';
// ============================================================================
// MINIMAP — an inked chart. The land is drawn once; walls, foes and the camera wedge are redrawn 8 times a second.
// ============================================================================
const R = 172, S = 208;                              // half extent in metres, css pixels of the drawing surface
export function createMinimap(game, root, ui) {
  const dpr = Math.min(2, window.devicePixelRatio || 1) * 1.25, N = Math.round(S * dpr), cv = h('canvas', { width: N, height: N, 'aria-hidden': 'true' }), box = h('button', { type: 'button', class: 'map', 'aria-label': 'Battle map. Click to look there' }, cv), x = cv.getContext('2d'); root.append(box);
  const land = document.createElement('canvas'); land.width = land.height = N; const k = N / (2 * R), X = (wx) => (wx + R) * k, Y = (wz) => (wz + R - 14) * k; let t = 0;
  function line(c, pts, close) { c.beginPath(); pts.forEach((p, i) => { const px = X(p[0]), py = Y(p[1]); i ? c.lineTo(px, py) : c.moveTo(px, py); }); if (close) c.closePath(); }
  function smooth(c, pts) { c.beginPath(); c.moveTo(X(pts[0][0]), Y(pts[0][1])); for (let i = 1; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1]; c.quadraticCurveTo(X(a[0]), Y(a[1]), X((a[0] + b[0]) / 2), Y((a[1] + b[1]) / 2)); } const l = pts[pts.length - 1]; c.lineTo(X(l[0]), Y(l[1])); }
  function drawLand() {
    const c = land.getContext('2d'), I = c.createImageData(N, N), d = I.data, hAt = game.world.heightAt;
    const step = 3, G = Math.ceil(N / step) + 2, H = new Float32Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) H[j * G + i] = hAt((i * step) / k - R, (j * step) / k - R + 14);
    for (let j = 0, q = 0; j < N; j++) for (let i = 0; i < N; i++, q += 4) { const a = (j / step) | 0, b = (i / step) | 0, h0 = H[a * G + b], sl = h0 - H[(a + 1) * G + b + 1], n = fbm2(i * 0.022, j * 0.022, 4); let L = 0.86 + 0.2 * n - Math.max(-0.1, Math.min(0.26, sl * 0.075)); const e = Math.hypot(i / N - 0.5, j / N - 0.5); L *= 1 - Math.max(0, e - 0.4) * 0.7; d[q] = 206 * L; d[q + 1] = 184 * L; d[q + 2] = 140 * L; d[q + 3] = 255; }
    c.putImageData(I, 0, 0); c.lineCap = c.lineJoin = 'round'; c.strokeStyle = 'rgba(74,96,104,.55)'; c.lineWidth = WORLD.riverHalfWidth * 1.5 * k; smooth(c, WORLD.river); c.stroke(); c.strokeStyle = 'rgba(38,52,60,.5)'; c.lineWidth = 1; for (const o of [-1, 1]) { c.save(); c.translate(o * WORLD.riverHalfWidth * 0.75 * k, 0); smooth(c, WORLD.river); c.stroke(); c.restore(); }
    c.strokeStyle = 'rgba(92,60,30,.55)'; c.lineWidth = 3.2 * k; c.setLineDash([5 * k, 4 * k]); smooth(c, ROAD.slice(0, 8)); c.stroke(); c.setLineDash([]);
    // hachures around the castle hill
    c.strokeStyle = 'rgba(70,44,22,.5)'; c.lineWidth = 1.1; for (let i = 0; i < 90; i++) { const a = (i / 90) * 6.283, r0 = 64 + 5 * Math.sin(i * 2.3), r1 = r0 + 7 + 5 * Math.abs(Math.sin(i * 1.7)); c.beginPath(); c.moveTo(X(Math.cos(a) * r0), Y(Math.sin(a) * r0 - 5)); c.lineTo(X(Math.cos(a) * r1), Y(Math.sin(a) * r1 - 5)); c.stroke(); }
    line(c, CORNERS.map((q) => [q.x, q.z]), true); c.fillStyle = 'rgba(120,88,54,.28)'; c.fill();
  }
  const ndc = [[-1, -1], [1, -1], [1, 1], [-1, 1]], p = new THREE.Vector3();
  function draw() {
    const W = game.world; x.drawImage(land, 0, 0); x.lineCap = 'round';
    for (const w of W.walls) { const f = w.hp / w.maxHp; x.strokeStyle = w.breached ? 'rgba(150,30,20,.35)' : f > 0.7 ? '#2b1b10' : f > 0.35 ? '#a85a18' : '#a51f16'; x.lineWidth = 3.4 * k * (w.breached ? 0.8 : 1.1); x.beginPath(); x.moveTo(X(w.def.a.x), Y(w.def.a.z)); x.lineTo(X(w.def.b.x), Y(w.def.b.z)); x.stroke(); }
    x.fillStyle = '#2b1b10'; for (const c of CORNERS) { x.beginPath(); x.arc(X(c.x), Y(c.z), c.r * k * 1.05, 0, 7); x.fill(); } const gf = W.gate.hp / W.gate.maxHp; x.fillStyle = W.gate.breached ? '#a51f16' : gf > 0.7 ? '#2b1b10' : gf > 0.35 ? '#a85a18' : '#a51f16'; x.fillRect(X(-9), Y(GATE.z - 4), 18 * k, 8 * k);
    const kf = W.keep.hp / W.keep.maxHp; x.fillStyle = '#2b1b10'; x.fillRect(X(KEEP.x - 9.5), Y(KEEP.z - 9.5), 19 * k, 19 * k); x.fillStyle = kf > 0.5 ? '#c9b27c' : '#b8321f'; const ks = 11 * k; x.fillRect(X(KEEP.x) - ks / 2, Y(KEEP.z) - ks / 2, ks, ks);
    for (const s of game.defense.structures) { const px = X(s.position.x), py = Y(s.position.z), r = 4.2 * k; x.fillStyle = '#f0e2bd'; x.strokeStyle = '#1d120a'; x.lineWidth = 1.6; x.beginPath(); if (s.type === 'archer') { x.moveTo(px, py - r * 1.25); x.lineTo(px + r * 1.1, py + r); x.lineTo(px - r * 1.1, py + r); x.closePath(); } else if (s.type === 'cannon') x.rect(px - r, py - r, r * 2, r * 2); else if (s.type === 'ballista') { x.moveTo(px - r * 1.3, py - r * 0.5); x.lineTo(px + r * 1.3, py - r * 0.5); x.lineTo(px, py + r * 1.3); x.closePath(); } else if (s.type === 'beacon') { x.arc(px, py, r, 0, 7); x.moveTo(px, py - r * 1.7); x.lineTo(px, py - r); } else if (s.type === 'mage') { x.moveTo(px, py - r * 1.4); x.lineTo(px + r * 1.2, py); x.lineTo(px, py + r * 1.4); x.lineTo(px - r * 1.2, py); x.closePath(); } else { x.moveTo(px - r, py - r * 0.7); x.lineTo(px + r, py + r * 0.7); x.moveTo(px + r, py - r * 0.7); x.lineTo(px - r, py + r * 0.7); x.stroke(); continue; } x.fill(); x.stroke(); }
    // friends: soldiers in royal blue, allies paler, the hero as a gold star
    const F = game.defenders.list; for (let i = 0; i < F.length; i++) { const e = F[i]; if (!e.alive || e.kind === 'hero') continue; const px = X(e.position.x), py = Y(e.position.z), r = 1.9 * k; x.fillStyle = e.kind === 'soldier' ? '#1f4f9a' : e.kind === 'cargo' ? '#c98a1c' : '#5d8fb0'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); if (e.selected) { x.strokeStyle = '#fff6d6'; x.lineWidth = 1.3; x.stroke(); } }
    const L = game.enemies.getActiveEnemies(); for (let i = 0; i < L.length; i++) { const e = L[i]; if (!e.alive) continue; const px = X(e.position.x), py = Y(e.position.z), r = e.boss ? 5.5 * k : e.kind === 'siege' ? 3.6 * k : 2 * k; x.fillStyle = '#b01c12'; if (e.kind === 'siege') x.fillRect(px - r, py - r, r * 2, r * 2); else { x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); } if (e.boss) { x.strokeStyle = '#2a0503'; x.lineWidth = 1.5; x.stroke(); } }
    for (let i = 0; i < F.length; i++) { const e = F[i]; if (e.kind !== 'hero' || !e.alive) continue; const px = X(e.position.x), py = Y(e.position.z), r = 5.4 * k; x.beginPath(); for (let j = 0; j < 10; j++) { const a = (j / 10) * 6.283 - 1.571, q = j % 2 ? r * 0.45 : r; j ? x.lineTo(px + Math.cos(a) * q, py + Math.sin(a) * q) : x.moveTo(px + Math.cos(a) * q, py + Math.sin(a) * q); } x.closePath(); x.fillStyle = '#ffcf5a'; x.fill(); x.strokeStyle = '#2b1405'; x.lineWidth = 1.5; x.stroke(); }
    // what the camera sees
    const C = game.camera; x.beginPath(); for (let i = 0; i < 4; i++) { p.set(ndc[i][0], ndc[i][1], 0.5).unproject(C).sub(C.position).normalize(); let d = p.y < -0.02 ? (PLATEAU_Y * 0.6 - C.position.y) / p.y : 420; if (!(d > 0) || d > 420) d = 420; const wx = C.position.x + p.x * d, wz = C.position.z + p.z * d; i ? x.lineTo(X(wx), Y(wz)) : x.moveTo(X(wx), Y(wz)); } x.closePath(); x.fillStyle = 'rgba(255,246,214,.16)'; x.fill(); x.strokeStyle = 'rgba(255,248,225,.9)'; x.lineWidth = 1.5; x.stroke();
  }
  const go = (e) => { const r = cv.getBoundingClientRect(), wx = ((e.clientX - r.left) / r.width) * 2 * R - R, wz = ((e.clientY - r.top) / r.height) * 2 * R - R + 14; ui.focus(p.set(wx, game.world.heightAt(wx, wz), wz).clone(), 0); };
  let drag = false; box.addEventListener('pointerdown', (e) => { if (e.button) return; drag = true; go(e); }); box.addEventListener('pointermove', (e) => { if (drag) go(e); }); addEventListener('pointerup', () => { if (drag) { drag = false; box.blur(); } });
  drawLand(); return { update(rdt) { if ((t -= rdt) > 0) return; t = 0.125; draw(); }, draw };
}
