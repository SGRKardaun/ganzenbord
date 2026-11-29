// Tekent het speelbord als SVG: een kronkelpad van tegels om een kasteel heen.
import { maakPad, polyPad, VB } from './pad.js';
import { tegelOp } from './regels.js';

const NS = 'http://www.w3.org/2000/svg';
function s(tag, attrs = {}, ...kinderen) {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kinderen.flat()) if (k) el.append(k instanceof Node ? k : document.createTextNode(k));
  return el;
}

// Kleuren per soort tegel: [licht, donker]
const KLEUR = {
  gans: ['#ff9ac8', '#ff4f8b'], spring: ['#7fdcff', '#3a86ff'], dood: ['#ff8a8a', '#c9184a'],
  herberg: ['#ffc78a', '#ff8c42'], vast: ['#c4b5fd', '#7c3aed'], nogmaals: ['#86efc5', '#0ea371'],
  vooruit: ['#fde68a', '#f59e0b'], terug: ['#86efac', '#15803d'], ruil: ['#93dcff', '#0284c7'],
  kaart: ['#f5b4ff', '#a855f7'],
};

// Eenvoudige, vaste 'willekeur' zodat de sterren elke keer op dezelfde plek staan.
function rng(zaad) { return () => ((zaad = (zaad * 16807) % 2147483647) / 2147483647); }

export function tekenBord(bord, modus, { licht = false } = {}) {
  const aantal = bord.eind - 1;                 // tegels 1..62 liggen op de baan, 63 is het kasteel
  const pad = maakPad(aantal);
  const kasteelPos = [832, 640];
  const posities = [pad.start, ...pad.tegels.map(t => t.midden), kasteelPos];

  const defs = s('defs', {},
    s('linearGradient', { id: 'g-lucht', x1: 0, y1: 0, x2: 0.3, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#2b1b72' }), s('stop', { offset: 0.55, 'stop-color': '#171049' }),
      s('stop', { offset: 1, 'stop-color': '#0b2a5c' })),
    s('radialGradient', { id: 'g-blob-roze' }, s('stop', { offset: 0, 'stop-color': '#ff5d8f', 'stop-opacity': 0.45 }), s('stop', { offset: 1, 'stop-color': '#ff5d8f', 'stop-opacity': 0 })),
    s('radialGradient', { id: 'g-blob-blauw' }, s('stop', { offset: 0, 'stop-color': '#4cc9f0', 'stop-opacity': 0.4 }), s('stop', { offset: 1, 'stop-color': '#4cc9f0', 'stop-opacity': 0 })),
    s('linearGradient', { id: 'g-gewoon', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#ffffff' }), s('stop', { offset: 1, 'stop-color': '#ebe4ff' })),
    s('linearGradient', { id: 'g-start', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#ffe9a6' }), s('stop', { offset: 1, 'stop-color': '#f5b53a' })),
    s('linearGradient', { id: 'g-scene', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#2a2380' }), s('stop', { offset: 0.55, 'stop-color': '#8d4bbd' }),
      s('stop', { offset: 0.85, 'stop-color': '#ff8fb1' }), s('stop', { offset: 1, 'stop-color': '#ffc38f' })),
    s('linearGradient', { id: 'g-muur', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#fff7fd' }), s('stop', { offset: 1, 'stop-color': '#f4c6e3' })),
    s('linearGradient', { id: 'g-dak', x1: 0, y1: 0, x2: 0, y2: 1 },
      s('stop', { offset: 0, 'stop-color': '#9d8cff' }), s('stop', { offset: 1, 'stop-color': '#5b3fd6' })),
    s('filter', { id: 'f-schaduw', x: '-20%', y: '-20%', width: '140%', height: '150%' },
      s('feDropShadow', { dx: 0, dy: 5, stdDeviation: 5, 'flood-color': '#05021a', 'flood-opacity': 0.45 })),
    s('filter', { id: 'f-gloed', x: '-50%', y: '-50%', width: '200%', height: '200%' },
      s('feGaussianBlur', { stdDeviation: 8, result: 'b' }),
      s('feMerge', {}, s('feMergeNode', { in: 'b' }), s('feMergeNode', { in: 'SourceGraphic' }))),
    Object.entries(KLEUR).map(([k, [a, b]]) => s('linearGradient', { id: `g-${k}`, x1: 0, y1: 0, x2: 0.4, y2: 1 },
      s('stop', { offset: 0, 'stop-color': a }), s('stop', { offset: 1, 'stop-color': b }))),
  );

  // ---------- achtergrond ----------
  const r = rng(42);
  const achtergrond = s('g', {},
    s('rect', { x: 0, y: 0, width: VB.w, height: VB.h, rx: 46, fill: 'url(#g-lucht)' }),
    s('ellipse', { cx: 260, cy: 180, rx: 420, ry: 260, fill: 'url(#g-blob-roze)' }),
    s('ellipse', { cx: 1380, cy: 860, rx: 480, ry: 300, fill: 'url(#g-blob-blauw)' }),
    s('g', { class: 'sterren-svg' }, Array.from({ length: 110 }, (_, i) => s('circle', {
      cx: (r() * VB.w).toFixed(0), cy: (r() * VB.h).toFixed(0), r: (0.8 + r() * 1.8).toFixed(1),
      fill: i % 7 ? '#ffffff' : '#ffe9a8', opacity: (0.25 + r() * 0.6).toFixed(2),
      style: `animation-delay:${(r() * 4).toFixed(2)}s` }))));

  // ---------- de weg onder de tegels ----------
  const lijn = [pad.start, ...pad.tegels.map(t => t.midden)];
  const wegD = 'M' + lijn.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L');
  const weg = s('g', {},
    s('path', { d: wegD, fill: 'none', stroke: 'rgba(10,4,40,.55)', 'stroke-width': pad.breedte + 22, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
    s('path', { d: wegD, fill: 'none', stroke: 'rgba(255,255,255,.10)', 'stroke-width': pad.breedte + 10, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));

  // ---------- het kasteel in het midden ----------
  const scene = tekenKasteel();

  // ---------- de tegels ----------
  const tegelGroep = s('g', { filter: 'url(#f-schaduw)' });
  const clips = s('g', {});
  for (const tg of pad.tegels) {
    const t = tegelOp(bord, tg.vak, modus);
    const d = polyPad(tg.punten, 16);
    const [mx, my] = tg.midden;
    const soort = t ? (t.dood ? 'dood' : t.type) : null;
    const g = s('g', { class: `tegel ${soort ? 'type-' + soort : 'gewoon'}`, 'data-vak': tg.vak });

    if (!t) {
      g.append(
        s('path', { d, fill: 'url(#g-gewoon)', stroke: 'rgba(255,255,255,.9)', 'stroke-width': 2 }),
        s('text', { x: mx, y: my + 14, class: 'tegel-nr' }, String(tg.vak)));
    } else {
      g.append(s('path', { d, fill: `url(#g-${soort})` }));
      g.append(s('text', { x: mx, y: my + 22, class: 'tegel-emoji' }, t.emoji ?? '✨'));
      if (t.afbeelding) {
        const id = `clip-${tg.vak}`;
        clips.append(s('clipPath', { id }, s('path', { d })));
        const xs = tg.punten.map(p => p[0]), ys = tg.punten.map(p => p[1]);
        const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
        const img = s('image', { href: t.afbeelding, x: x0, y: y0, width: Math.max(...xs) - x0, height: Math.max(...ys) - y0,
          preserveAspectRatio: 'xMidYMid slice', 'clip-path': `url(#${id})` });
        img.addEventListener('error', () => img.remove());
        g.append(img);
      }
      g.append(s('path', { d, fill: 'none', stroke: KLEUR[soort]?.[1] ?? '#fff', 'stroke-width': 5 }));
      g.append(s('path', { d, fill: 'none', stroke: 'rgba(255,255,255,.75)', 'stroke-width': 1.5 }));
      g.append(s('rect', { x: mx - 22, y: my - 46, width: 44, height: 26, rx: 13, class: 'tegel-badge' }),
               s('text', { x: mx, y: my - 27, class: 'tegel-badge-nr' }, String(tg.vak)));
    }
    tegelGroep.append(g);
  }

  // ---------- startbordje ----------
  const [sx, sy] = pad.start;
  const start = s('g', { class: 'start-bord', filter: 'url(#f-schaduw)' },
    s('rect', { x: sx - 78, y: sy - 34, width: 156, height: 68, rx: 34, fill: 'url(#g-start)', stroke: '#fff', 'stroke-width': 3 }),
    s('text', { x: sx, y: sy + 11, class: 'start-tekst' }, 'START'));

  const svg = s('svg', { viewBox: `0 0 ${VB.w} ${VB.h}`, class: 'bord-svg', role: 'img', 'aria-label': bord.naam },
    defs, clips, achtergrond, scene, weg, start, tegelGroep);

  if (licht) {
    // Filters (schaduw, gloed) en bewegende onderdelen kosten op een tv te veel rekenkracht.
    svg.querySelectorAll('[filter]').forEach(el => el.removeAttribute('filter'));
    svg.querySelectorAll('.vuurwerk').forEach(el => el.remove());
    svg.querySelectorAll('.sterren-svg circle').forEach((el, i) => { if (i % 3) el.remove(); });
  }
  const element = document.createElement('div');
  element.className = 'bord';
  element.append(svg);
  return { element, posities };
}

function tekenKasteel() {
  const X = 388, Y = 352, W = 888, H = 368;
  const r = rng(7);
  const g = s('g', {});
  g.append(s('clipPath', { id: 'clip-scene' }, s('rect', { x: X, y: Y, width: W, height: H, rx: 150 })));
  const binnen = s('g', { 'clip-path': 'url(#clip-scene)' },
    s('rect', { x: X, y: Y, width: W, height: H, fill: 'url(#g-scene)' }),
    Array.from({ length: 40 }, () => s('circle', { cx: X + r() * W, cy: Y + r() * H * 0.55, r: 0.8 + r() * 1.6, fill: '#fff', opacity: 0.3 + r() * 0.6 })),
    s('circle', { cx: 1150, cy: 430, r: 34, fill: '#fff6d8', filter: 'url(#f-gloed)' }),
    s('circle', { cx: 1163, cy: 422, r: 30, fill: '#8d4bbd', opacity: 0.0 }),
    // vuurwerk
    vuurwerk(560, 450, '#ffd166', 0), vuurwerk(1090, 520, '#ff8fd8', 1.3), vuurwerk(700, 400, '#7fdcff', 2.4),
    // heuvels
    s('path', { d: `M${X} 650 Q 520 590 660 630 T 960 620 T ${X + W} 600 V ${Y + H} H ${X} Z`, fill: '#3b2d8f', opacity: 0.9 }),
    s('path', { d: `M${X} 690 Q 560 640 760 680 T 1100 665 T ${X + W} 670 V ${Y + H} H ${X} Z`, fill: '#241a66' }),
    kasteel(832, 668),
  );
  g.append(binnen,
    s('rect', { x: X, y: Y, width: W, height: H, rx: 150, fill: 'none', stroke: 'rgba(255,255,255,.35)', 'stroke-width': 3 }),
    s('g', { filter: 'url(#f-schaduw)' },
      s('rect', { x: 832 - 120, y: Y + H - 30, width: 240, height: 52, rx: 26, fill: 'url(#g-start)', stroke: '#fff', 'stroke-width': 3 }),
      s('text', { x: 832, y: Y + H + 5, class: 'start-tekst klein' }, '63 · Het kasteel')));
  return g;
}

function vuurwerk(x, y, kleur, vertraging) {
  return s('g', { class: 'vuurwerk', style: `transform-origin:${x}px ${y}px; animation-delay:${vertraging}s` },
    Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2;
      return s('line', { x1: x + Math.cos(a) * 10, y1: y + Math.sin(a) * 10, x2: x + Math.cos(a) * 34, y2: y + Math.sin(a) * 34,
        stroke: kleur, 'stroke-width': 4, 'stroke-linecap': 'round' });
    }));
}

/** Een sprookjeskasteel, opgebouwd uit eenvoudige vormen. (x, y) = midden van de grond. */
function kasteel(x, y) {
  const toren = (cx, breed, hoog, dakHoog) => s('g', {},
    s('rect', { x: cx - breed / 2, y: y - hoog, width: breed, height: hoog, fill: 'url(#g-muur)' }),
    s('path', { d: `M${cx - breed / 2 - 6} ${y - hoog} L${cx} ${y - hoog - dakHoog} L${cx + breed / 2 + 6} ${y - hoog} Z`, fill: 'url(#g-dak)' }),
    s('line', { x1: cx, y1: y - hoog - dakHoog, x2: cx, y2: y - hoog - dakHoog - 22, stroke: '#fff', 'stroke-width': 2 }),
    s('path', { d: `M${cx} ${y - hoog - dakHoog - 22} l16 5 l-16 5 Z`, fill: '#ff5d8f' }),
    s('rect', { x: cx - 5, y: y - hoog + 22, width: 10, height: 16, rx: 5, fill: '#ffd166', class: 'raam' }));
  return s('g', { class: 'kasteel', filter: 'url(#f-gloed)' },
    toren(x - 150, 46, 150, 70), toren(x + 150, 46, 150, 70),
    toren(x - 82, 52, 200, 86), toren(x + 82, 52, 200, 86),
    s('rect', { x: x - 130, y: y - 120, width: 260, height: 120, fill: 'url(#g-muur)' }),
    // kantelen
    Array.from({ length: 9 }, (_, i) => s('rect', { x: x - 130 + i * 30, y: y - 134, width: 18, height: 16, fill: 'url(#g-muur)' })),
    toren(x, 70, 250, 120),
    s('path', { d: `M${x - 30} ${y} V ${y - 46} A 30 30 0 0 1 ${x + 30} ${y - 46} V ${y} Z`, fill: '#5b3fd6' }),
    s('rect', { x: x - 60, y: y - 92, width: 14, height: 22, rx: 7, fill: '#ffd166', class: 'raam' }),
    s('rect', { x: x + 46, y: y - 92, width: 14, height: 22, rx: 7, fill: '#ffd166', class: 'raam' }));
}
