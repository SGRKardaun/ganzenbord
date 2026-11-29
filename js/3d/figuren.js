// Speelfiguren voor het 3D-bord.
// - Geanimeerde modellen (CC0, Quaternius via poly.pizza): robot, kikker, panda, hondje, alpaca, mannetje.
//   De foto van de speler zweeft dan in een rondje boven het hoofd.
// - Zelfgemaakt: gans en teddybeer; daar is de foto het hoofd.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as kloonSkelet } from 'three/examples/jsm/utils/SkeletonUtils.js';

export const FIGUREN = [
  { id: 'robot',    naam: 'Robot',     emoji: '🤖' },
  { id: 'panda',    naam: 'Panda',     emoji: '🐼' },
  { id: 'hondje',   naam: 'Hondje',    emoji: '🐕' },
  { id: 'alpaca',   naam: 'Alpaca',    emoji: '🦙' },
  { id: 'kikker',   naam: 'Kikker',    emoji: '🐸' },
  { id: 'mannetje', naam: 'Mannetje',  emoji: '🧒' },
  { id: 'gans',     naam: 'Gans',      emoji: '🪿' },
  { id: 'teddy',    naam: 'Teddybeer', emoji: '🧸' },
];

// Welke animaties bij welk figuur horen (de eerste die bestaat wordt gebruikt).
const MODEL = {
  robot:    { hoogte: 0.95, rust: ['Robot_Idle'], lopen: ['Robot_Walking'], rennen: ['Robot_Running'], springen: ['Robot_Jump'], blij: ['Robot_Dance', 'Robot_Wave'], snelheid: 1.4 },
  kikker:   { hoogte: 0.3,  rust: ['Frog_Idle'], lopen: ['Frog_Jump'], rennen: ['Frog_Jump'], springen: ['Frog_Jump'], blij: ['Frog_Jump'], snelheid: 1.6 },
  panda:    { hoogte: 0.78, rust: ['Idle'], lopen: ['Walk'], rennen: ['Run'], springen: ['Jump'], blij: ['Wave', 'Yes'], snelheid: 1.5 },
  hondje:   { hoogte: 0.6,  rust: ['Idle'], lopen: ['Walk'], rennen: ['Gallop'], springen: ['Gallop_Jump'], blij: ['Idle_2'], snelheid: 1.5 },
  alpaca:   { hoogte: 0.95, rust: ['Idle'], lopen: ['Walk'], rennen: ['Gallop'], springen: ['Gallop_Jump'], blij: ['Idle_2'], snelheid: 1.4 },
  mannetje: { hoogte: 0.85, rust: ['Idle'], lopen: ['Walk'], rennen: ['Run'], springen: ['Jump'], blij: ['Wave', 'Yes'], snelheid: 1.5 },
};
const KOP = {
  robot:    { maat: 0.44, omhoog: 0.11, vooruit: 0.0 },
  panda:    { maat: 0.46, omhoog: 0.1, vooruit: 0.0 },
  mannetje: { maat: 0.46, omhoog: 0.14, vooruit: 0.0 },
  hondje:   { maat: 0.34, omhoog: 0.08, vooruit: 0.06 },
  alpaca:   { maat: 0.34, omhoog: 0.1, vooruit: 0.05 },
  kikker:   { maat: 0.36, omhoog: 0.1, vooruit: 0.05 },
};
const geladen = new Map();   // id -> { scene, clips, hoogte, bodem }

export async function laadFiguren(basis = 'modellen/') {
  const loader = new GLTFLoader();
  await Promise.all(Object.keys(MODEL).map(id => new Promise(res => {
    loader.load(basis + 'fig_' + id + '.glb', gltf => {
      gltf.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
      const box = new THREE.Box3().setFromObject(gltf.scene);
      geladen.set(id, { scene: gltf.scene, clips: gltf.animations, hoogte: Math.max(0.01, box.max.y - box.min.y), bodem: box.min.y });
      res();
    }, undefined, () => res());
  })));
  return geladen.size;
}

const zoekClip = (clips, namen) => {
  for (const n of namen) {
    const c = clips.find(c => c.name === n) ?? clips.find(c => c.name.endsWith('|' + n));
    if (c) return c;
  }
  return null;
};

/** Figuur op basis van een geanimeerd model, of null als het (nog) niet geladen is. */
function maakModelFiguur(id) {
  const bron = geladen.get(id), cfg = MODEL[id];
  if (!bron) return null;
  const g = new THREE.Group();
  const kopie = kloonSkelet(bron.scene);
  const s = cfg.hoogte / bron.hoogte;
  kopie.scale.setScalar(s);
  kopie.position.y = -bron.bodem * s;
  g.add(kopie);
  const mixer = new THREE.AnimationMixer(kopie);
  const acties = {};
  for (const soort of ['rust', 'lopen', 'rennen', 'springen', 'blij']) {
    const clip = zoekClip(bron.clips, cfg[soort]);
    if (clip) acties[soort] = mixer.clipAction(clip);
  }
  let huidig = null;
  const speel = soort => {
    const a = acties[soort] ?? acties.rust;
    if (!a || a === huidig) return;
    a.reset().fadeIn(0.18).play();
    a.timeScale = soort === 'rust' ? 1 : cfg.snelheid;
    huidig?.fadeOut(0.18);
    huidig = a;
  };
  speel('rust');
  // Het hoofd van het model: dat verbergen we, de foto komt ervoor in de plaats.
  let kopBot = null;
  kopie.traverse(o => { if (!kopBot && o.isBone && /^(.*\|)?(robot_)?head$/i.test(o.name)) kopBot = o; });
  if (!kopBot) kopie.traverse(o => { if (!kopBot && o.isBone && /head/i.test(o.name) && !/end|top/i.test(o.name)) kopBot = o; });
  const kopPlek = new THREE.Vector3(), kopY = { waarde: cfg.hoogte };
  let laatste = performance.now();
  return {
    groep: g, kopHoogte: cfg.hoogte, model: true, kopBot, kopPlek, kopY,
    tik(t, loopt, dt) {
      const nu = performance.now();
      dt = dt ?? Math.min(0.05, (nu - laatste) / 1000); laatste = nu;
      speel(loopt ? (loopt === 'snel' ? 'rennen' : 'lopen') : 'rust');
      mixer.update(dt);
      if (kopBot) {
        kopBot.scale.setScalar(0.001);                 // origineel hoofd (met oren, ogen…) wegvouwen
        kopBot.updateWorldMatrix(true, false);
        kopBot.getWorldPosition(kopPlek);
        g.worldToLocal(kopPlek);
      }
    },
    juich() { speel('blij'); },
  };
}

const mats = new Map();
const mat = (kleur, extra = {}) => {
  const k = kleur + JSON.stringify(extra);
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: kleur, roughness: 0.55, ...extra }));
  return mats.get(k);
};
const deel = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; return o; };
const bol = (r, m, x, y, z, sx = 1, sy = 1, sz = 1) => { const o = deel(new THREE.SphereGeometry(r, 18, 14), m, x, y, z); o.scale.set(sx, sy, sz); return o; };
/** Een been/arm die om zijn bovenkant draait. */
function ledemaat(geo, m, x, y, z) {
  const scharnier = new THREE.Group();
  scharnier.position.set(x, y, z);
  const o = deel(geo, m, 0, -geo.parameters.height / 2, 0);
  scharnier.add(o);
  return scharnier;
}

/**
 * @returns {{ groep: THREE.Group, gezicht: THREE.Sprite, tik: (t:number, beweegt:boolean) => void }}
 */
export function maakFiguur(id, kleur, gezichtTex) {
  const m = MODEL[id] && maakModelFiguur(id);
  if (m) {
    const gezicht = new THREE.Sprite(new THREE.SpriteMaterial({ map: gezichtTex, transparent: true }));
    m.groep.add(gezicht);
    const tik = m.tik;
    if (m.kopBot) {
      // De foto ÍS het hoofd: hij volgt het hoofdbot, dus knikt en wiebelt mee met de animatie.
      const k = KOP[id] ?? { maat: 0.42, omhoog: 0.12, vooruit: 0 };
      gezicht.scale.set(k.maat, k.maat, 1);
      m.tik = (t, loopt, dt) => {
        tik(t, loopt, dt);
        gezicht.position.set(m.kopPlek.x, m.kopPlek.y + k.omhoog, m.kopPlek.z + k.vooruit);
        m.kopY.waarde = gezicht.position.y + k.maat / 2;
      };
      m.tik(0, false, 0);
      return { ...m, gezicht, gezichtBoven: false, kopHoogte: m.kopY.waarde };
    }
    // Geen hoofdbot gevonden: foto in een rondje boven het figuur.
    gezicht.scale.set(0.46, 0.46, 1);
    gezicht.position.y = m.kopHoogte + 0.52;
    m.tik = (t, loopt, dt) => { tik(t, loopt, dt); gezicht.position.y = m.kopHoogte + 0.52 + Math.sin(t * 2.4) * 0.03; };
    return { ...m, gezicht, gezichtBoven: true };
  }
  // Zelfgemaakt (of een model dat niet geladen kon worden): val terug op gans/teddy/robot/kikker.
  if (!['gans', 'teddy', 'robot', 'kikker', 'theepot', 'paddenstoel'].includes(id)) id = 'teddy';
  const g = new THREE.Group();
  const accent = mat(kleur, { emissive: kleur, emissiveIntensity: 0.15 });
  const gezicht = new THREE.Sprite(new THREE.SpriteMaterial({ map: gezichtTex, transparent: true }));
  gezicht.scale.set(0.5, 0.5, 1);
  let tik = () => {};

  if (id === 'gans') {
    const wit = mat('#fbfaf5'), oranje = mat('#ff9a1f');
    const lijf = bol(0.26, wit, 0, 0.36, 0, 1, 0.85, 1.35); g.add(lijf);
    const staart = deel(new THREE.ConeGeometry(0.1, 0.22, 8), wit, 0, 0.45, -0.36); staart.rotation.x = -1.1; g.add(staart);
    const nek = deel(new THREE.CylinderGeometry(0.07, 0.09, 0.4, 10), wit, 0, 0.68, 0.18); nek.rotation.x = 0.25; g.add(nek);
    const sjaal = deel(new THREE.TorusGeometry(0.1, 0.035, 8, 16), accent, 0, 0.58, 0.15); sjaal.rotation.x = Math.PI / 2; g.add(sjaal);
    const vleugelL = bol(0.14, wit, -0.24, 0.42, 0, 0.4, 0.8, 1.4), vleugelR = bol(0.14, wit, 0.24, 0.42, 0, 0.4, 0.8, 1.4);
    g.add(vleugelL, vleugelR);
    const snavel = deel(new THREE.ConeGeometry(0.05, 0.16, 8), oranje, 0, 0.74, 0.36); snavel.rotation.x = Math.PI / 2; g.add(snavel);
    const pootL = ledemaat(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), oranje, -0.1, 0.2, 0);
    const pootR = ledemaat(new THREE.CylinderGeometry(0.025, 0.025, 0.18, 6), oranje, 0.1, 0.2, 0);
    for (const p of [pootL, pootR]) p.add(deel(new THREE.BoxGeometry(0.1, 0.02, 0.14), oranje, 0, -0.18, 0.04));
    g.add(pootL, pootR);
    gezicht.position.set(0, 0.98, 0.18); gezicht.scale.set(0.42, 0.42, 1);
    tik = (t, loopt) => {
      const w = loopt ? Math.sin(t * 14) : 0;
      pootL.rotation.x = w * 0.6; pootR.rotation.x = -w * 0.6;
      lijf.rotation.z = w * 0.12; g.rotation.z = w * 0.06;           // waggelen
      const flap = loopt ? Math.sin(t * 20) * 0.5 : Math.sin(t * 2) * 0.05;
      vleugelL.rotation.z = flap; vleugelR.rotation.z = -flap;
      gezicht.position.y = 0.98 + Math.sin(t * 2.2) * 0.02;
    };
  } else if (id === 'teddy') {
    const bruin = mat('#a8703f'), licht = mat('#e8c49a');
    const lijf = bol(0.24, bruin, 0, 0.36, 0, 1, 1.15, 0.9); g.add(lijf);
    g.add(bol(0.13, licht, 0, 0.34, 0.16, 1, 1.2, 0.5));
    const strik = deel(new THREE.BoxGeometry(0.22, 0.08, 0.06), accent, 0, 0.6, 0.18); g.add(strik);
    const armL = ledemaat(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), bruin, -0.26, 0.5, 0);
    const armR = ledemaat(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 8), bruin, 0.26, 0.5, 0);
    const beenL = ledemaat(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), bruin, -0.11, 0.18, 0);
    const beenR = ledemaat(new THREE.CylinderGeometry(0.075, 0.075, 0.18, 8), bruin, 0.11, 0.18, 0);
    g.add(armL, armR, beenL, beenR);
    g.add(bol(0.09, bruin, -0.2, 0.98, -0.04), bol(0.09, bruin, 0.2, 0.98, -0.04));   // oren achter het gezicht
    gezicht.position.set(0, 0.82, 0.05);
    tik = (t, loopt) => {
      const w = loopt ? Math.sin(t * 12) : 0;
      beenL.rotation.x = w * 0.7; beenR.rotation.x = -w * 0.7;
      armL.rotation.x = -w * 0.6; armR.rotation.x = w * 0.6;
      armL.rotation.z = -0.25; armR.rotation.z = 0.25;
      lijf.position.y = 0.36 + Math.abs(w) * 0.03;
      gezicht.position.y = 0.82 + Math.abs(w) * 0.03 + Math.sin(t * 2) * 0.015;
    };
  } else if (id === 'robot') {
    const metaal = mat('#c9d2e3', { metalness: 0.6, roughness: 0.3 }), donker = mat('#4b5570', { metalness: 0.5, roughness: 0.4 });
    const lijf = deel(new THREE.BoxGeometry(0.4, 0.36, 0.28), metaal, 0, 0.42, 0); g.add(lijf);
    const lampje = deel(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshStandardMaterial({ color: kleur, emissive: kleur, emissiveIntensity: 2 }), 0, 0.46, 0.15);
    g.add(lampje);
    const armL = ledemaat(new THREE.BoxGeometry(0.08, 0.26, 0.08), donker, -0.26, 0.56, 0);
    const armR = ledemaat(new THREE.BoxGeometry(0.08, 0.26, 0.08), donker, 0.26, 0.56, 0);
    const beenL = ledemaat(new THREE.BoxGeometry(0.1, 0.22, 0.1), donker, -0.1, 0.24, 0);
    const beenR = ledemaat(new THREE.BoxGeometry(0.1, 0.22, 0.1), donker, 0.1, 0.24, 0);
    g.add(armL, armR, beenL, beenR);
    const antenne = deel(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6), donker, 0, 1.12, 0); g.add(antenne);
    const bolletje = deel(new THREE.SphereGeometry(0.04, 10, 8), new THREE.MeshStandardMaterial({ color: '#ff5d8f', emissive: '#ff5d8f', emissiveIntensity: 2 }), 0, 1.24, 0);
    g.add(bolletje);
    g.add(deel(new THREE.BoxGeometry(0.5, 0.5, 0.05), metaal, 0, 0.86, -0.06));   // 'scherm' achter het gezicht
    gezicht.position.set(0, 0.86, 0.02); gezicht.scale.set(0.44, 0.44, 1);
    tik = (t, loopt) => {
      const w = loopt ? Math.sin(t * 10) : 0;
      beenL.rotation.x = w * 0.5; beenR.rotation.x = -w * 0.5;
      armL.rotation.x = -w * 0.7; armR.rotation.x = w * 0.7;
      bolletje.material.emissiveIntensity = 1.5 + Math.sin(t * 6) * 1;
      lampje.material.emissiveIntensity = 1.5 + Math.sin(t * 3) * 0.8;
      lijf.rotation.y = loopt ? Math.sin(t * 10) * 0.06 : 0;
    };
  } else if (id === 'kikker') {
    const groen = mat('#4cc35a'), buik = mat('#c8f08c');
    const lijf = bol(0.28, groen, 0, 0.26, 0, 1.1, 0.75, 1); g.add(lijf);
    g.add(bol(0.18, buik, 0, 0.22, 0.14, 1, 0.8, 0.6));
    for (const x of [-0.14, 0.14]) {
      g.add(bol(0.09, groen, x, 0.52, 0.05));
      g.add(bol(0.06, mat('#ffffff'), x, 0.56, 0.11));
      g.add(bol(0.03, mat('#111111'), x, 0.57, 0.16));
    }
    const beenL = bol(0.1, groen, -0.24, 0.1, -0.08, 0.8, 0.6, 1.4), beenR = bol(0.1, groen, 0.24, 0.1, -0.08, 0.8, 0.6, 1.4);
    g.add(beenL, beenR);
    const kroon = deel(new THREE.ConeGeometry(0.1, 0.12, 5), mat('#ffd166', { emissive: '#ffb020', emissiveIntensity: 0.4 }), 0, 0.68, 0.02); g.add(kroon);
    const riem = deel(new THREE.TorusGeometry(0.2, 0.03, 8, 20), accent, 0, 0.14, 0.02); riem.rotation.x = Math.PI / 2; g.add(riem);
    gezicht.position.set(0, 0.32, 0.3); gezicht.scale.set(0.36, 0.36, 1);
    tik = (t, loopt) => {
      const sprong = loopt ? Math.abs(Math.sin(t * 9)) : 0;
      lijf.scale.set(1.1 - sprong * 0.1, 0.75 + sprong * 0.2, 1);
      beenL.scale.z = beenR.scale.z = 1.4 + sprong * 0.6;
      gezicht.position.y = 0.32 + sprong * 0.06;
    };
  } else if (id === 'theepot') {
    const porselein = mat('#fdf3f8', { roughness: 0.25 }), goud = mat('#f2c14e', { metalness: 0.5, roughness: 0.3 });
    const pot = bol(0.3, porselein, 0, 0.34, 0, 1, 0.85, 1); g.add(pot);
    const band = deel(new THREE.TorusGeometry(0.28, 0.025, 8, 28), accent, 0, 0.34, 0); band.rotation.x = Math.PI / 2; g.add(band);
    const tuit = deel(new THREE.CylinderGeometry(0.035, 0.06, 0.3, 10), porselein, 0.34, 0.42, 0); tuit.rotation.z = -0.9; g.add(tuit);
    const oor = deel(new THREE.TorusGeometry(0.11, 0.03, 8, 16, Math.PI * 1.2), porselein, -0.3, 0.4, 0); oor.rotation.z = Math.PI * 0.4; g.add(oor);
    const deksel = deel(new THREE.ConeGeometry(0.16, 0.12, 16), porselein, 0, 0.64, 0); g.add(deksel);
    const knop = deel(new THREE.SphereGeometry(0.04, 10, 8), goud, 0, 0.72, 0); g.add(knop);
    gezicht.position.set(0, 0.34, 0.28); gezicht.scale.set(0.38, 0.38, 1);
    tik = (t, loopt) => {
      const h = loopt ? Math.abs(Math.sin(t * 11)) : 0;
      deksel.position.y = 0.64 + h * 0.06 + (loopt ? 0 : Math.max(0, Math.sin(t * 3)) * 0.02);
      knop.position.y = deksel.position.y + 0.08;
      pot.rotation.z = loopt ? Math.sin(t * 11) * 0.12 : 0;
      gezicht.position.y = 0.34 + h * 0.02;
    };
  } else {   // paddenstoel
    const steel = mat('#fff4e0'), hoed = mat('#e03c5a'), wit = mat('#ffffff');
    const stam = deel(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 14), steel, 0, 0.3, 0); g.add(stam);
    const kap = deel(new THREE.SphereGeometry(0.36, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), hoed, 0, 0.5, 0); g.add(kap);
    for (let i = 0; i < 7; i++) { const a = i * 0.9; g.add(bol(0.045, wit, Math.cos(a) * 0.24, 0.72 - (i % 2) * 0.06, Math.sin(a) * 0.24)); }
    g.add(bol(0.05, wit, 0, 0.86, 0));
    const voetL = ledemaat(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), steel, -0.08, 0.1, 0);
    const voetR = ledemaat(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 8), steel, 0.08, 0.1, 0);
    for (const v of [voetL, voetR]) v.add(bol(0.06, accent, 0, -0.12, 0.03, 1, 0.6, 1.4));
    g.add(voetL, voetR);
    gezicht.position.set(0, 0.3, 0.2); gezicht.scale.set(0.34, 0.34, 1);
    tik = (t, loopt) => {
      const w = loopt ? Math.sin(t * 13) : 0;
      voetL.rotation.x = w * 0.7; voetR.rotation.x = -w * 0.7;
      kap.rotation.z = w * 0.08;
      stam.scale.y = 1 + (loopt ? Math.abs(w) * 0.05 : Math.sin(t * 2) * 0.02);
    };
  }

  g.add(gezicht);
  return { groep: g, gezicht, tik, kopHoogte: gezicht.position.y + 0.22, gezichtBoven: false };
}

export const standaardFiguur = index => FIGUREN[index % FIGUREN.length].id;
export const heeftModel = id => geladen.has(id);
