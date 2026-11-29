// Geometrie van het kronkelpad: een afgeronde spiraal (superellips) van buiten
// naar binnen, met het kasteel (finish) in het midden. Alles in viewBox-eenheden.

export const VB = { w: 1600, h: 1000 };

const sgnpow = (v, p) => Math.sign(v) * Math.abs(v) ** p;

/**
 * @param {number} aantal  aantal tegels op de baan (1..aantal); start (0) en finish liggen er los van
 */
export function maakPad(aantal, opties = {}) {
  const {
    cx = 800, cy = 505,
    A0 = 712, B0 = 418,        // halve assen van de buitenste middellijn
    breedte = 108,             // breedte van de baan
    tussen = 16,               // ruimte tussen twee rondes
    n = 4.2,                   // hoe 'vierkant' de bochten zijn
    startHoek = Math.PI * 0.58,
  } = opties;
  const spoed = breedte + tussen;

  // Middellijn als functie van t (t loopt omlaag vanaf startHoek = tegen de klok in op het scherm).
  const punt = t => {
    const krimp = spoed * (startHoek - t) / (2 * Math.PI);
    const a = A0 - krimp, b = B0 - krimp;
    return [cx + a * sgnpow(Math.cos(t), 2 / n), cy + b * sgnpow(Math.sin(t), 2 / n)];
  };

  // Booglengte-tabel opbouwen.
  const stap = 0.0008, tabel = [];
  let t = startHoek, s = 0, vorige = punt(t);
  tabel.push({ t, s, p: vorige });
  while (t > startHoek - 2 * Math.PI * 2.2) {
    t -= stap;
    const p = punt(t);
    s += Math.hypot(p[0] - vorige[0], p[1] - vorige[1]);
    tabel.push({ t, s, p });
    vorige = p;
  }

  // Tegellengte zo kiezen dat de tegels ongeveer vierkant zijn, maar de baan
  // niet verder loopt dan ~1,85 ronde (er moet ruimte blijven voor het kasteel).
  const maxS = tabel.find(e => e.t <= startHoek - 2 * Math.PI * 1.86)?.s ?? tabel.at(-1).s;
  const lengte = Math.min(breedte * 1.08, maxS / aantal);

  const opS = s0 => {
    let lo = 0, hi = tabel.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; tabel[m].s < s0 ? (lo = m) : (hi = m); }
    const a = tabel[lo], b = tabel[hi], f = (s0 - a.s) / (b.s - a.s || 1);
    return { p: [a.p[0] + (b.p[0] - a.p[0]) * f, a.p[1] + (b.p[1] - a.p[1]) * f] };
  };
  const richting = s0 => {
    const a = opS(Math.max(0, s0 - 2)).p, b = opS(s0 + 2).p;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  };

  const voeg = 5;   // halve voeg tussen tegels
  const rand = 5;   // inspringing aan de zijkanten
  const tegels = [];
  for (let i = 0; i < aantal; i++) {
    const s0 = i * lengte + voeg, s1 = (i + 1) * lengte - voeg;
    const binnen = [], buiten = [];
    for (let k = 0; k <= 10; k++) {
      const sk = s0 + (s1 - s0) * k / 10;
      const p = opS(sk).p, [dx, dy] = richting(sk);
      const nx = -dy, ny = dx, h = breedte / 2 - rand;
      buiten.push([p[0] + nx * h, p[1] + ny * h]);
      binnen.push([p[0] - nx * h, p[1] - ny * h]);
    }
    const midden = opS((s0 + s1) / 2).p;
    const [dx, dy] = richting((s0 + s1) / 2);
    tegels.push({
      vak: i + 1,
      punten: [...buiten, ...binnen.reverse()],
      midden,
      hoek: Math.atan2(dy, dx) * 180 / Math.PI,
    });
  }

  // Startbordje: een stukje vóór tegel 1, iets buiten de baan.
  const [sx, sy] = richting(0);
  const p0 = opS(0).p;
  const start = [p0[0] - sx * lengte * 0.95, p0[1] - sy * lengte * 0.95];

  // Kasteel: het midden van de ruimte binnen de laatste ronde.
  const eindP = opS(aantal * lengte).p;
  const kasteel = { midden: [cx, cy], eindP };

  return { tegels, start, kasteel, lengte, breedte, cx, cy };
}

/** SVG-pad met afgeronde hoeken door een gesloten veelhoek. */
export function polyPad(punten, straal = 12) {
  const n = punten.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p = punten[i], a = punten[(i - 1 + n) % n], b = punten[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const ra = Math.min(straal, la / 2), rb = Math.min(straal, lb / 2);
    const pa = [p[0] + (a[0] - p[0]) / la * ra, p[1] + (a[1] - p[1]) / la * ra];
    const pb = [p[0] + (b[0] - p[0]) / lb * rb, p[1] + (b[1] - p[1]) / lb * rb];
    // Alleen echte hoeken afronden (de gebogen randen hebben veel tussenpunten).
    const hoek = Math.abs(Math.atan2((a[0] - p[0]) * (b[1] - p[1]) - (a[1] - p[1]) * (b[0] - p[0]),
                                     (a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])));
    if (hoek > 2.6) { d += (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); continue; }
    d += (i ? 'L' : 'M') + pa[0].toFixed(1) + ' ' + pa[1].toFixed(1) +
         'Q' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ' ' + pb[0].toFixed(1) + ' ' + pb[1].toFixed(1);
  }
  return d + 'Z';
}
