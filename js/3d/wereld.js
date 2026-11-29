// De levende 3D-wereld: lucht, landschap met water, themagebieden langs het pad
// en alles wat beweegt (wolken, vogels, lantaarns, bubbels, vuurwerk…).
import * as THREE from 'three';
import { bordjeTextuur, vlekTextuur, emojiTextuur } from './texturen.js';
import { GEBIEDEN, gebiedVan, WATER } from './route.js';

function rng(zaad) { return () => ((zaad = (zaad * 16807) % 2147483647) / 2147483647); }

// ---------- gedeelde materialen ----------
const mats = new Map();
const mat = (kleur, extra = {}) => {
  const sleutel = kleur + JSON.stringify(extra);
  if (!mats.has(sleutel)) mats.set(sleutel, new THREE.MeshStandardMaterial({ color: kleur, roughness: 0.8, ...extra }));
  return mats.get(sleutel);
};
const gloeit = (kleur, sterkte = 1.6) => mat(kleur, { emissive: kleur, emissiveIntensity: sterkte });
const schaduw = m => { m.castShadow = true; m.receiveShadow = true; return m; };
const mesh = (geo, m, x = 0, y = 0, z = 0) => { const o = schaduw(new THREE.Mesh(geo, m)); o.position.set(x, y, z); return o; };
const emojiSprite = (emoji, schaal = 0.6) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTextuur(emoji), transparent: true, depthWrite: false }));
  s.scale.set(schaal, schaal, 1);
  return s;
};

// ---------- lucht ----------
export function maakLucht(scene) {
  const geo = new THREE.SphereGeometry(140, 32, 16);
  const kleuren = [];
  const boven = new THREE.Color('#0d0b3a'), midden = new THREE.Color('#2b1b72'), horizon = new THREE.Color('#c25b9e');
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getY(i) / 140, -1, 1);
    const k = t > 0.12 ? midden.clone().lerp(boven, (t - 0.12) / 0.88) : horizon.clone().lerp(midden, (t + 0.1) / 0.22);
    kleuren.push(k.r, k.g, k.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(kleuren, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false })));

  const r = rng(11), pos = [];
  for (let i = 0; i < 900; i++) {
    const a = r() * Math.PI * 2, h = 0.15 + r() * 0.85;
    const rr = Math.sqrt(1 - h * h) * 120;
    pos.push(Math.cos(a) * rr, h * 120, Math.sin(a) * rr);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  scene.add(new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.55, transparent: true, opacity: 0.85, fog: false })));

  const maan = new THREE.Mesh(new THREE.SphereGeometry(3.5, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff3cf', fog: false }));
  maan.position.set(-40, 48, -70);
  scene.add(maan);
  const gloed = new THREE.Sprite(new THREE.SpriteMaterial({ map: vlekTextuur('rgba(255,240,200,0.8)'), transparent: true, depthWrite: false, fog: false }));
  gloed.scale.set(24, 24, 1); gloed.position.copy(maan.position);
  scene.add(gloed);
}

// ---------- bouwsteentjes ----------
function boom(kleur = '#2a8f62', hoog = 1) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.45, 6), mat('#6b4a3a'), 0, 0.22, 0));
  g.add(mesh(new THREE.ConeGeometry(0.55, 1.2 * hoog, 7), mat(kleur, { flatShading: true }), 0, 0.45 + 0.6 * hoog, 0));
  g.add(mesh(new THREE.ConeGeometry(0.4, 0.9 * hoog, 7), mat(kleur, { flatShading: true }), 0, 0.45 + 1.15 * hoog, 0));
  return g;
}
function loofboom(kleur = '#4caf6a', appels = false) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.7, 6), mat('#7a5232'), 0, 0.35, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(0.6, 0), mat(kleur, { flatShading: true }), 0, 1.0, 0));
  g.add(mesh(new THREE.IcosahedronGeometry(0.42, 0), mat(kleur, { flatShading: true }), 0.35, 1.25, 0.1));
  if (appels) for (let i = 0; i < 7; i++) {
    const a = i * 0.9;
    g.add(mesh(new THREE.SphereGeometry(0.08, 8, 6), gloeit('#e02a3a', 0.4), Math.cos(a) * 0.5, 0.9 + (i % 3) * 0.18, Math.sin(a) * 0.5));
  }
  return g;
}
function palm() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) g.add(mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.32, 6), mat('#9c7346'), i * 0.04, 0.16 + i * 0.3, 0));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const blad = mesh(new THREE.ConeGeometry(0.17, 0.75, 4), mat('#3fae5a', { flatShading: true }), 0.2 + Math.cos(a) * 0.3, 1.5, Math.sin(a) * 0.3);
    blad.scale.set(1, 1, 0.35);
    blad.rotation.set(0, -a, 1.95);
    g.add(blad);
  }
  return g;
}
function huisje(dak = '#d9534f') {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1, 0.75, 0.85), mat('#f6e7cf'), 0, 0.37, 0));
  const d = mesh(new THREE.ConeGeometry(0.85, 0.6, 4), mat(dak, { flatShading: true }), 0, 1.05, 0);
  d.rotation.y = Math.PI / 4; d.scale.set(1, 1, 0.85); g.add(d);
  g.add(mesh(new THREE.BoxGeometry(0.22, 0.38, 0.04), mat('#7a4a2a'), 0, 0.19, 0.44));
  for (const x of [-0.3, 0.3]) g.add(mesh(new THREE.BoxGeometry(0.18, 0.16, 0.04), gloeit('#ffd166', 1.4), x, 0.45, 0.44));
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.4, 0.14), mat('#9a6a5a'), 0.28, 1.1, -0.15));
  return g;
}
function molen() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.32, 0.5, 1.8, 10), mat('#f1e3c8'), 0, 0.9, 0));
  g.add(mesh(new THREE.ConeGeometry(0.42, 0.5, 10), mat('#a0522d'), 0, 2.05, 0));
  const wieken = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.add(mesh(new THREE.BoxGeometry(0.1, 1.1, 0.03), mat('#fff8ef'), 0, 0.55, 0));
    arm.rotation.z = (i / 4) * Math.PI * 2;
    wieken.add(arm);
  }
  wieken.position.set(0, 1.55, 0.48);
  g.add(wieken);
  g.userData.wieken = wieken;
  return g;
}
function paleis() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2, 0.9, 1.4), mat('#f4e3c3'), 0, 0.45, 0));
  g.add(mesh(new THREE.SphereGeometry(0.62, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), gloeit('#f2c14e', 0.35), 0, 0.9, 0));
  g.add(mesh(new THREE.ConeGeometry(0.1, 0.35, 8), gloeit('#f2c14e', 0.35), 0, 1.65, 0));
  for (const x of [-1.05, 1.05]) {
    g.add(mesh(new THREE.CylinderGeometry(0.14, 0.16, 1.9, 10), mat('#f4e3c3'), x, 0.95, 0.5));
    g.add(mesh(new THREE.SphereGeometry(0.2, 12, 8), gloeit('#f2c14e', 0.35), x, 1.95, 0.5));
  }
  g.add(mesh(new THREE.BoxGeometry(0.4, 0.55, 0.04), mat('#5b3fd6'), 0, 0.28, 0.71));
  return g;
}
function paddenstoel(kleur = '#e03c5a', grootte = 1, gloei = false) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 10), mat('#fff4e0'), 0, 0.3, 0));
  g.add(mesh(new THREE.SphereGeometry(0.42, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), gloei ? gloeit(kleur, 1.2) : mat(kleur), 0, 0.58, 0));
  if (!gloei) for (let i = 0; i < 6; i++) {
    const a = i * 1.05;
    g.add(mesh(new THREE.SphereGeometry(0.05, 6, 4), mat('#ffffff'), Math.cos(a) * 0.26, 0.86 - (i % 2) * 0.06, Math.sin(a) * 0.26));
  }
  g.scale.setScalar(grootte);
  return g;
}
function theetafel() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 20), mat('#f7f1ff'), 0, 0.62, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.6, 8), mat('#8d5bd6'), 0, 0.3, 0));
  const pot = emojiSprite('🫖', 0.5); pot.position.set(0, 0.92, 0); g.add(pot);
  for (let i = 0; i < 4; i++) { const k = emojiSprite('☕', 0.28); k.position.set(Math.cos(i * 1.6) * 0.5, 0.78, Math.sin(i * 1.6) * 0.5); g.add(k); }
  return g;
}
function piratenschip() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(2.2, 0.5, 0.8), mat('#7a4a2a'), 0, 0.15, 0));
  g.add(mesh(new THREE.BoxGeometry(0.6, 0.4, 0.8), mat('#6a3e22'), -0.85, 0.5, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2, 6), mat('#5a3a1a'), 0.1, 1.3, 0));
  const zeil = mesh(new THREE.PlaneGeometry(1.0, 1.0), mat('#fbf3e0', { side: THREE.DoubleSide }), 0.1, 1.4, 0);
  zeil.rotation.y = Math.PI / 2; g.add(zeil);
  const vlag = emojiSprite('🏴‍☠️', 0.5); vlag.position.set(0.1, 2.45, 0); g.add(vlag);
  return g;
}
function krokodil() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(1.2, 0.2, 0.36), mat('#3f9a4a', { flatShading: true }), 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.5, 0.12, 0.26), mat('#3f9a4a', { flatShading: true }), 0.8, -0.02, 0));
  for (const z of [-0.1, 0.1]) {
    g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), mat('#ffffff'), 0.45, 0.14, z));
    g.add(mesh(new THREE.SphereGeometry(0.035, 6, 4), mat('#111111'), 0.5, 0.16, z));
  }
  return g;
}
function rapunzelToren() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.55, 0.7, 4.2, 14), mat('#d8cbbb'), 0, 2.1, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.9, 14), mat('#e6dccd'), 0, 4.6, 0));
  g.add(mesh(new THREE.ConeGeometry(1.05, 1.4, 14), mat('#7b5cf0'), 0, 5.75, 0));
  g.add(mesh(new THREE.BoxGeometry(0.3, 0.4, 0.05), gloeit('#ffd166', 1.6), 0, 4.65, 0.86));
  const haar = mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.4, 6), gloeit('#ffd34d', 0.3), 0.05, 2.4, 0.95);
  haar.rotation.x = 0.12; g.add(haar);
  return g;
}
function heg(lengte) { return mesh(new THREE.BoxGeometry(lengte, 0.8, 0.35), mat('#2f7d3a', { flatShading: true }), 0, 0.4, 0); }
function koraal(kleur) {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const c = mesh(new THREE.ConeGeometry(0.08, 0.6 + (i % 2) * 0.3, 6), gloeit(kleur, 0.5), (i - 1.5) * 0.12, 0.35, (i % 2) * 0.1);
    c.rotation.z = (i - 1.5) * 0.25; g.add(c);
  }
  return g;
}
function grot() {
  const g = new THREE.Group();
  const rots = mesh(new THREE.DodecahedronGeometry(1.4, 0), mat('#3b2f5a', { flatShading: true }), 0, 0.6, 0);
  rots.scale.set(1.3, 0.9, 1); g.add(rots);
  g.add(mesh(new THREE.CircleGeometry(0.55, 16), mat('#0b0618'), 0, 0.5, 1.25));
  for (const x of [-0.2, 0.2]) g.add(mesh(new THREE.SphereGeometry(0.07, 8, 6), gloeit('#ffe14d', 3), x, 0.65, 1.28));
  return g;
}

// ---------- landschap ----------
export function maakLandschap(scene, route) {
  const r = rng(7);
  const bewegend = [];   // functies die elke frame iets doen: f(t, dt)
  const { plek, richting, terrein, dichtsbij, kasteel, MEREN } = route;
  const aantal = plek.length - 2;

  // Grenzen van de wereld
  const xs = plek.map(p => p.x), zs = plek.map(p => p.z);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, mz = (Math.min(...zs) + Math.max(...zs)) / 2;
  const W = Math.max(...xs) - Math.min(...xs) + 30, H = Math.max(...zs) - Math.min(...zs) + 26;

  // Terrein met kleuren per gebied
  const geo = new THREE.PlaneGeometry(W, H, Math.round(W * 3.6), Math.round(H * 3.6));
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, kleuren = [];
  const gras = new THREE.Color('#3e7f57'), zand = new THREE.Color('#d8c48a'), diep = new THREE.Color('#2b4f6b'),
        rots = new THREE.Color('#7d7799'), sneeuw = new THREE.Color('#f4f6ff');
  const gebiedKleur = GEBIEDEN.map(g => new THREE.Color(g.grond));
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + mx, z = pos.getZ(i) + mz;
    const info = dichtsbij(x, z);
    const h = terrein(x, z, info);
    pos.setXYZ(i, x, h, z);
    const vak = Math.round(info.s / route.tussen);
    const g = GEBIEDEN.indexOf(gebiedVan(vak));
    const k = gras.clone().lerp(gebiedKleur[g], Math.exp(-(info.d * info.d) / (2 * 4.5 * 4.5)));
    if (h < WATER + 0.25) k.lerp(zand, THREE.MathUtils.clamp((WATER + 0.25 - h) * 3, 0, 1));
    if (h < WATER - 0.2) k.lerp(diep, THREE.MathUtils.clamp((WATER - 0.2 - h), 0, 1));
    if (h > 2.6) k.lerp(rots, THREE.MathUtils.clamp((h - 2.6) / 1.2, 0, 1));
    if (h > 4.6) k.lerp(sneeuw, THREE.MathUtils.clamp((h - 4.6) / 0.8, 0, 1));
    kleuren.push(k.r, k.g, k.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(kleuren, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  land.receiveShadow = true;
  scene.add(land);

  // Water
  const water = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 1, 1),
    new THREE.MeshStandardMaterial({ color: '#3a86c8', transparent: true, opacity: 0.82, roughness: 0.15, metalness: 0.2, emissive: '#123a6a', emissiveIntensity: 0.4 }));
  water.rotation.x = -Math.PI / 2;
  water.position.set(mx, WATER, mz);
  scene.add(water);
  bewegend.push(t => { water.position.y = WATER + Math.sin(t * 0.8) * 0.025; });
  for (const m of MEREN) for (let i = 0; i < 14; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: vlekTextuur('rgba(200,230,255,0.9)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    const a = r() * Math.PI * 2, d = r() * m.r * 0.6;
    s.position.set(m.x + Math.cos(a) * d, WATER + 0.03, m.z + Math.sin(a) * d);
    s.scale.set(0.35, 0.35, 1); scene.add(s);
    const fase = r() * 6;
    bewegend.push(t => { s.material.opacity = Math.max(0, Math.sin(t * 2 + fase)); });
  }

  // Zandpad onder de tegels; boven water wordt het een houten brug
  {
    const stappen = Math.ceil(route.L / 0.25), breedte = 0.72;
    const posW = [], kleurW = [], idx = [];
    const zandK = new THREE.Color('#c9a46a'), houtK = new THREE.Color('#8a5a3a');
    for (let i = 0; i <= stappen; i++) {
      const s = (i / stappen) * route.L;
      const p = route.curve.getPointAt(i / stappen);
      const t = route.curve.getTangentAt(i / stappen); t.y = 0; t.normalize();
      const nx = -t.z, nz = t.x;
      const padH = route.hoogteOpS(s) - 0.03;
      for (const kant of [-1, 1]) {
        const x = p.x + nx * breedte * kant, z = p.z + nz * breedte * kant;
        const grond = terrein(x, z);
        const brug = padH - grond > 0.35;
        posW.push(x, brug ? padH : Math.max(grond + 0.03, Math.min(padH, grond + 0.12)), z);
        const k = brug ? houtK : zandK;
        kleurW.push(k.r, k.g, k.b);
      }
      if (i < stappen) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(posW, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(kleurW, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const weg = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
    weg.receiveShadow = true;
    scene.add(weg);
  }

  // Hulpjes om dingen vlak naast het pad te zetten
  const plekVrij = (x, z, marge = 1.35) => dichtsbij(x, z).d > marge && Math.hypot(x - kasteel.x, z - kasteel.z) > 3;
  const opLand = (x, z) => terrein(x, z) > WATER + 0.12;
  const zet = (obj, x, z, y) => { obj.position.set(x, y ?? terrein(x, z), z); scene.add(obj); return obj; };
  function plekkenBij(gebied, aantalPlekken, { min = 1.8, max = 4.2, land = true, marge = 1.35 } = {}) {
    const uit = [];
    for (let poging = 0; poging < 400 && uit.length < aantalPlekken; poging++) {
      const vak = gebied.van + Math.floor(r() * (gebied.tot - gebied.van + 1));
      const p = plek[Math.min(vak, aantal)], d = richting[Math.min(vak, aantal)];
      const kant = r() < 0.5 ? -1 : 1, afstand = min + r() * (max - min);
      const x = p.x - d.z * kant * afstand + (r() - 0.5), z = p.z + d.x * kant * afstand + (r() - 0.5);
      if (!plekVrij(x, z, marge)) continue;
      if (land && !opLand(x, z)) continue;
      if (uit.some(([ux, uz]) => Math.hypot(ux - x, uz - z) < 1.1)) continue;
      uit.push([x, z, Math.atan2(p.x - x, p.z - z)]);
    }
    return uit;
  }
  const gebied = id => GEBIEDEN.find(g => g.id === id);
  const rookBronnen = [];

  // ----- Dorp -----
  for (const [x, z, kijk] of plekkenBij(gebied('dorp'), 4, { min: 2, max: 3.6 })) {
    const h = huisje(['#d9534f', '#4a7bd0', '#e0a030', '#8e5bd6'][rookBronnen.length % 4]);
    h.rotation.y = kijk; zet(h, x, z);
    const s = Math.sin(kijk), c = Math.cos(kijk);
    rookBronnen.push(new THREE.Vector3(x + 0.28 * c - 0.15 * s, terrein(x, z) + 1.35, z - 0.28 * s - 0.15 * c));
  }
  for (const [x, z, kijk] of plekkenBij(gebied('dorp'), 1, { min: 3.2, max: 4.5 })) {
    const m = molen(); m.rotation.y = kijk; zet(m, x, z);
    bewegend.push((t, dt) => { m.userData.wieken.rotation.z -= dt * 1.2; });
  }
  for (const [x, z] of plekkenBij(gebied('dorp'), 10, { min: 1.4, max: 3.5, marge: 1.1 })) {
    zet(emojiSprite(['🌷', '🌼', '🌸', '🌻'][Math.floor(r() * 4)], 0.35), x, z, terrein(x, z) + 0.2);
  }

  // ----- Woestijn -----
  for (const [x, z, kijk] of plekkenBij(gebied('woestijn'), 1, { min: 3.4, max: 4.5 })) { const p = paleis(); p.rotation.y = kijk; zet(p, x, z); }
  for (const [x, z] of plekkenBij(gebied('woestijn'), 5, { min: 1.6, max: 4 })) { const p = palm(); p.rotation.y = r() * 6; p.scale.setScalar(0.7 + r() * 0.35); zet(p, x, z); }
  for (const [x, z] of plekkenBij(gebied('woestijn'), 3, { min: 2, max: 4 })) zet(emojiSprite('🌵', 0.6), x, z, terrein(x, z) + 0.3);

  // ----- Wonderland -----
  for (const [x, z, kijk] of plekkenBij(gebied('wonderland'), 1, { min: 2.2, max: 3.2 })) { const t = theetafel(); t.rotation.y = kijk; zet(t, x, z); }
  const kleurenPad = ['#e03c5a', '#ff8c42', '#8d5bd6', '#2fb7c6', '#f2c14e'];
  for (const [x, z] of plekkenBij(gebied('wonderland'), 9, { min: 1.6, max: 4.2 })) {
    const p = paddenstoel(kleurenPad[Math.floor(r() * kleurenPad.length)], 0.8 + r() * 1.4);
    p.rotation.y = r() * 6; zet(p, x, z);
  }
  {
    const [cx, cz] = plekkenBij(gebied('wonderland'), 1, { min: 2.5, max: 3.5 })[0] ?? [plek[17].x + 2, plek[17].z];
    const konijn = emojiSprite('🐇', 0.55); scene.add(konijn);
    bewegend.push(t => {
      const a = t * 0.7, x = cx + Math.cos(a) * 1.1, z = cz + Math.sin(a) * 1.1;
      konijn.position.set(x, terrein(x, z) + 0.3 + Math.abs(Math.sin(t * 6)) * 0.25, z);
    });
  }

  // ----- Lagune -----
  const lagune = MEREN[0];
  {
    const schip = piratenschip(); scene.add(schip);
    const sx = lagune.x - lagune.r * 0.35, sz = lagune.z + lagune.r * 0.3;
    bewegend.push(t => {
      schip.position.set(sx + Math.sin(t * 0.15) * 0.8, WATER + 0.05 + Math.sin(t * 1.3) * 0.06, sz);
      schip.rotation.set(Math.sin(t * 1.1) * 0.05, 0.6 + Math.sin(t * 0.15) * 0.2, Math.sin(t * 0.9) * 0.06);
    });
    const kroko = krokodil(); scene.add(kroko);
    bewegend.push(t => {
      const a = t * 0.25, x = lagune.x + Math.cos(a) * lagune.r * 0.45, z = lagune.z + Math.sin(a) * lagune.r * 0.3;
      kroko.position.set(x, WATER + 0.02 + Math.sin(t * 2) * 0.03, z);
      kroko.rotation.y = -a - Math.PI / 2;
    });
  }
  for (const [x, z] of plekkenBij(gebied('lagune'), 4, { min: 1.8, max: 4.2 })) { const p = palm(); p.rotation.y = r() * 6; p.scale.setScalar(0.75 + r() * 0.3); zet(p, x, z); }

  // ----- Torenbos (met zwevende lantaarns) -----
  for (const [x, z, kijk] of plekkenBij(gebied('torenbos'), 1, { min: 3.6, max: 5 })) { const t = rapunzelToren(); t.rotation.y = kijk; t.scale.setScalar(0.72); zet(t, x, z); }
  for (const [x, z] of plekkenBij(gebied('torenbos'), 10, { min: 1.6, max: 4.5 })) zet(boom(['#2a8f62', '#26936a', '#1f7a5a'][Math.floor(r() * 3)], 0.9 + r() * 0.6), x, z);
  {
    const centrum = plek[Math.round((gebied('torenbos').van + gebied('torenbos').tot) / 2)];
    const lantaarnTex = vlekTextuur('rgba(255,170,70,1)');
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: lantaarnTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      s.scale.set(0.32, 0.4, 1); scene.add(s);
      const ox = (r() - 0.5) * 12, oz = (r() - 0.5) * 9, snel = 0.25 + r() * 0.25, fase = r() * 20;
      bewegend.push(t => {
        const h = ((t * snel + fase) % 10);
        s.position.set(centrum.x + ox + Math.sin(t * 0.5 + fase) * 0.4, centrum.y + 0.5 + h, centrum.z + oz);
        s.material.opacity = Math.min(1, h) * Math.min(1, (10 - h) / 2);
      });
    }
  }

  // ----- Doolhof -----
  for (const [x, z, kijk] of plekkenBij(gebied('doolhof'), 9, { min: 1.5, max: 4.2, marge: 1.25 })) {
    const h = heg(1.2 + r() * 1.6); h.rotation.y = kijk + (r() < 0.5 ? 0 : Math.PI / 2); zet(h, x, z);
    for (let i = 0; i < 3; i++) zet(mesh(new THREE.SphereGeometry(0.08, 8, 6), gloeit('#e02a3a', 0.5)), x + (r() - 0.5) * 0.8, z + (r() - 0.5) * 0.4, terrein(x, z) + 0.82);
  }
  for (const [x, z] of plekkenBij(gebied('doolhof'), 3, { min: 2, max: 4 })) zet(emojiSprite('❤️', 0.6), x, z, terrein(x, z) + 1.1);

  // ----- Zee (Ursula) -----
  const zee = MEREN[1];
  {
    const gx = zee.x + zee.r * 0.4, gz = zee.z;
    const g = grot(); g.rotation.y = Math.atan2(plek[50].x - gx, plek[50].z - gz);
    zet(g, gx, gz, WATER - 0.4);
    for (let i = 0; i < 10; i++) {
      const a = r() * Math.PI * 2, d = r() * zee.r * 0.6;
      zet(koraal(['#ff6f91', '#ffb347', '#b388ff', '#4cc9f0'][i % 4]), zee.x + Math.cos(a) * d, zee.z + Math.sin(a) * d, WATER - 0.3);
    }
    const bubbelTex = emojiTextuur('🫧');
    for (let i = 0; i < 18; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bubbelTex, transparent: true, depthWrite: false }));
      s.scale.set(0.25, 0.25, 1); scene.add(s);
      const a = r() * Math.PI * 2, d = r() * zee.r * 0.6, fase = r() * 5;
      bewegend.push(t => {
        const h = (t * 0.6 + fase) % 3;
        s.position.set(zee.x + Math.cos(a) * d + Math.sin(t + fase) * 0.1, WATER - 0.2 + h, zee.z + Math.sin(a) * d);
        s.material.opacity = 1 - h / 3;
      });
    }
  }

  // ----- Sprookjesbos -----
  for (const [x, z] of plekkenBij(gebied('sprookjesbos'), 9, { min: 1.5, max: 4.5 })) zet(boom('#1d4f3f', 1.2 + r() * 0.6), x, z);
  for (const [x, z] of plekkenBij(gebied('sprookjesbos'), 6, { min: 1.4, max: 3.5, marge: 1.15 })) {
    zet(paddenstoel(['#4cf0d8', '#b388ff'][Math.floor(r() * 2)], 0.45, true), x, z);
  }
  for (const [x, z] of plekkenBij(gebied('sprookjesbos'), 1, { min: 2, max: 3 })) zet(loofboom('#3f8f4f', true), x, z);
  for (const [x, z, kijk] of plekkenBij(gebied('sprookjesbos'), 1, { min: 2.8, max: 4 })) {
    const h = huisje('#6b4a8f'); h.rotation.y = kijk; h.scale.setScalar(0.8); zet(h, x, z);
    rookBronnen.push(new THREE.Vector3(x, terrein(x, z) + 1.15, z));
  }

  // ----- Bomen verspreid over de rest van de wereld en op de bergen -----
  for (let i = 0; i < 260; i++) {
    const x = mx + (r() - 0.5) * W * 0.95, z = mz + (r() - 0.5) * H * 0.95;
    if (!plekVrij(x, z, 3.2) || !opLand(x, z)) continue;
    const h = terrein(x, z);
    const b = h > 2.8 ? boom('#2f6f5f', 0.8 + r() * 0.5)
      : r() < 0.6 ? boom(['#2a8f62', '#26936a', '#1f7a5a'][i % 3], 0.8 + r() * 0.7) : loofboom(['#4caf6a', '#5fbf6a'][i % 2]);
    b.rotation.y = r() * 6; zet(b, x, z, h);
  }

  // ----- Rook uit de schoorstenen -----
  const rookTex = emojiTextuur('☁️');
  for (const bron of rookBronnen) for (let i = 0; i < 4; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: rookTex, transparent: true, depthWrite: false }));
    scene.add(s);
    const fase = i * 0.75;
    bewegend.push(t => {
      const h = (t * 0.35 + fase) % 3;
      s.position.set(bron.x + h * 0.25, bron.y + h * 0.7, bron.z);
      const sch = 0.2 + h * 0.18; s.scale.set(sch, sch, 1);
      s.material.opacity = 0.7 * (1 - h / 3);
    });
  }

  // ----- Wolken -----
  for (let i = 0; i < 9; i++) {
    const wolk = new THREE.Group();
    for (let j = 0; j < 5; j++) {
      const bol = new THREE.Mesh(new THREE.SphereGeometry(0.7 + r() * 0.6, 10, 8), mat('#d9d4ff', { transparent: true, opacity: 0.55, roughness: 1 }));
      bol.position.set(j * 0.8 - 1.6, r() * 0.4, (r() - 0.5) * 0.8);
      wolk.add(bol);
    }
    scene.add(wolk);
    const hoogte = 9 + r() * 5, zz = mz + (r() - 0.5) * H, snel = 0.25 + r() * 0.3, start = r() * W;
    bewegend.push(t => { wolk.position.set(mx - W / 2 + ((start + t * snel) % (W + 10)) - 5, hoogte, zz); });
  }

  // ----- Vogels -----
  const vleugel = new THREE.BoxGeometry(0.35, 0.02, 0.12);
  for (let i = 0; i < 7; i++) {
    const vogel = new THREE.Group();
    const l = new THREE.Mesh(vleugel, mat('#f4f0ff')), rr = new THREE.Mesh(vleugel, mat('#f4f0ff'));
    l.position.x = -0.17; rr.position.x = 0.17; vogel.add(l, rr);
    scene.add(vogel);
    const cx = mx + (r() - 0.5) * W * 0.6, cz = mz + (r() - 0.5) * H * 0.6, straal = 3 + r() * 4, h = 5 + r() * 3, snel = 0.3 + r() * 0.2, fase = r() * 6;
    bewegend.push(t => {
      const a = t * snel + fase;
      vogel.position.set(cx + Math.cos(a) * straal, h + Math.sin(t * 0.7 + fase) * 0.4, cz + Math.sin(a) * straal);
      vogel.rotation.y = -a;
      const flap = Math.sin(t * 9 + fase) * 0.6;
      l.rotation.z = flap; rr.rotation.z = -flap;
    });
  }

  // ----- Vuurvliegjes langs het pad -----
  {
    const vliegPos = [], basis = [];
    for (let i = 0; i < 160; i++) {
      const p = plek[Math.floor(r() * aantal) + 1];
      const x = p.x + (r() - 0.5) * 6, z = p.z + (r() - 0.5) * 6, y = Math.max(terrein(x, z), WATER) + 0.4 + r() * 1.6;
      vliegPos.push(x, y, z); basis.push(x, y, z);
    }
    const vg = new THREE.BufferGeometry();
    vg.setAttribute('position', new THREE.Float32BufferAttribute(vliegPos, 3));
    scene.add(new THREE.Points(vg, new THREE.PointsMaterial({ map: vlekTextuur('rgba(255,240,150,1)'), color: '#fff1a0', size: 0.25,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })));
    bewegend.push(t => {
      const p = vg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setY(i, basis[i * 3 + 1] + Math.sin(t * 1.3 + i) * 0.25);
        p.setX(i, basis[i * 3] + Math.sin(t * 0.5 + i * 2.1) * 0.3);
      }
      p.needsUpdate = true;
    });
  }

  // ----- Vallende sterren -----
  {
    const ster = new THREE.Sprite(new THREE.SpriteMaterial({ map: vlekTextuur('rgba(255,255,255,1)'), transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    ster.scale.set(1.2, 1.2, 1); scene.add(ster);
    let start = -10;
    const van = new THREE.Vector3(), naar = new THREE.Vector3();
    bewegend.push(t => {
      if (t - start > 7) {
        start = t;
        van.set(mx + (r() - 0.5) * 60, 30 + r() * 10, mz - 30 - r() * 20);
        naar.copy(van).add(new THREE.Vector3(14 + r() * 10, -8, 0));
      }
      const v = (t - start) / 1.1;
      ster.visible = v < 1;
      if (v < 1) { ster.position.lerpVectors(van, naar, v); ster.material.opacity = Math.sin(v * Math.PI); }
    });
  }

  return { tik(t, dt) { for (const f of bewegend) f(t, dt); } };
}

/** Sprookjeskasteel uit eenvoudige vormen, met vuurwerk erboven. */
export function maakKasteel(scene, midden, kijkNaar) {
  const g = new THREE.Group();
  const muur = new THREE.MeshStandardMaterial({ color: '#fbe9f6', roughness: 0.7 });
  const dak = new THREE.MeshStandardMaterial({ color: '#7b5cf0', roughness: 0.5 });
  const raam = new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: '#ffb020', emissiveIntensity: 1.6 });
  const vlagMat = new THREE.MeshStandardMaterial({ color: '#ff5d8f', side: THREE.DoubleSide });
  const vlaggen = [];

  const toren = (x, z, r, h, dakH) => {
    const t = new THREE.Group();
    t.add(mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 18), muur, 0, h / 2, 0));
    t.add(mesh(new THREE.ConeGeometry(r * 1.3, dakH, 18), dak, 0, h + dakH / 2, 0));
    const stok = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 4), muur);
    stok.position.y = h + dakH + 0.2; t.add(stok);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.16), vlagMat);
    v.position.set(0.15, h + dakH + 0.34, 0); t.add(v); vlaggen.push(v);
    for (let i = 0; i < 2; i++) t.add(mesh(new THREE.BoxGeometry(0.1, 0.18, 0.04), raam, 0, h * (0.45 + i * 0.3), r * 0.98));
    t.position.set(x, 0, z);
    g.add(t);
  };
  g.add(mesh(new THREE.BoxGeometry(2.4, 1.1, 1.2), muur, 0, 0.55, 0));
  for (let i = 0; i < 9; i++) g.add(mesh(new THREE.BoxGeometry(0.16, 0.16, 1.2), muur, -1.12 + i * 0.28, 1.18, 0));
  g.add(mesh(new THREE.BoxGeometry(0.64, 0.5, 0.06), new THREE.MeshStandardMaterial({ color: '#4b2fb8' }), 0, 0.25, 0.61));
  for (const x of [-0.75, 0.75]) g.add(mesh(new THREE.BoxGeometry(0.16, 0.26, 0.04), raam, x, 0.65, 0.61));
  toren(-1.35, -0.1, 0.32, 1.6, 0.8); toren(1.35, -0.1, 0.32, 1.6, 0.8);
  toren(-0.7, -0.35, 0.36, 2.1, 1.0); toren(0.7, -0.35, 0.36, 2.1, 1.0);
  toren(0, -0.2, 0.5, 2.8, 1.35);
  g.add(mesh(new THREE.CylinderGeometry(1.9, 2.3, 1.2, 20), new THREE.MeshStandardMaterial({ color: '#8a86a8', roughness: 1, flatShading: true }), 0, -0.6, 0));

  g.position.copy(midden);
  if (kijkNaar) g.rotation.y = Math.atan2(kijkNaar.x - midden.x, kijkNaar.z - midden.z);
  scene.add(g);

  const licht = new THREE.PointLight('#ffb6e1', 18, 11, 1.6);
  licht.position.set(midden.x, midden.y + 2.2, midden.z);
  scene.add(licht);

  const bord = new THREE.Sprite(new THREE.SpriteMaterial({ map: bordjeTextuur('63 · Het kasteel', { breed: 800, hoog: 160 }), transparent: true }));
  bord.scale.set(2.5, 0.5, 1);
  bord.position.set(midden.x, midden.y + 4.6, midden.z);
  scene.add(bord);

  // Vuurwerk boven het kasteel
  const kleuren = ['#ffd166', '#ff8fd8', '#7fdcff'];
  const vonkTex = vlekTextuur('rgba(255,255,255,1)');
  const knallen = kleuren.map((kleur, k) => {
    const vonken = [];
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: vonkTex, color: kleur, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      s.scale.set(0.3, 0.3, 1); s.visible = false; scene.add(s);
      const a = (i / 26) * Math.PI * 2, b = (i % 2 ? 0.6 : 1);
      vonken.push({ s, dir: new THREE.Vector3(Math.cos(a) * b, Math.sin(a) * b * 0.8 + 0.2, Math.sin(a * 1.7) * 0.5) });
    }
    return { vonken, fase: k * 1.6, plek: new THREE.Vector3(), laatste: -1 };
  });
  return {
    tik(t) {
      vlaggen.forEach((v, i) => { v.rotation.y = Math.sin(t * 4 + i) * 0.5; });
      for (const kn of knallen) {
        const ronde = Math.floor((t + kn.fase) / 4.8), c = (t + kn.fase) % 4.8;
        if (ronde !== kn.laatste) {
          kn.laatste = ronde;
          kn.plek.set(midden.x + (Math.random() - 0.5) * 5, midden.y + 6 + Math.random() * 2.5, midden.z + (Math.random() - 0.5) * 3);
        }
        const v = c / 1.6;
        for (const vk of kn.vonken) {
          vk.s.visible = v < 1;
          if (v < 1) { vk.s.position.copy(kn.plek).addScaledVector(vk.dir, v * 2.2); vk.s.position.y -= v * v * 0.8; vk.s.material.opacity = 1 - v; }
        }
      }
    },
  };
}

export function maakStartBord(scene, plek, richting) {
  const zij = new THREE.Vector3(richting.z, 0, -richting.x);
  const p = plek.clone().addScaledVector(zij, 0.9).addScaledVector(richting, -0.3);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bordjeTextuur('START'), transparent: true }));
  s.scale.set(1.5, 0.47, 1);
  s.position.set(p.x, p.y + 1.05, p.z);
  scene.add(s);
  scene.add(mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.85, 6), mat('#7a5532'), p.x, p.y + 0.42, p.z));
}
