import { fbm2, noise2 } from '@core/utils.js';
// ---- tiny DOM helpers. Writers cache their last value so unchanged frames never touch the document.
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'html') e.innerHTML = v; else if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
  for (const c of kids.flat(9)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
export const txt = (e, s) => { s = String(s); if (e._t !== s) { e._t = s; e.textContent = s; } };
export const html = (e, s) => { if (e._h !== s) { e._h = s; e.innerHTML = s; } };
export const cls = (e, n, on) => { const c = (e._c ||= {}); on = !!on; if (c[n] !== on) { c[n] = on; e.classList.toggle(n, on); } };
export const sty = (e, p, v) => { const c = (e._s ||= {}); if (c[p] !== v) { c[p] = v; e.style.setProperty(p, v); } };
export const attr = (e, k, v) => { const c = (e._a ||= {}); v = String(v); if (c[k] !== v) { c[k] = v; e.setAttribute(k, v); } };
export const num = (n) => Math.round(n).toLocaleString('en-US');

// ---- one shared tooltip. tip(el, () => html)
const tips = new WeakMap(); let tipEl = null, tipFor = null, tipTimer = 0;
export function tip(el, fn) { tips.set(el, fn); return el; }
export function installTooltip(root) {
  tipEl = h('div', { class: 'tip', role: 'tooltip', id: 'cs-tip' }); root.append(tipEl);
  const find = (t) => { while (t && t !== root) { if (tips.has(t)) return t; t = t.parentElement; } return null; };
  root.addEventListener('pointerover', (e) => { const t = find(e.target); if (t !== tipFor) { hideTip(); if (t) { tipFor = t; tipTimer = setTimeout(() => showTip(t), 180); } } });
  root.addEventListener('pointerleave', hideTip); root.addEventListener('pointerout', (e) => { if (!find(e.relatedTarget)) hideTip(); });
  root.addEventListener('focusin', (e) => { const t = find(e.target); if (t && t.matches(':focus-visible')) { hideTip(); tipFor = t; showTip(t); } }); root.addEventListener('focusout', hideTip);
}
export function hideTip() { clearTimeout(tipTimer); tipFor = null; if (tipEl) tipEl.classList.remove('on'); }
export function refreshTip() { if (tipFor && tipEl.classList.contains('on')) { if (!tipFor.isConnected) hideTip(); else tipEl.innerHTML = tips.get(tipFor)() || ''; } }
function showTip(t) {
  const s = tips.get(t)(); if (!s || !t.isConnected) return; tipEl.innerHTML = s; tipEl.classList.add('on'); const r = t.getBoundingClientRect(), b = tipEl.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  let x = r.left + r.width / 2 - b.width / 2, y = r.top > H / 2 ? r.top - b.height - 12 : r.bottom + 12; if (r.height > 160 || y < 6) { y = r.top; x = r.left > W / 2 ? r.left - b.width - 12 : r.right + 12; }
  tipEl.style.left = Math.round(Math.max(8, Math.min(W - b.width - 8, x))) + 'px'; tipEl.style.top = Math.round(Math.max(8, Math.min(H - b.height - 8, y))) + 'px';
}
let clicker = () => {}; export const setClickSound = (fn) => { clicker = fn; };
// real button; loses focus after a mouse click so Space and Enter keep belonging to the game
export function button(cl, label, inner, onclick, extra = {}) {
  const b = h('button', { type: 'button', class: cl, 'aria-label': label, html: inner, ...extra });
  b.addEventListener('click', (e) => { if (e.detail > 0) b.blur(); if (b.getAttribute('aria-disabled') !== 'true') clicker(); onclick(e); }); return b;
}

// ============================================================================
// Baked materials: oak planks, vellum and a blackened-iron nine-slice frame. Painted once into canvases, used from CSS.
// ============================================================================
function paint(w, hh, fn) { const c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'), I = x.createImageData(w, hh), d = I.data; for (let j = 0, k = 0; j < hh; j++) for (let i = 0; i < w; i++, k += 4) { const p = fn(i, j); d[k] = p[0]; d[k + 1] = p[1]; d[k + 2] = p[2]; d[k + 3] = p[3] ?? 255; } x.putImageData(I, 0, 0); return [c, x]; }
const url = (c) => `url(${c.toDataURL('image/png')})`;
// blend the last `b` pixels into the wrapped start so the tile repeats without a seam
const wrap = (n, w, hh, b) => (x, y) => { const s = (v, L) => { const t = (v - L + b) / b; return t <= 0 ? 0 : t * t * (3 - 2 * t); }, u = s(x, w), v = hh ? s(y, hh) : 0; let r = n(x, y); if (u) r += (n(x - w, y) - r) * u; if (v) { let q = n(x, y - hh); if (u) q += (n(x - w, y - hh) - q) * u; r += (q - r) * v; } return r; };
export function bakeTextures(target) {
  const o = [0, 0, 0, 255], PL = 74; const grain = wrap((x, y) => { const off = Math.floor(y / PL) * 211.7, wp = fbm2(x * 0.006 + off, y * 0.03, 3) * 26; return 0.42 * noise2(x * 0.011 + off, (y + wp) * 0.42) + 0.22 * (noise2(x * 0.045 + off, y * 1.35) - 0.5); }, 592, 0, 70), blot = wrap((x, y) => 0.24 * fbm2(x * 0.009, y * 0.009, 5) - 0.2 * Math.max(0, fbm2(x * 0.016 + 40, y * 0.016 + 9, 4) - 0.6), 480, 480, 90);
  const [oak] = paint(592, 296, (x, y) => {
    const pl = Math.floor(y / PL), v = y - pl * PL, off = pl * 211.7, pore = noise2(x * 0.09 + off, y * 2.1);
    let L = 0.60 + grain(x, y) + (pore > 0.82 ? -0.16 : 0) + (noise2(pl * 9.1, 3.3) - 0.5) * 0.22; const seam = Math.min(v, PL - v); if (seam < 1) L *= 0.28; else if (seam < 3) L *= 0.74 + (v < 3 ? 0.42 : 0);
    o[0] = 45 * L; o[1] = 31.5 * L; o[2] = 21.5 * L; return o;
  });
  const [vel, vx] = paint(480, 480, (x, y) => {
    const a = blot(x, y), b = noise2(x * 0.5, y * 0.09), c = noise2(x * 0.11, y * 0.7); const L = 0.85 + a + 0.045 * (b - 0.5) + 0.04 * (c - 0.5);
    o[0] = 218 * L; o[1] = 197 * L - 3; o[2] = 154 * (L * 1.25 - 0.24); return o;
  });
  vx.globalAlpha = 0.05; vx.strokeStyle = '#4a2f17'; for (let i = 0; i < 60; i++) { const x = (i * 137.5) % 480, y = (i * 71.3) % 480; vx.beginPath(); vx.moveTo(x, y); vx.quadraticCurveTo(x + 14, y + ((i % 7) - 3), x + 22 + (i % 13), y + ((i % 5) - 2) * 2); vx.stroke(); }
  // iron frame: 144 px, slice 48
  const S = 144, C = 48, f = document.createElement('canvas'); f.width = f.height = S; const x = f.getContext('2d');
  const iron = (path) => { x.save(); x.beginPath(); path(); x.closePath(); x.clip(); for (let j = 0; j < S; j += 1) for (let i = 0; i < S; i += 1) { const n = fbm2(i * 0.16, j * 0.16, 3), m = noise2(i * 0.9, j * 0.9); const L = 26 + n * 40 + m * 9; x.fillStyle = `rgb(${L * 1.05 | 0},${L | 0},${L * 0.94 | 0})`; x.fillRect(i, j, 1, 1); } x.restore(); x.beginPath(); path(); x.closePath(); x.lineWidth = 1.5; x.strokeStyle = 'rgba(5,4,3,.95)'; x.stroke(); };
  const T = 11, k = 26;                               // strap thickness, chamfer
  iron(() => { x.moveTo(1, 1); x.lineTo(S - k, 1); x.lineTo(S - 1, k); x.lineTo(S - 1, S - 1); x.lineTo(k * 0.7, S - 1); x.lineTo(1, S - k * 0.7); x.closePath(); x.moveTo(T, T); x.lineTo(T, S - k * 0.7 - 5); x.lineTo(k * 0.7 + 5, S - T); x.lineTo(S - T, S - T); x.lineTo(S - T, k + 5); x.lineTo(S - k - 5, T); });
  // corner plates
  iron(() => { x.moveTo(1, 1); x.lineTo(34, 1); x.quadraticCurveTo(31, 12, 24, 15); x.quadraticCurveTo(26, 24, 15, 24); x.quadraticCurveTo(12, 31, 1, 34); });
  iron(() => { x.moveTo(S - 1, S - 1); x.lineTo(S - 32, S - 1); x.quadraticCurveTo(S - 28, S - 13, S - 18, S - 18); x.quadraticCurveTo(S - 13, S - 28, S - 1, S - 32); });
  const hl = (a) => { x.beginPath(); for (let i = 0; i < a.length; i += 2) i ? x.lineTo(a[i], a[i + 1]) : x.moveTo(a[0], a[1]); x.stroke(); };
  x.lineWidth = 1.2; x.strokeStyle = 'rgba(196,180,150,.34)'; hl([35, 2.6, S - k, 2.6, S - 3, k + 1]); hl([2.6, 35, 2.6, S - k * 0.7]); hl([3, 3, 32, 3]); hl([3, 3, 3, 32]); x.strokeStyle = 'rgba(196,180,150,.16)'; hl([k * 0.7 + 5, S - T + 1.5, S - 34, S - T + 1.5]); hl([S - T + 1.5, k + 5, S - T + 1.5, S - 34]);
  for (const [cx, cy, r] of [[11, 11, 4.6], [S - 11, S - 11, 4.6], [S - 17, 17, 3.2]]) { const g = x.createRadialGradient(cx - r * 0.4, cy - r * 0.5, 0.3, cx, cy, r); g.addColorStop(0, '#a4967c'); g.addColorStop(0.45, '#54493c'); g.addColorStop(1, '#17130f'); x.fillStyle = 'rgba(0,0,0,.6)'; x.beginPath(); x.arc(cx + 0.8, cy + 1.2, r + 0.9, 0, 7); x.fill(); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  target.style.setProperty('--tx-oak', url(oak)); target.style.setProperty('--tx-vellum', url(vel)); target.style.setProperty('--tx-frame', url(f)); void C;
}
