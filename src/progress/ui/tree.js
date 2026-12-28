import { NODES, BOUGHS, nodeById } from '../tree.js';
import { compare, num } from '../words.js';
// ============================================================================
// THE TECHNOLOGY TREE — a page out of an illuminated book: one oak drawn in ink, four boughs, a painted medallion for every study.
// What is known is gilded: gold runs through the bough, leaves come out, the medallion is enamelled.
// ============================================================================
const NS = 'http://www.w3.org/2000/svg', W = 1600, SIDE = 36, TOP = 52, H = 968, Y = (y) => 142 + (y - 236) * 1.185, BASE = 846, R = 43;
const ENAMEL = { mil: ['#9a2c20', '#5a130d'], eng: ['#9a6420', '#57360c'], arc: ['#3c4f9c', '#1c2654'], eco: ['#4f7530', '#263d13'] };
const LEAF = { mil: ['#8a3a22', '#a4622a', '#6f7a2c'], eng: ['#9a7a24', '#7c8a2e', '#b08a30'], arc: ['#4a6a7c', '#5f7f4a', '#6a5a94'], eco: ['#4f7a2a', '#7a9430', '#3f6a2c'] };
const el = (tag, a = {}, ...kids) => { const n = document.createElementNS(NS, tag); for (const k in a) n.setAttribute(k, a[k]); n.append(...kids); return n; };
const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
const f1 = (x) => x.toFixed(1);
// ---- geometry: a bough is a cubic curve with a body that thins out
const at = (b, t) => { const u = 1 - t; return [u * u * u * b[0] + 3 * u * u * t * b[2] + 3 * u * t * t * b[4] + t * t * t * b[6], u * u * u * b[1] + 3 * u * u * t * b[3] + 3 * u * t * t * b[5] + t * t * t * b[7]]; };
const dir = (b, t) => { const p = at(b, Math.max(0, t - 0.01)), q = at(b, Math.min(1, t + 0.01)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
const line = (b) => `M${f1(b[0])} ${f1(b[1])}C${b.slice(2).map(f1).join(' ')}`;
function body(b, w0, w1, rand, n = 14) { const L = [], Q = []; for (let i = 0; i <= n; i++) { const t = i / n, [x, y] = at(b, t), [dx, dy] = dir(b, t), w = (w0 + (w1 - w0) * t ** 0.8) / 2 * (1 + (rand() - 0.5) * 0.28); L.push([x - dy * w, y + dx * w]); Q.push([x + dy * w, y - dx * w]); } const P = [...L, ...Q.reverse()]; return 'M' + P.map((p) => p.map(f1).join(' ')).join('L') + 'Z'; }
function grain(b, w0, w1, rand) { let d = ''; for (const s of [-0.28, 0.02, 0.3]) { const a = 0.04 + rand() * 0.2, z = a + 0.3 + rand() * 0.45; for (let i = 0; i <= 6; i++) { const t = Math.min(0.97, a + (z - a) * i / 6), [x, y] = at(b, t), [dx, dy] = dir(b, t), o = (w0 + (w1 - w0) * t) * s; d += `${i ? 'L' : 'M'}${f1(x - dy * o)} ${f1(y + dx * o)}`; } } return d; }
const LEAFPATH = 'M0 0C1-3 0-5-3-6c3-1 3.5-3 1.5-5.5C1-12 2-13.5 1.6-16.5 4-14.5 5-14.8 5.4-17.6c2 2.4 2.6 3 4.6 1-.4 2.8.6 3.6 3 3.4-1.8 2.4-.8 3.8 1.6 4.4-2.8 1-3 2.6-1 4.6C10-4 7-2 0 0z';

export function createTree(game, P, ui, { onCount }) {
  const { h, button } = ui.dom, R0 = P.research; let sel = 'mil_swords', k = 1, ox = 0, oy = 0, celebrate = null; const nodes = new Map(), edges = [];
  const svg = el('svg', { viewBox: `${-SIDE} ${TOP} ${W + SIDE * 2} ${H}`, class: 'pg-oak', 'aria-hidden': 'true' });
  svg.innerHTML = `<defs><linearGradient id="pg-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe39a"/><stop offset=".45" stop-color="#d9a032"/><stop offset=".7" stop-color="#f6d680"/><stop offset="1" stop-color="#a86f1c"/></linearGradient>
    <linearGradient id="pg-bark" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7a5a34"/><stop offset=".5" stop-color="#a8855a"/><stop offset="1" stop-color="#6a4a28"/></linearGradient>
    <radialGradient id="pg-pale" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#ead9b2"/><stop offset="1" stop-color="#c3a876"/></radialGradient>
    ${BOUGHS.map((b) => `<radialGradient id="pg-en-${b.id}" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="${ENAMEL[b.id][0]}"/><stop offset="1" stop-color="${ENAMEL[b.id][1]}"/></radialGradient>`).join('')}
    <g id="pg-leaf"><path d="${LEAFPATH}"/><path class="v" d="M0 0C3-5 6-10 10-14"/></g><radialGradient id="pg-halo"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".55" stop-color="#f3c452" stop-opacity=".45"/><stop offset="1" stop-color="#f3c452" stop-opacity="0"/></radialGradient></defs>`;
  const view = el('g'), back = el('g', { class: 'pg-back' }), wood = el('g', { class: 'pg-wood' }), leaves = el('g', { class: 'pg-leaves' }), front = el('g'), sparks = el('g', { class: 'pg-sparks' }); view.append(back, wood, leaves, front, sparks); svg.append(view);
  const map = h('div', { class: 'pg-map', tabindex: '0', role: 'application', 'data-first': true, 'aria-label': 'Technology tree. Arrow keys move, Enter learns.' }), slip = h('aside', { class: 'pg-slip', 'aria-live': 'polite' }); map.append(svg);
  const zoomer = h('div', { class: 'pg-zoom' }, button('', 'Closer', '+', () => zoom(1.35)), button('', 'Farther', '−', () => zoom(1 / 1.35)), button('', 'Whole tree', ui.icon('castle'), () => { k = 1; ox = oy = 0; place(); })); map.append(zoomer);
  const root = h('div', { class: 'pg-tree' }, map, slip);

  // ================================================================ drawing
  function limb(b, w0, w1, seed, group = wood) { const r = rng(seed), g = el('g', { class: 'pg-limb' }); g.append(el('path', { class: 'b', d: body(b, w0, w1, r) }), el('path', { class: 'g', d: grain(b, w0, w1, r) })); group.append(g); return g; }
  function leaf(x, y, a, s, color, host) { const u = el('use', { href: '#pg-leaf', transform: `translate(${f1(x)} ${f1(y)}) rotate(${f1(a)}) scale(${s.toFixed(2)})` }), g = el('g', { class: 'pg-leaf', style: `--c:${color};transform-origin:${f1(x)}px ${f1(y)}px` }, u); host.append(g); return g; }
  function dress(b, bough, seed, n, host) { const r = rng(seed), out = []; for (let i = 0; i < n; i++) { const t = 0.2 + 0.62 * (i + 0.3 + r() * 0.4) / n, [x, y] = at(b, t), [dx, dy] = dir(b, t), side = i % 2 ? 1 : -1, a = Math.atan2(dy, dx) * 57.3 + 45 + side * (52 + r() * 24); const g = leaf(x - dy * side * 4, y + dx * side * 4, a, 1.05 + r() * 0.55, LEAF[bough][Math.floor(r() * 3)], host); g.style.transitionDelay = (0.35 + t * 0.7).toFixed(2) + 's'; out.push(g); } return out; }
  function draw() {
    // ground, roots and trunk
    const g = rng(77); let grass = ''; for (let x = 24; x < W - 20; x += 9 + g() * 20) { const y = 1000 - 10 * Math.exp(-(((x - 800) / 260) ** 2)) + (g() - 0.5) * 5, t = 7 + g() * 11; grass += `M${f1(x)} ${f1(y)}q${f1((g() - 0.5) * 6)} ${f1(-t * 0.6)} ${f1((g() - 0.5) * 12)} ${f1(-t)}`; }
    back.append(el('path', { class: 'pg-ink', d: 'M16 1001C300 992 560 1004 700 990c70-7 130-7 200 0 140 14 400 2 684 11' }), el('path', { class: 'pg-fine', d: grass }), el('path', { class: 'pg-fine', d: 'M60 1009h150M330 1011h90M520 1008h120M960 1009h140M1200 1012h90M1400 1008h140' }));
    for (const [x, s] of [[640, -1], [700, -1], [900, 1], [968, 1]]) limb([800 + s * 36, 960, 800 + s * 60, 992, x, 984, x + s * 46, 1006], 30, 5, x);
    limb([792, 968, 700, 880, 330, 968, 205, BASE], 66, 26, 11); limb([808, 968, 900, 880, 1270, 968, 1398, BASE], 66, 26, 12); limb([796, 972, 780, 890, 640, 930, 602, BASE], 58, 26, 13); limb([804, 972, 820, 890, 960, 930, 1000, BASE], 58, 26, 14); limb([800, 1004, 800, 980, 800, 950, 800, 905], 132, 60, 15);
    back.append(marginalia());
    // boughs: from the fork to the first studies, then from study to study
    for (const n of NODES) { const B = BOUGHS.find((b) => b.id === n.bough), y = Y(n.y); const from = n.req.length ? n.req.map(([id, l]) => [nodeById(id), l]) : [[null, 0]];
      for (const [q, need] of from) { const x0 = q ? q.x : B.x, y0 = q ? Y(q.y) : BASE - 4, bend = (n.x - x0) * 0.16; const b = [x0, y0, x0 + bend * (q ? -0.4 : 0.6), y0 - Math.abs(y0 - y) * 0.52, n.x - bend * 1.2, y + Math.abs(y0 - y) * 0.5, n.x, y], seed = n.x * 7 + x0 * 3 + 5; const g = limb(b, q ? 17 : 24, 9, seed), len = Math.round(Math.hypot(n.x - x0, y - y0) * 1.1);
        const vein = el('g', { class: 'pg-vein' }, el('path', { class: 'd', d: line(b), pathLength: 1 }), el('path', { class: 'a', d: line(b), pathLength: 1 })); g.append(vein); edges.push({ g, to: n.id, from: q ? q.id : null, need, leaves: dress(b, n.bough, seed, Math.max(3, Math.min(8, Math.round(len / 26))), leaves), b }); } }
    for (const B of BOUGHS) front.append(ribbon(B));
    for (const n of NODES) { const y = Y(n.y), g = el('g', { class: 'pg-node', 'data-id': n.id, transform: `translate(${n.x} ${f1(y)})` }); const pips = el('g', { class: 'pg-pips' });
      for (let i = 0; i < n.max; i++) { const a = (i - (n.max - 1) / 2) * 0.36, x = Math.sin(a) * (R - 0.5), yy = Math.cos(a) * (R - 0.5); pips.append(el('path', { d: `M${f1(x)} ${f1(yy - 6)}l5.4 6-5.4 6-5.4-6z` })); }
      const icon = el('g', { class: 'pg-dev', transform: 'translate(-24.6 -27) scale(2.05)' }); icon.innerHTML = ui.icon(n.icon).replace(/^<svg[^>]*>|<\/svg>$/g, '');
      const tag = el('g', { class: 'pg-tag', transform: `translate(${R * 0.72} ${-R * 0.8})` }, el('path', { d: 'M-21-13h38l7 13-7 13h-38l5-13z' }), el('text', { y: 6.6 }));
      g.append(el('circle', { class: 'halo', r: R * 1.75, fill: 'url(#pg-halo)' }), el('circle', { class: 'sel', r: R + 9 }), el('circle', { class: 'rim', r: R }), el('circle', { class: 'field', r: R - 7, style: `--en:url(#pg-en-${n.bough});--col:${ENAMEL[n.bough][0]}` }), el('circle', { class: 'thin', r: R - 7 }), icon, pips, tag, name(n.name), el('circle', { class: 'hit', r: R + 12 })); front.append(g); nodes.set(n.id, { g, n, tag: tag.lastChild, pips: [...pips.children], y }); }
  }
  // names stand under their medallions; long ones take two lines so that neighbours never touch
  function name(t) { const w = t.split(' '), cut = t.length > 11 && w.length > 1 ? Math.ceil(w.length / 2) : w.length; const L = [w.slice(0, cut).join(' '), w.slice(cut).join(' ')].filter(Boolean); return el('text', { class: 'name' }, ...L.map((q, i) => { const s = el('tspan', { x: 0, y: R + 25 + i * 22 }); s.textContent = q; return s; })); }
  // the name of a bough on a painted ribbon, with its arms on a shield
  function ribbon(B) { const g = el('g', { class: 'pg-ribbon', transform: `translate(${B.x} ${BASE + 34})` }); const [a, b] = ENAMEL[B.id]; g.innerHTML = `<path class="t" fill="${b}" d="M-150-8l-32 10 14 16-14 16 40-4zM150-8l32 10-14 16 14 16-40-4z"/><path class="r" fill="${a}" d="M-152-14C-90-26 90-26 152-14v40C90 14-90 14-152 26z"/><path class="l" d="M-146-9C-88-20 88-20 146-9M-146 20C-88 9 88 9 146 20"/><text class="n" y="6">${B.name}</text><g class="arms" transform="translate(-25 -74)"><path class="s" fill="url(#pg-en-${B.id})" d="M-1 0c18 5 34 5 52 0 2 30-6 48-26 58C5 48-3 30-1 0z"/><g class="pg-dev" transform="translate(6 6) scale(1.6)">${ui.icon(B.icon).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g></g>`; return g; }
  // the margins of old books are full of snails and hares; ours are no different
  function marginalia() { const g = el('g', { class: 'pg-margin' }); g.innerHTML = `<g transform="translate(452 948)"><path class="w" d="M6 48c-4-24 12-42 34-42s36 18 32 38c14 2 22-6 24-18l4-10M6 48c22 6 70 6 92-4 8-4 12-12 10-22-1-5-5-7-8-6"/><path d="M40 44c-14 0-22-10-20-20S34 12 42 16s10 14 4 20-14 2-13-4"/><path d="M100 16l-5-15M107 17l5-14M94 1h.1M113 3h.1" /><path class="f" d="M14 40c2 4 4 6 8 7M56 14c6 4 9 10 9 16M62 48l30-4"/></g>
    <g transform="translate(1078 938)"><path class="w" d="M20 60c-10-2-14-12-8-22 6-9 18-12 28-8 4-10 12-16 22-16-6-10-5-22 0-30 6 8 8 18 6 28 6-8 14-14 22-14-2 10-8 18-16 22 6 6 6 14-2 18-4 2-8 3-12 3 2 8 0 14-4 19z"/><path d="M68 24h.2" stroke-width="4"/><path d="M12 48c-6 0-9 5-6 9s10 3 11-2M44 60c-4-8-2-16 6-20M56 60h14M82 34l5 2"/><path class="f" d="M24 40c-4 4-5 10-3 15M30 36c-3 6-3 12-1 19M64 0c1 4 1 8 0 12M84 6c-2 5-5 9-9 11"/></g>`; return g; }

  // ================================================================ state
  function refresh() {
    for (const [id, o] of nodes) { const s = R0.status(id), l = R0.level(id), cost = R0.cost(id); o.g.setAttribute('class', `pg-node ${s}${l ? ' known' : ''}${id === sel ? ' on' : ''}${celebrate === id ? ' bloom' : ''}`); o.pips.forEach((p, i) => p.setAttribute('class', i < l ? 'full' : '')); o.tag.textContent = cost === null ? '' : cost; }
    for (const e of edges) { const lit = R0.level(e.to) > 0, warm = !e.from || R0.level(e.from) >= e.need; e.g.setAttribute('class', `pg-limb${warm ? ' warm' : ''}${lit ? ' lit' : ''}`); for (const q of e.leaves) q.setAttribute('class', `pg-leaf${lit ? ' lit' : warm ? ' bud' : ''}`); }
    onCount?.(); fillSlip();
  }
  const roman = (n) => ['', 'I', 'II', 'III', 'IV', 'V'][n] || n;
  function fillSlip() {
    const n = nodeById(sel), l = R0.level(sel), s = R0.status(sel), cost = R0.cost(sel), B = BOUGHS.find((b) => b.id === n.bough), rows = compare(l ? n.fx(l) : {}, l < n.max ? n.fx(l + 1) : n.fx(l)), takes = R0.takes(sel);
    const state = s === 'owned' ? 'Mastered' : s === 'locked' ? 'Not yet open' : l ? `Level ${roman(l)} known` : s === 'available' ? 'Can be learned' : 'Not enough renown';
    const gain = h('dl', { class: 'pg-gain' }, rows.map((r) => h('div', { class: r.better > 0 ? 'up' : '' }, h('dt', null, r.label), r.flag ? h('dd', { html: r.had ? ui.icon('check') : '<em>new</em>' }) : h('dd', null, s === 'owned' ? h('b', null, r.a) : [r.a ? h('span', null, r.a) : null, r.same ? null : h('i', { html: ' → ' }), r.same ? null : h('b', null, r.b)]))));
    const req = n.req.length ? h('div', { class: 'pg-req' }, h('h4', null, 'Needs'), n.req.map(([id, need]) => { const q = nodeById(id), ok = R0.level(id) >= need, b = button(ok ? 'ok' : '', `Show ${q.name}`, `${ui.icon(ok ? 'check' : 'lock')}<span>${q.name}${need > 1 ? ' ' + roman(need) : ''}</span>`, () => pick(id)); return b; })) : null;
    let buy = null; if (cost !== null) { const lack = cost - P.renown; buy = button('sealb pg-learn', `Learn ${n.name} for ${cost} renown`, `${ui.seal(n.icon)}<span><b>${l ? `Learn level ${roman(l + 1)}` : 'Learn'}</b><small>${num(cost)} renown</small></span>`, learn); if (s !== 'available') buy.setAttribute('aria-disabled', 'true');
      buy = [h('p', { class: 'pg-when' }, s === 'locked' ? 'The bough has not grown this far.' : s === 'poor' ? `${num(lack)} renown short. A night survived brings more.` : takes === 'next' ? (game.state.playing ? 'Counted when a siege begins: felt from the next one.' : 'Counted when the next siege begins.') : takes === 'dawn' ? 'The masters work by daylight. It takes hold at dawn.' : game.state.playing ? 'Takes hold at once.' : 'Ready for the next siege.'), buy]; }
    slip.replaceChildren(h('div', { class: 'pg-slip-in' }, h('header', null, h('i', { class: 'pg-roundel ' + n.bough + (l ? ' known' : ''), html: ui.icon(n.icon) }), h('div', null, h('h3', null, n.name), h('p', null, `${B.name} · ${state}`))), h('div', { class: 'pg-lv', 'aria-label': `Level ${l} of ${n.max}` }, Array.from({ length: n.max }, (_, i) => h('i', { class: i < l ? 'full' : '' })), h('span', null, `${l} of ${n.max}`)), h('p', { class: 'pg-text' }, n.text), gain, req), h('div', { class: 'pg-act' }, buy || h('p', { class: 'pg-when' }, 'Nothing more to learn here. It is yours.')));
  }
  function pick(id) { if (id === sel) return; nodes.get(sel)?.g.classList.remove('on'); sel = id; nodes.get(id).g.classList.add('on'); fillSlip(); reveal(id); }
  function learn() {
    const id = sel, r = R0.buy(id); if (!r.ok) { game.audio?.play('uiDeny', null, { volume: 0.7 }); slip.classList.remove('no'); void slip.offsetWidth; slip.classList.add('no'); const w = slip.querySelector('.pg-when'); if (w) w.textContent = r.reason; return; }
    celebrate = id; refresh(); game.audio?.play('sealPress', null, { volume: 0.9 }); game.audio?.play('goldRun', null, { volume: 0.7 }); burst(nodes.get(id)); setTimeout(() => { if (celebrate === id) { celebrate = null; nodes.get(id).g.classList.remove('bloom'); } }, 1500); slip.querySelector('.pg-roundel')?.classList.add('stamp');
  }
  function burst(o) { sparks.replaceChildren(); const r = rng(Date.now() % 9999 + 1); for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 60 + r() * 90, s = 2 + r() * 4; const q = el('path', { d: `M0 ${-s * 2}L${s * 0.6} 0 0 ${s * 2} ${-s * 0.6} 0z`, style: `--x:${f1(Math.cos(a) * d)}px;--y:${f1(Math.sin(a) * d)}px;--d:${(r() * 0.18).toFixed(2)}s` }); const g = el('g', { transform: `translate(${o.n.x} ${f1(o.y)})` }, q); sparks.append(g); } setTimeout(() => sparks.replaceChildren(), 1400); }

  // ================================================================ moving over the page
  function place() { k = Math.max(1, Math.min(2.4, k)); const mx = W * (k - 1), my = H * (k - 1); ox = Math.max(-mx, Math.min(0, ox)); oy = Math.max(-my - TOP * (k - 1), Math.min(-TOP * (k - 1), oy)); view.setAttribute('transform', k === 1 ? '' : `translate(${f1(ox)} ${f1(oy)}) scale(${k.toFixed(3)})`); map.classList.toggle('near', k > 1); }
  const toPage = (e) => { const m = svg.getScreenCTM().inverse(); return [e.clientX * m.a + m.e, e.clientY * m.d + m.f]; };
  function zoom(f, c = [W / 2, TOP + H / 2]) { const o = k; k = Math.max(1, Math.min(2.4, k * f)); ox = c[0] - (c[0] - ox) * (k / o); oy = c[1] - (c[1] - oy) * (k / o); place(); }
  function reveal(id) { if (k === 1) return; const o = nodes.get(id), x = o.n.x * k + ox, y = o.y * k + oy, m = 150; if (x < m) ox += m - x; if (x > W - m) ox -= x - W + m; if (y < TOP + m) oy += TOP + m - y; if (y > TOP + H - m) oy -= y - TOP - H + m; place(); }
  map.addEventListener('wheel', (e) => { e.preventDefault(); zoom(Math.exp(-e.deltaY * 0.0014), toPage(e)); }, { passive: false });
  let drag = null; map.addEventListener('pointerdown', (e) => { if (e.target.closest('.pg-zoom')) return; drag = { p: toPage(e), ox, oy, far: 0, id: e.target.closest('.pg-node')?.dataset.id }; map.setPointerCapture(e.pointerId); });
  map.addEventListener('pointermove', (e) => { if (!drag) return; const q = toPage(e), dx = q[0] - drag.p[0], dy = q[1] - drag.p[1]; drag.far = Math.max(drag.far, Math.hypot(dx, dy)); if (drag.far > 8 && k > 1) { ox = drag.ox + dx; oy = drag.oy + dy; place(); } });
  map.addEventListener('pointerup', () => { if (drag && drag.far < 8 && drag.id) { game.audio?.play('uiClick', null, { volume: 0.5 }); pick(drag.id); } drag = null; }); map.addEventListener('pointercancel', () => { drag = null; });
  // the nearest study in the direction of the key; straight ahead counts more than sideways
  function step(dx, dy) { const a = nodes.get(sel); let best = null, bs = 1e9; for (const o of nodes.values()) { if (o === a) continue; const x = o.n.x - a.n.x, y = o.y - a.y, f = x * dx + y * dy, s = Math.abs(x * dy) + Math.abs(y * dx); if (f < 12) continue; const c = f + s * 2.1; if (c < bs) { bs = c; best = o.n.id; } } if (best) { pick(best); game.audio?.play('uiHover', null, { volume: 0.35 }); } }
  const ARROW = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  draw(); place();
  return {
    el: root, get selected() { return sel; }, pick, learn, refresh, zoom, get zoomed() { return k; },
    // opens on something the player can do: the cheapest study within reach, if the current one is not
    open() { if (R0.status(sel) !== 'available') { const c = NODES.filter((n) => R0.status(n.id) === 'available').sort((a, b) => R0.cost(a.id) - R0.cost(b.id))[0]; if (c) sel = c.id; } refresh(); },
    key(e) { const a = ARROW[e.code]; if (a) { step(...a); return true; } if ((e.code === 'Enter' || e.code === 'Space') && (document.activeElement === map || document.activeElement === document.body)) { if (!e.repeat) learn(); return true; } if (e.key === '+' || e.key === '=') { zoom(1.35); return true; } if (e.key === '-') { zoom(1 / 1.35); return true; } return false; },
  };
}
