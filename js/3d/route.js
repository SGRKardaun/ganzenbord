// De route door de 3D-wereld: een slingerend pad (geen spiraal) van het dorp
// naar het kasteel op de berg, met het landschap en de themagebieden eromheen.
import * as THREE from 'three';

export const WATER = 0;   // waterhoogte

// Gebieden langs het pad (vakken van-tot).
export const GEBIEDEN = [
  { id: 'dorp',        van: 0,  tot: 5,  grond: '#5fa35a' },
  { id: 'woestijn',    van: 6,  tot: 13, grond: '#d9b26f' },
  { id: 'wonderland',  van: 14, tot: 21, grond: '#7ac27a' },
  { id: 'lagune',      van: 22, tot: 30, grond: '#e8d39a' },
  { id: 'torenbos',    van: 31, tot: 37, grond: '#3f8f5a' },
  { id: 'doolhof',     van: 38, tot: 45, grond: '#5aa860' },
  { id: 'zee',         van: 46, tot: 53, grond: '#cfc08a' },
  { id: 'sprookjesbos', van: 54, tot: 58, grond: '#2f6b4f' },
  { id: 'kasteelberg', van: 59, tot: 63, grond: '#8a86a8' },
];
export const gebiedVan = vak => GEBIEDEN.find(g => vak >= g.van && vak <= g.tot) ?? GEBIEDEN[GEBIEDEN.length - 1];

// Controlepunten in 'ontwerpmaat'; worden geschaald zodat de tegels ~1,2 uit elkaar liggen.
const PUNTEN = [
  // baan 1 (vooraan): dorp en woestijn
  [-17, 11], [-11, 11.5], [-5, 10.8], [1, 11.4], [7, 10.6], [12.5, 10.2],
  // bocht rechts
  [16.5, 8.5], [17, 5.5], [14.5, 3.6],
  // baan 2: wonderland en de lagune (brug)
  [9, 3.2], [3, 3.8], [-3, 3.2], [-9, 3.6], [-13.5, 3],
  // bocht links: torenbos
  [-17, 0.5], [-17, -2.8], [-14, -4.6],
  // baan 3: doolhof
  [-8, -4.2], [-2, -4.9], [4, -4.2], [10, -4.6],
  // bocht rechts door de zee (brug)
  [14.5, -6], [16.5, -9], [14, -11.6],
  // baan 4: sprookjesbos en de klim naar het kasteel
  [8.5, -12.2], [4, -13.5], [1, -16],
];

export function maakRoute(aantalTegels) {
  const ruw = new THREE.CatmullRomCurve3(PUNTEN.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  const ruweLengte = ruw.getLength();
  const tussen = 1.4;
  const schaal = (tussen * (aantalTegels + 1)) / ruweLengte;
  const curve = new THREE.CatmullRomCurve3(PUNTEN.map(([x, z]) => new THREE.Vector3(x * schaal, 0, z * schaal)), false, 'centripetal');
  const L = curve.getLength();
  const opS = s => curve.getPointAt(THREE.MathUtils.clamp(s / L, 0, 1));
  const richtingOpS = s => { const t = curve.getTangentAt(THREE.MathUtils.clamp(s / L, 0, 1)); t.y = 0; return t.normalize(); };

  const eind = opS(L);
  const eindRichting = richtingOpS(L);
  const kasteel = eind.clone().addScaledVector(eindRichting, 2.6);

  // ---------- landschap ----------
  const MEREN = [  // [x, z, straal, diepte] in ontwerpmaat
    [-1.5, 3.4, 4.6, 1.6],   // lagune (baan 2)
    [16.5, -8.6, 4.2, 1.8],  // zee (bocht rechts achter)
  ].map(([x, z, r, d]) => ({ x: x * schaal, z: z * schaal, r: r * schaal, d }));

  const basis = (x, z) => {
    let h = 0.55 * Math.sin(x * 0.32 + 0.4) * Math.cos(z * 0.27 - 0.3) + 0.35 * Math.sin(x * 0.11 + z * 0.09 + 1.1) + 0.85;
    h += 0.25 * Math.sin(x * 0.9) * Math.sin(z * 0.8);   // kleine bulten
    for (const m of MEREN) {
      const d2 = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r);
      h -= (m.d + 0.6) * Math.exp(-d2 * 2.2);
    }
    const dk2 = (x - kasteel.x) ** 2 + (z - kasteel.z) ** 2;
    h += 3.6 * Math.exp(-dk2 / (2 * 3.2 * 3.2));          // kasteelberg
    const r = Math.hypot(x / 1.25, z);                     // bergen aan de horizon
    h += Math.max(0, r - 24) * 0.55;
    return h;
  };

  // Hoogte van het pad: het landschap volgen, maar glad, en nooit onder water (dan wordt het een brug).
  const N = 700, monsters = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * L, p = opS(s);
    monsters.push({ s, p, h: Math.max(basis(p.x, p.z), WATER + 0.45) });
  }
  const venster = 26;
  const glad = monsters.map((m, i) => {
    let som = 0, n = 0;
    for (let j = Math.max(0, i - venster); j <= Math.min(N, i + venster); j++) { som += monsters[j].h; n++; }
    return som / n;
  });
  // laatste stuk: rustig omhoog naar het kasteel
  const kasteelH = basis(kasteel.x, kasteel.z);
  for (let i = 0; i <= N; i++) {
    const f = THREE.MathUtils.smoothstep(i / N, 0.86, 1);
    glad[i] = THREE.MathUtils.lerp(glad[i], kasteelH - 0.45, f * 0.9);
  }
  const hoogteOpS = s => {
    const f = THREE.MathUtils.clamp(s / L, 0, 1) * N, i = Math.floor(f), t = f - i;
    return THREE.MathUtils.lerp(glad[i], glad[Math.min(N, i + 1)], t);
  };

  // Dichtstbijzijnde punt op het pad (voor het terrein en de kleuren).
  const dichtsbij = (x, z) => {
    let beste = Infinity, bi = 0;
    for (let i = 0; i <= N; i += 2) {
      const d = (monsters[i].p.x - x) ** 2 + (monsters[i].p.z - z) ** 2;
      if (d < beste) { beste = d; bi = i; }
    }
    return { d: Math.sqrt(beste), s: monsters[bi].s, i: bi };
  };

  /** Uiteindelijke hoogte van het terrein: het pad loopt over een vlak strookje, behalve boven water. */
  const terrein = (x, z, info = dichtsbij(x, z)) => {
    const b = basis(x, z);
    const ph = glad[info.i];
    const w = Math.exp(-(info.d * info.d) / (2 * 0.95 * 0.95));
    if (b < WATER + 0.1 && ph - b > 0.4) return THREE.MathUtils.lerp(b, Math.min(b + 0.3, ph), w * 0.4);  // meer: brug blijft brug
    return THREE.MathUtils.lerp(b, ph - 0.06, w);
  };

  // ---------- posities per vak ----------
  const plek = [], richting = [];
  for (let vak = 0; vak <= aantalTegels + 1; vak++) {
    if (vak === aantalTegels + 1) {
      const p = eind.clone().addScaledVector(eindRichting, 1.1);
      p.y = terrein(p.x, p.z) + 0.02;
      plek.push(p); richting.push(eindRichting.clone());
      continue;
    }
    const s = vak * tussen;
    const p = opS(s);
    p.y = vak === 0 ? terrein(p.x, p.z) + 0.02 : hoogteOpS(s) + 0.17;
    plek.push(p);
    richting.push(richtingOpS(s));
  }

  return { plek, richting, curve, L, tussen, schaal, basis, terrein, dichtsbij, hoogteOpS, kasteel, kasteelH, MEREN };
}
