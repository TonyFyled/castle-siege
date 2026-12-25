// Chalk: hand-made letter strokes and a stamping brush with tooth, used for the 1956 board.
import * as THREE from 'three';
import { rng, fbmField, canvas } from '../core/util.js';
const G = { // x-height 1, baseline 0, y up. each glyph: advance, strokes
  b: [.92, [[.12, 2.1], [.09, 1.1], [.08, .04]], [[.08, .5], [.34, .98], [.68, .86], [.76, .45], [.55, .05], [.25, -.01], [.08, .16]]],
  a: [.98, [[.74, .84], [.46, 1.0], [.13, .8], [.05, .4], [.24, .02], [.5, .1], [.74, .5]], [[.77, 1.0], [.74, .5], [.78, .1], [.92, .02]]],
  c: [.86, [[.72, .8], [.46, 1.0], [.13, .78], [.05, .4], [.25, .02], [.55, .02], [.78, .2]]],
  k: [.88, [[.12, 2.05], [.1, 1], [.09, 0]], [[.70, 1.0], [.42, .68], [.12, .46]], [[.26, .56], [.48, .26], [.8, -.02]]],
  y: [.92, [[.08, 1.0], [.13, .5], [.34, .26], [.6, .42], [.76, .74]], [[.80, 1.02], [.74, .2], [.6, -.6], [.32, -.9], [.04, -.66]]],
  s: [.78, [[.64, .84], [.42, 1.0], [.16, .9], [.17, .66], [.42, .5], [.64, .3], [.52, .05], [.26, -.01], [.04, .15]]],
  e: [.88, [[.09, .47], [.42, .53], [.71, .66], [.6, .94], [.35, 1.0], [.1, .76], [.05, .4], [.25, .03], [.52, .01], [.8, .2]]],
  p: [.92, [[.1, 1.02], [.1, 0], [.08, -.98]], [[.1, .66], [.35, 1.0], [.66, .9], [.77, .5], [.56, .07], [.3, 0], [.1, .2]]],
  t: [.80, [[.38, 1.72], [.35, .6], [.42, .1], [.66, .06]], [[.02, 1.1], [.34, 1.12], [.72, 1.17]]],
  m: [1.32, [[.08, 1.0], [.1, .5], [.1, 0]], [[.1, .58], [.3, .96], [.52, .9], [.57, .5], [.57, 0]], [[.57, .58], [.78, .96], [1.02, .9], [1.06, .45], [1.09, .08], [1.22, .02]]],
  r: [.70, [[.1, 1.02], [.12, .5], [.12, 0]], [[.12, .55], [.3, .9], [.62, .98]]], ' ': [.62]
};
// strokes: list of {pts:[[x,y]..] px, w}
export function chalkLayer(W, H, seed, build) {
  const r = rng(seed), layer = canvas(W, H, (g) => {
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = '#fff';
    const pen = {
      r,
      stroke(pts, w = 7, a = 1, close = false) { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], 0)), close, 'centripetal'); const L = c.getLength(), n = Math.max(6, L / 2.2 | 0); const s1 = r() * 9, s2 = r() * 9;
        for (let i = 0; i <= n; i++) { const k = i / n, p = c.getPointAt(k); const press = .82 + .18 * Math.sin(k * 7 + s1) - .22 * Math.pow(k, 8); const ww = w * press; g.globalAlpha = a * (.75 + .25 * press) * (.8 + r() * .2);
          const x = p.x + Math.sin(k * L * .03 + s2) * w * .12 + (r() - .5) * w * .16, y = p.y + Math.cos(k * L * .027 + s1) * w * .12 + (r() - .5) * w * .16;
          g.save(); g.translate(x, y); g.rotate(-.6); g.fillRect(-ww / 2, -ww * .36, ww, ww * .72); g.restore() } g.globalAlpha = 1 },
      line(x0, y0, x1, y1, w, a) { const mx = (x0 + x1) / 2 + (r() - .5) * 8, my = (y0 + y1) / 2 + (r() - .5) * 8; this.stroke([[x0, y0], [mx, my], [x1, y1]], w, a) },
      box(x, y, w, h, lw, a) { const j = () => (r() - .5) * 9; this.line(x + j(), y + j(), x + w + 6, y + j(), lw, a); this.line(x + w + j(), y - 4, x + w + j(), y + h + 5, lw, a); this.line(x + w + 4, y + h + j(), x + j(), y + h + j(), lw, a); this.line(x + j(), y + h + 4, x + j(), y - 3, lw, a) },
      arrow(pts, w, a) { this.stroke(pts, w, a); const n = pts.length, [x1, y1] = pts[n - 1], [x0, y0] = pts[n - 2], th = Math.atan2(y1 - y0, x1 - x0), s = w * 4.4; for (const d of [2.6, -2.6]) this.stroke([[x1 + 1, y1], [x1 + Math.cos(th + d) * s * .5, y1 + Math.sin(th + d) * s * .5], [x1 + Math.cos(th + d) * s, y1 + Math.sin(th + d) * s]], w, a) },
      circle(x, y, R, w, a) { const p = [], o = r() * 6; for (let i = 0; i <= 11; i++) { const t = o + i / 10.4 * Math.PI * 2; p.push([x + Math.cos(t) * R * (1 + (r() - .5) * .05), y + Math.sin(t) * R * (1 + (r() - .5) * .05)]) } this.stroke(p, w, a) },
      scribble(x, y, len, h, w, a) { const p = []; for (let i = 0; i <= len / (h * .55); i++) p.push([x + i * h * .55, y + (i % 2 ? -1 : 1) * h * (.18 + r() * .32)]); this.stroke(p, w, a) },      // a line of illegible working
      text(str, x, y, s, w, slant = .10) { let cx = x; const out = []; for (const ch of str) { const [adv, ...st] = G[ch]; const dy = (r() - .5) * s * .10, sc = s * (1 + (r() - .5) * .07); for (const k of st) this.stroke(k.map(([a, b]) => [cx + (a + b * slant) * sc, y + dy - b * sc]), w); cx += adv * s * 1.10; out.push(cx) } return cx }
    }; build(pen, g) });
  // tooth of the slate: bite holes out of every stroke
  const n = 512, f = fbmField(n, seed + 3, 128, 3), f2 = fbmField(n, seed + 5, 12, 4); const tooth = canvas(n, n, (g) => { const im = g.createImageData(n, n); for (let i = 0; i < f.length; i++) { const v = Math.min(1, Math.max(0, (f[i] - .30 + (f2[i] - .5) * .32) * 5.2)); im.data.set([255, 255, 255, 40 + 215 * v], i * 4) } g.putImageData(im, 0, 0) });
  const g = layer.getContext('2d'); const dust = canvas(W, H, (d) => { d.filter = 'blur(9px)'; d.globalAlpha = .16; d.drawImage(layer, 0, 0) });
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = g.createPattern(tooth, 'repeat'); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; g.drawImage(dust, 0, 0); return layer;
}
export function slate(g, W, H, seed) { // board ground with wiped chalk clouds
  g.fillStyle = '#1d2422'; g.fillRect(0, 0, W, H); const n = 256, f = fbmField(n, seed, 3, 6), r = rng(seed); const cl = canvas(n, n, (c) => { const im = c.createImageData(n, n); for (let i = 0; i < f.length; i++) im.data.set([225, 232, 228, Math.max(0, f[i] - .38) * 120], i * 4); c.putImageData(im, 0, 0) });
  g.imageSmoothingQuality = 'high'; g.drawImage(cl, 0, 0, W, H); g.save(); g.filter = 'blur(14px)'; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(215,225,220,${.012 + r() * .028})`; g.lineWidth = 60 + r() * 70; const x = r() * W, y = r() * H, a = (r() - .5) * .8; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 200, y + a * 150 - 40, x + 260 + r() * 500, y + a * 300); g.stroke() } g.restore();
}
