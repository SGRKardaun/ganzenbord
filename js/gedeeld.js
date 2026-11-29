// Kleine hulpjes die bord en telefoon allebei gebruiken.

export const $ = (sel, el = document) => el.querySelector(sel);

export function h(tag, attrs = {}, ...kinderen) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') {
      for (const [p, w] of Object.entries(v)) {
        if (w == null) continue;
        if (p.startsWith('--')) el.style.setProperty(p, w); else el.style[p] = w;
      }
    }
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinderen.flat()) {
    if (kind == null || kind === false) continue;
    el.append(kind instanceof Node ? kind : document.createTextNode(kind));
  }
  return el;
}

/** Ronde avatar: foto als die er is, anders de eerste letter op een kleurtje. */
export function avatar(profiel, kleur = '#b388ff', grootte = '') {
  const el = h('div', { class: `avatar ${grootte}`, style: { '--kleur': kleur } });
  if (profiel?.foto) el.append(h('img', { src: profiel.foto, alt: '' }));
  else el.append(h('span', {}, (profiel?.naam ?? '?').trim().charAt(0).toUpperCase()));
  return el;
}

/** Dobbelsteen met ogen. */
export function dobbelsteen(ogen) {
  const posities = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const el = h('div', { class: 'dobbel' });
  for (let i = 1; i <= 9; i++) el.append(h('i', { class: posities[ogen]?.includes(i) ? 'oog' : '' }));
  return el;
}

// ---------- geluid (synthetisch, geen bestanden nodig) ----------
let ctx;
function toon(freq, duur = 0.12, type = 'sine', vol = 0.15, wacht = 0) {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  const t = ctx.currentTime + wacht;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + duur + 0.02);
}
export const geluid = {
  aan: true,
  ontgrendel() { try { ctx ??= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); } catch {} },
  stap() { if (this.aan) toon(660 + Math.random() * 80, 0.07, 'triangle', 0.08); },
  rol() { if (this.aan) for (let i = 0; i < 6; i++) toon(200 + Math.random() * 300, 0.04, 'square', 0.04, i * 0.06); },
  toverij() { if (this.aan) [784, 988, 1175, 1568].forEach((f, i) => toon(f, 0.18, 'sine', 0.1, i * 0.07)); },
  oei() { if (this.aan) [392, 330, 262].forEach((f, i) => toon(f, 0.22, 'sawtooth', 0.06, i * 0.15)); },
  fanfare() { if (this.aan) [523, 659, 784, 1047, 784, 1047].forEach((f, i) => toon(f, 0.25, 'triangle', 0.14, i * 0.14)); },
  plop() { if (this.aan) toon(520, 0.1, 'sine', 0.12); },
  vroem() { if (this.aan) { glij(90, 420, 1.1, 'sawtooth', 0.09); glij(180, 840, 1.1, 'square', 0.03); } },
  tiktak() { if (this.aan) for (let i = 0; i < 6; i++) toon(i % 2 ? 1500 : 1100, 0.04, 'square', 0.06, i * 0.22); },
  hap() { if (this.aan) { glij(300, 80, 0.15, 'sawtooth', 0.12); toon(70, 0.12, 'square', 0.1, 0.12); } },
  woesj() { if (this.aan) glij(300, 1200, 0.6, 'sine', 0.08); },
  bubbels() { if (this.aan) for (let i = 0; i < 7; i++) glij(300 + Math.random() * 400, 900 + Math.random() * 500, 0.08, 'sine', 0.07, i * 0.09); },
  poef() { if (this.aan) { glij(500, 60, 0.5, 'triangle', 0.14); } },
  zap() { if (this.aan) for (let i = 0; i < 4; i++) glij(1800, 200, 0.09, 'sawtooth', 0.06, i * 0.07); },
  duizelig() { if (this.aan) for (let i = 0; i < 4; i++) glij(500, 900, 0.18, 'sine', 0.06, i * 0.18); },
};
function glij(van, naar, duur, type = 'sine', vol = 0.1, wacht = 0) {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  const t = ctx.currentTime + wacht;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(van, t);
  o.frequency.exponentialRampToValueAtTime(naar, t + duur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duur);
  o.connect(g).connect(ctx.destination);
  o.start(t); o.stop(t + duur + 0.02);
}

export const REACTIES = ['😂', '😱', '👏', '❤️', '🔥', '😭', '🎉', '🤞'];

/** Smart-tv-browsers (LG webOS, Samsung Tizen, …) zijn traag: daar standaard de lichte modus. */
export const isTv = /SmartTV|Web0S|WebOS|NetCast|Tizen|HbbTV|BRAVIA|AFTS|AFTM|CrKey/i.test(navigator.userAgent);
export function lichteModus() {
  const keuze = localStorage.getItem('gz-licht');
  return keuze ? keuze === 'aan' : isTv;
}
export function zetLichteModus(aan) {
  localStorage.setItem('gz-licht', aan ? 'aan' : 'uit');
  document.body.classList.toggle('licht', aan);
}

export const wacht = ms => new Promise(r => setTimeout(r, ms));

/** Leest #k=...&r=... uit de URL. */
export function leesHash() {
  return Object.fromEntries(new URLSearchParams(location.hash.slice(1)));
}
