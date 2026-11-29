// Het 3D-bord (Three.js). Heeft dezelfde aanspreekpunten als het 2D-bord
// (fx, cam, plaatsPionnen, pasAan), zodat bord.js niet hoeft te weten welke versie draait.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { tegelOp } from '../regels.js';
import { geluid, wacht } from '../gedeeld.js';
import { maakLucht, maakLandschap, maakKasteel, maakStartBord } from './wereld.js';
import { maakRoute } from './route.js';
import { laadModellen } from './modellen.js';
import { maakFiguur, standaardFiguur, laadFiguren } from './figuren.js';
import { laadPlaatje, tegelTextuur, emojiTextuur, kaartjeTextuur, avatarTextuur, vlekTextuur } from './texturen.js';

const KLEUR = {
  gans: ['#ff9ac8', '#ff4f8b'], spring: ['#7fdcff', '#3a86ff'], dood: ['#ff8a8a', '#c9184a'],
  herberg: ['#ffc78a', '#ff8c42'], vast: ['#c4b5fd', '#7c3aed'], nogmaals: ['#86efc5', '#0ea371'],
  vooruit: ['#fde68a', '#f59e0b'], terug: ['#86efac', '#15803d'], ruil: ['#93dcff', '#0284c7'],
  kaart: ['#f5b4ff', '#a855f7'], gewoon: ['#ffffff', '#e7defc'],
};

// Camerastanden: afstand achter de pion, hoogte, hoe ver vooruit hij kijkt, beeldhoek.
const STAND = {
  volg:     { afstand: 3.3, hoogte: 2.5, vooruit: 1.8, fov: 50 },
  race:     { afstand: 2.3, hoogte: 1.15, vooruit: 2.8, fov: 72 },
  vlieg:    { afstand: 4.2, hoogte: 3.8, vooruit: 1.5, fov: 55 },
  terug:    { afstand: 3.0, hoogte: 2.2, vooruit: 1.2, fov: 52 },
  dichtbij: { afstand: 2.1, hoogte: 1.6, vooruit: 0.4, fov: 46 },
  wijd:     { afstand: 6.5, hoogte: 5.5, vooruit: 1.0, fov: 50 },
};

export function maak3D({ bord, modus, profielVan }) {
  // ---------------- basis ----------------
  const element = document.createElement('div');
  element.className = 'bord bord-3d';
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  element.append(renderer.domElement);

  const donker = document.createElement('div'); donker.className = 'cam-donker';
  const snel = document.createElement('div'); snel.className = 'cam-snel';
  element.append(donker, snel);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog('#3a2272', 30, 95);
  const camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 260);
  if (/lokaal/.test(location.search)) window.__gz3d = { scene, camera, THREE };   // alleen voor testen

  // Nabewerking: zachte gloed (bloom) op alles wat licht geeft.
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(800, 500), 0.55, 0.6, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  scene.add(new THREE.HemisphereLight('#a9a3ff', '#1b2f4a', 1.1));
  const maanlicht = new THREE.DirectionalLight('#dfe4ff', 1.6);
  maanlicht.position.set(-18, 30, 14);
  maanlicht.castShadow = true;
  maanlicht.shadow.mapSize.set(4096, 4096);
  Object.assign(maanlicht.shadow.camera, { left: -26, right: 26, top: 22, bottom: -22, near: 1, far: 90 });
  maanlicht.shadow.bias = -0.0008;
  scene.add(maanlicht);

  // ---------------- route en posities ----------------
  const aantal = bord.eind - 1;
  const route = maakRoute(aantal);
  const plek = route.plek;
  const richting = vak => route.richting[Math.max(0, Math.min(vak, bord.eind))];
  const posities = plek.map(p => [p.x * 100 + 800, p.z * 100 + 505]);   // 2D-schatting, alleen voor de volledigheid
  const tegelHoogte = vak => plek[vak].y - 0.17;

  maakLucht(scene);
  const modellenKlaar = laadModellen();
  const figurenKlaar = laadFiguren();
  const natuur = maakLandschap(scene, route, modellenKlaar);
  const kasteelPlek = route.kasteel.clone();
  kasteelPlek.y = route.basis(kasteelPlek.x, kasteelPlek.z) - 0.1;
  const kasteel = maakKasteel(scene, kasteelPlek, plek[bord.eind]);
  maakStartBord(scene, plek[0], richting(0));

  // ---------------- tegels ----------------
  const tegelGeo = new RoundedBoxGeometry(0.98, 0.16, 0.9, 2, 0.06);
  const sokkelGeo = new THREE.BoxGeometry(0.86, 1, 0.78);
  const sokkelMat = new THREE.MeshStandardMaterial({ color: '#4a3f7a', roughness: 0.9 });
  const medaillonGeo = new THREE.CircleGeometry(0.42, 40);
  const tegelMeshes = {};
  const figuren = [];   // zwevende kaartjes boven speciale tegels
  for (let vakNr = 1; vakNr <= aantal; vakNr++) {
    const tg = { vak: vakNr };
    const t = tegelOp(bord, tg.vak, modus);
    const soort = t ? (t.dood ? 'dood' : t.type) : 'gewoon';
    const [k1, k2] = KLEUR[soort] ?? KLEUR.gewoon;
    const p = plek[tg.vak], d = richting(tg.vak);
    const zijkant = new THREE.MeshStandardMaterial({ color: k2, roughness: 0.55 });
    const boven = new THREE.MeshStandardMaterial({ color: k1, roughness: 0.5 });
    const mesh = new THREE.Mesh(tegelGeo, [zijkant, zijkant, boven, zijkant, zijkant, zijkant]);
    const h = tegelHoogte(tg.vak);
    const voor = plek[Math.max(1, tg.vak - 1)], na = plek[Math.min(aantal, tg.vak + 1)];
    const afstandXZ = Math.hypot(na.x - voor.x, na.z - voor.z) || 1;
    const helling = Math.atan((tegelHoogte(Math.min(aantal, tg.vak + 1)) - tegelHoogte(Math.max(1, tg.vak - 1))) / afstandXZ);
    const koers = Math.atan2(d.x, d.z);
    mesh.position.set(p.x, h + 0.08, p.z);
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = koers;
    mesh.rotation.x = -helling;
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    tegelMeshes[tg.vak] = mesh;
    const grond = Math.min(route.terrein(p.x, p.z), h);
    if (h - grond > 0.08) {   // pijler tot op de grond of in het water (brug)
      const bodem = Math.min(grond, h) - 0.6;
      const sokkel = new THREE.Mesh(sokkelGeo, sokkelMat);
      sokkel.scale.set(0.55, h - bodem, 0.55);
      sokkel.position.set(p.x, (h + bodem) / 2, p.z);
      sokkel.rotation.y = koers;
      sokkel.castShadow = true; sokkel.receiveShadow = true;
      scene.add(sokkel);
    }

    // Rond plaatje bovenop, altijd rechtop voor de overzichtscamera.
    const medMat = new THREE.MeshStandardMaterial({ map: tegelTextuur(tg.vak, [k1, k2], null, t?.emoji), roughness: 0.6,
      polygonOffset: true, polygonOffsetFactor: -2 });
    const med = new THREE.Mesh(medaillonGeo, medMat);
    med.rotation.set(-Math.PI / 2, 0, -koers);
    med.position.set(0, 0.083, 0);
    med.receiveShadow = true;
    mesh.add(med);
    if (t?.afbeelding) {
      laadPlaatje(t.afbeelding).then(img => {
        if (!img) return;
        medMat.map = tegelTextuur(tg.vak, [k1, k2], img);
        medMat.needsUpdate = true;
      });
    }
  }

  // ---------------- pionnen ----------------
  const pionnen = new Map();
  const schaduwTex = vlekTextuur('rgba(0,0,0,0.6)');
  let stap = { duur: 260, hoogte: 0.35, zweef: 0 };   // hoe de volgende stap eruitziet

  function maakPion(sp) {
    const groep = new THREE.Group();
    const kleur = new THREE.Color(sp.kleur);
    const voet = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.12, 24),
      new THREE.MeshStandardMaterial({ color: kleur, roughness: 0.35, emissive: kleur, emissiveIntensity: 0.25 }));
    voet.position.y = 0.06; voet.castShadow = true;
    voet.scale.set(1, 0.4, 1); voet.position.y = 0.025;
    const figuurId = sp.figuur ?? standaardFiguur(0);
    const figuur = maakFiguur(figuurId, sp.kleur, avatarTextuur(profielVan(sp.id), sp.kleur));
    figuur.groep.position.y = 0.05;
    const draaier = new THREE.Group();   // draait het figuur naar de camera
    draaier.add(figuur.groep);
    const gezicht = figuur.gezicht;
    // Pijltje in de kleur van de speler, boven het hoofd (of boven het fotorondje).
    const pijl = new THREE.Group();
    const pijlMat = new THREE.MeshStandardMaterial({ color: kleur, emissive: kleur, emissiveIntensity: 0.9, roughness: 0.3 });
    const punt = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 4), pijlMat);
    punt.rotation.x = Math.PI;
    const steel = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.14, 0.07), pijlMat);
    steel.position.y = 0.17;
    const rand = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.29, 4), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide }));
    rand.rotation.x = Math.PI;
    pijl.add(rand, punt, steel);
    const pijlHoogte = (figuur.gezichtBoven ? gezicht.position.y + 0.38 : figuur.kopHoogte + 0.22) + 0.05;
    pijl.position.y = pijlHoogte;
    groep.add(pijl);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 8, 32),
      new THREE.MeshStandardMaterial({ color: kleur, emissive: kleur, emissiveIntensity: 1.4 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; ring.visible = false;
    const schaduw = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: schaduwTex, transparent: true, depthWrite: false }));
    schaduw.rotation.x = -Math.PI / 2;
    // Tralies (vast) en theepot (beurt overslaan)
    const kooi = new THREE.Group();
    const goud = new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: '#ff9f1c', emissiveIntensity: 0.6, metalness: 0.4, roughness: 0.3 });
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const staaf = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.15, 6), goud);
      staaf.position.set(Math.cos(a) * 0.42, 0.57, Math.sin(a) * 0.42);
      kooi.add(staaf);
    }
    const dak = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 24), goud);
    dak.rotation.x = Math.PI / 2; dak.position.y = 1.15; kooi.add(dak);
    kooi.visible = false;
    const thee = new THREE.Sprite(new THREE.SpriteMaterial({ map: emojiTextuur('🫖'), transparent: true }));
    thee.scale.set(0.35, 0.35, 1); thee.position.set(0.32, 1.2, 0); thee.visible = false;

    groep.add(voet, draaier, ring, kooi, thee);
    scene.add(groep, schaduw);
    return { groep, gezicht, figuur, figuurId, draaier, kijk: 0, pijl, pijlHoogte, ring, kooi, thee, schaduw, doel: new THREE.Vector3(), van: new THREE.Vector3(),
             hopStart: 0, hopDuur: 0, hopHoogte: 0, zweef: 0, zweefDoel: 0, vrij: false, schaal: 1, eerste: true, wiebel: 0 };
  }

  function plaatsPionnen({ spelers, weergave, actief, bezig, animatieSpeler }) {
    const groepen = {};
    for (const sp of spelers) (groepen[weergave[sp.id] ?? sp.pos] ??= []).push(sp);
    for (const sp of spelers) {
      let p = pionnen.get(sp.id);
      if (p && sp.figuur && p.figuurId !== sp.figuur) {
        const oud = p.groep.position.clone(), oudDoel = p.doel.clone();
        scene.remove(p.groep, p.schaduw);
        p = maakPion(sp); p.groep.position.copy(oud); p.doel.copy(oudDoel); p.eerste = false;
        pionnen.set(sp.id, p);
        burst('✨', oud, 4, 1);
      }
      if (!p) { p = maakPion(sp); pionnen.set(sp.id, p); }
      p.speler = { id: sp.id, kleur: sp.kleur, figuur: sp.figuur };
      const vak = Math.max(0, Math.min(weergave[sp.id] ?? sp.pos, bord.eind));
      const groep = groepen[vak], i = groep.indexOf(sp), n = groep.length;
      const hoek = (i / n) * Math.PI * 2;
      const doel = plek[vak].clone().add(new THREE.Vector3(Math.cos(hoek), 0, Math.sin(hoek)).multiplyScalar(n > 1 ? 0.24 : 0));
      if (p.eerste) { p.groep.position.copy(doel); p.eerste = false; }
      if (!doel.equals(p.doel)) {
        p.van.copy(p.groep.position);
        p.doel.copy(doel);
        p.hopStart = performance.now();
        p.hopDuur = stap.duur;
        p.hopHoogte = stap.hoogte;
      }
      p.zweefDoel = sp.id === animatieSpeler ? stap.zweef : 0;
      p.ring.visible = sp.id === actief;
      if (!bezig || sp.id !== animatieSpeler) {
        p.kooi.visible = sp.vast > 0;
        p.thee.visible = sp.overslaan > 0;
      }
    }
    for (const [id, p] of pionnen) if (!spelers.some(s => s.id === id)) {
      scene.remove(p.groep, p.schaduw);
      pionnen.delete(id);
    }
  }

  const pionPos = id => (pionnen.get(id)?.groep.position ?? plek[0]).clone();

  figurenKlaar.then(() => {
    for (const [id, p] of [...pionnen]) {
      const sp = p.speler;
      if (!sp) continue;
      const pos = p.groep.position.clone(), doel = p.doel.clone();
      scene.remove(p.groep, p.schaduw);
      const nieuw = maakPion(sp);
      nieuw.groep.position.copy(pos); nieuw.doel.copy(doel); nieuw.eerste = false;
      pionnen.set(id, nieuw);
    }
  });

  // ---------------- kleine animatiemotor ----------------
  const animaties = new Set();
  /** Roept f(p) aan met p van 0 naar 1 over `duur` ms. Lost altijd op, ook als de tab stilstaat. */
  function speel(duur, f) {
    return new Promise(res => {
      const a = { start: performance.now(), duur, f, klaar: false, res };
      animaties.add(a);
      setTimeout(() => { if (!a.klaar) { a.klaar = true; try { f(1); } catch {} animaties.delete(a); res(); } }, duur + 300);
    });
  }

  const deeltjes = [];
  function sprite(map, schaal = 0.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
    s.scale.set(schaal, schaal, 1);
    scene.add(s);
    return s;
  }
  function burst(emoji, pos, aantal = 8, kracht = 2.2) {
    for (let i = 0; i < aantal; i++) {
      const s = sprite(emojiTextuur(emoji), 0.28 + Math.random() * 0.15);
      s.position.copy(pos).add(new THREE.Vector3(0, 0.7, 0));
      const a = Math.random() * Math.PI * 2;
      deeltjes.push({ s, v: new THREE.Vector3(Math.cos(a) * kracht * Math.random(), 1.5 + Math.random() * 2.5, Math.sin(a) * kracht * Math.random()),
                      leeftijd: 0, max: 1.2 + Math.random() * 0.4, zwaarte: 4.5 });
    }
  }
  function stijg(emoji, pos, { schaal = 0.6, snelheid = 0.9, max = 2.4, hoogte = 1.1 } = {}) {
    const s = sprite(typeof emoji === 'string' ? emojiTextuur(emoji) : emoji, schaal);
    s.position.copy(pos).add(new THREE.Vector3((Math.random() - 0.5) * 0.3, hoogte, 0));
    deeltjes.push({ s, v: new THREE.Vector3(0, snelheid, 0), leeftijd: 0, max, zwaarte: 0 });
    return s;
  }

  const kaartTex = new Map();
  async function figuur(src, emoji) {
    if (src) {
      if (!kaartTex.has(src)) { const img = await laadPlaatje(src); kaartTex.set(src, img ? kaartjeTextuur(img) : null); }
      if (kaartTex.get(src)) return kaartTex.get(src);
    }
    return emojiTextuur(emoji ?? '✨');
  }

  // ---------------- camera ----------------
  let camAan = true;
  const cam = {
    pos: new THREE.Vector3(), kijk: new THREE.Vector3(), doelPos: new THREE.Vector3(), doelKijk: new THREE.Vector3(),
    fov: 45, doelFov: 45, rol: 0, doelRol: 0, tau: 0.4, schud: 0,
  };
  function overzichtStand() {
    // Kader rond alle pionnen (minimaal een stuk van ~12 eenheden), anders rond het hele pad.
    const punten = pionnen.size ? [...pionnen.values()].map(p => p.doel) : plek;
    const box = new THREE.Box3().setFromPoints(punten.length ? punten : plek);
    const midden = box.getCenter(new THREE.Vector3());
    const maat = box.getSize(new THREE.Vector3());
    const aspect = camera.aspect || 1.6;
    const breed = Math.max(maat.x + 6, 12), diep = Math.max(maat.z + 6, 8);
    const afstand = Math.max(breed / aspect, diep) * 1.05;
    return { pos: new THREE.Vector3(midden.x, midden.y + afstand * 0.95, midden.z + afstand * 0.75),
             kijk: midden.clone(), fov: 45 };
  }
  function wereldStand() {
    const box = new THREE.Box3().setFromPoints(plek);
    const midden = box.getCenter(new THREE.Vector3()), maat = box.getSize(new THREE.Vector3());
    const afstand = Math.max(maat.x / (camera.aspect || 1.6), maat.z) * 1.22;
    return { pos: new THREE.Vector3(midden.x, midden.y + afstand * 0.95, midden.z + afstand * 0.72), kijk: midden.clone().setZ(midden.z - 0.6), fov: 45 };
  }
  function zetDoel({ pos, kijk, fov = 50, rol = 0 }, duur) {
    cam.doelPos.copy(pos); cam.doelKijk.copy(kijk); cam.doelFov = fov; cam.doelRol = rol;
    cam.tau = Math.max(0.04, duur / 1000 / 3.2);
  }
  function standVoor(vak, stand) {
    let s = typeof stand === 'string' ? STAND[stand] ?? STAND.volg : null;
    let rol = 0;
    if (!s) {   // {zoom, kantel, draai} uit het 2D-bord omrekenen
      const afstand = 7 / (stand.zoom ?? 2);
      s = { afstand, hoogte: afstand * (1.15 - (stand.kantel ?? 30) / 70), vooruit: 1, fov: 50 };
      rol = (stand.draai ?? 0) * Math.PI / 180;
    }
    const P = plek[vak], D = richting(vak);
    const zweef = pionnen.size ? Math.max(...[...pionnen.values()].map(p => p.zweef)) : 0;
    return {
      pos: P.clone().addScaledVector(D, -s.afstand).add(new THREE.Vector3(0, s.hoogte + zweef, 0)),
      kijk: P.clone().addScaledVector(D, s.vooruit).add(new THREE.Vector3(0, 0.35 + zweef, 0)),
      fov: s.fov, rol,
    };
  }
  // ---------------- zelf rondkijken (muis / vingers) ----------------
  const wereldBox = new THREE.Box3().setFromPoints(plek).expandByScalar(6);
  const vingers = new Map();
  let knijp = null, draaiModus = false;
  const doek = renderer.domElement;
  doek.style.touchAction = 'none';
  const opGrond = new THREE.Vector3();
  function verschuif(dxPx, dyPx) {
    const afstand = cam.doelPos.distanceTo(cam.doelKijk);
    const schaal = afstand / (doek.clientHeight || 600) * 1.1;
    const vooruit = new THREE.Vector3().subVectors(cam.doelKijk, cam.doelPos).setY(0).normalize();
    const rechts = new THREE.Vector3(-vooruit.z, 0, vooruit.x);
    const delta = rechts.multiplyScalar(-dxPx * schaal).addScaledVector(vooruit, dyPx * schaal);
    opGrond.copy(cam.doelKijk).add(delta).clamp(wereldBox.min, wereldBox.max);
    delta.subVectors(opGrond, cam.doelKijk);
    cam.doelKijk.add(delta); cam.doelPos.add(delta);
    cam.tau = 0.06;
  }
  function zoom(factor) {
    const v = new THREE.Vector3().subVectors(cam.doelPos, cam.doelKijk);
    const lengte = THREE.MathUtils.clamp(v.length() * factor, 3, 70);
    cam.doelPos.copy(cam.doelKijk).addScaledVector(v.normalize(), lengte);
    cam.tau = 0.08;
  }
  function draai(dxPx, dyPx) {
    const v = new THREE.Vector3().subVectors(cam.doelPos, cam.doelKijk);
    const bol = new THREE.Spherical().setFromVector3(v);
    bol.theta -= dxPx * 0.006;
    bol.phi = THREE.MathUtils.clamp(bol.phi - dyPx * 0.005, 0.25, 1.35);
    v.setFromSpherical(bol);
    cam.doelPos.copy(cam.doelKijk).add(v);
    cam.tau = 0.06;
  }
  doek.addEventListener('contextmenu', e => e.preventDefault());
  doek.addEventListener('pointerdown', e => {
    doek.setPointerCapture(e.pointerId);
    vingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    draaiModus = e.button === 2 || e.ctrlKey || e.shiftKey;
  });
  doek.addEventListener('pointermove', e => {
    const vorig = vingers.get(e.pointerId);
    if (!vorig) return;
    const dx = e.clientX - vorig.x, dy = e.clientY - vorig.y;
    vingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (vingers.size === 1) { draaiModus ? draai(dx, dy) : verschuif(dx, dy); return; }
    if (vingers.size === 2) {
      const [a, b] = [...vingers.values()];
      const afstand = Math.hypot(a.x - b.x, a.y - b.y);
      if (knijp) zoom(knijp / afstand);
      knijp = afstand;
      verschuif(dx / 2, dy / 2);
    }
  });
  const los = e => { vingers.delete(e.pointerId); if (vingers.size < 2) knijp = null; };
  doek.addEventListener('pointerup', los);
  doek.addEventListener('pointercancel', los);
  doek.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.12 : 1 / 1.12); }, { passive: false });

  const knoppen = document.createElement('div');
  knoppen.className = 'cam-knoppen';
  const knop = (tekst, titel, f) => { const b = document.createElement('button'); b.textContent = tekst; b.title = titel; b.onclick = f; knoppen.append(b); };
  knop('🌍', 'Hele wereld', () => zetDoel(wereldStand(), 900));
  knop('🎯', 'Naar de spelers', () => zetDoel(overzichtStand(), 900));
  knop('＋', 'Inzoomen', () => zoom(1 / 1.3));
  knop('－', 'Uitzoomen', () => zoom(1.3));
  element.append(knoppen);

  const camApi = {
    get aan() { return camAan; },
    set aan(v) { camAan = v; if (!v) camApi.overzicht(800); },
    async naar(vak, stand = 'volg', duur = 800) {
      if (!camAan) return;
      zetDoel(standVoor(vak, stand), duur);
      if (duur) await wacht(duur);
    },
    volgStap(vak, stijl) {
      if (!camAan) return;
      const stand = { race: 'race', vlieg: 'vlieg', terug: 'terug' }[stijl] ?? 'volg';
      zetDoel(standVoor(vak, stand), { race: 260, vlieg: 500, terug: 420 }[stijl] ?? 650);
    },
    async overzicht(duur = 1000) {
      zetDoel(overzichtStand(), duur);
      snel.classList.remove('aan'); donker.classList.remove('aan');
      if (duur) await wacht(duur);
    },
    schud() { if (camAan) cam.schud = 0.35; },
    donker(v) { donker.classList.toggle('aan', !!v && camAan); },
    snelheid(v) { snel.classList.toggle('aan', !!v && camAan); },
    herstel() { pasAan(); },
  };

  if (window.__gz3d) { window.__gz3d.cam = camApi; window.__gz3d.camStaat = cam; window.__gz3d.pionnen = pionnen; }

  // ---------------- effecten (zelfde aanroepen als het 2D-bord) ----------------
  const fx = {
    pos: id => ({ id }),
    regen(emoji, plek3, aantal = 6) { burst(emoji, plek3?.id ? pionPos(plek3.id) : plek[0], Math.min(aantal, 14)); },
    deeltje(emoji, plek3) { stijg(emoji, plek3?.id ? pionPos(plek3.id) : plek[0]); },
    reactie(id, emoji) { stijg(emoji, pionPos(id), { schaal: 0.75, snelheid: 1.1, max: 2.6, hoogte: 1.3 }); },

    async loop(id, padVakken, stijl, zetVak) {
      const p = pionnen.get(id);
      stap = {
        race:  { duur: 95, hoogte: 0.04, zweef: 0 },
        vlieg: { duur: 200, hoogte: 0.1, zweef: 1.2 },
        terug: { duur: 140, hoogte: 0.18, zweef: 0 },
        magie: { duur: 220, hoogte: 0.3, zweef: 0.3 },
      }[stijl] ?? { duur: 260, hoogte: 0.35, zweef: 0 };
      if (p) { p.zweefDoel = stap.zweef; p.wiebel = stijl === 'terug' ? 1 : 0; }
      if (stijl === 'terug') geluid.tiktak();
      for (const vak of padVakken) {
        const voor = pionPos(id);
        zetVak(vak);
        if (stijl === 'race') { if (Math.random() < 0.7) stijg('💨', voor, { schaal: 0.45, snelheid: 0.4, max: 0.7, hoogte: 0.25 }); }
        else if (stijl === 'vlieg' || stijl === 'magie') stijg('✨', voor, { schaal: 0.3, snelheid: -0.3, max: 0.9, hoogte: 1.1 });
        else geluid.stap();
        await wacht(stap.duur + 20);
      }
      if (stijl === 'race') { burst('💥', pionPos(id), 4, 1.5); geluid.plop(); }
      await wacht(stijl === 'race' ? 250 : 150);
      stap = { duur: 260, hoogte: 0.35, zweef: 0 };
      if (p) { p.zweefDoel = 0; p.wiebel = 0; }
    },

    async spring(id, zetVak, stijl) {
      const p = pionnen.get(id);
      if (!p) { zetVak(); return; }
      if (stijl === 'dood') {
        stijg('💨', p.groep.position, { schaal: 1.2, snelheid: 0.3, max: 0.9, hoogte: 0.5 });
        geluid.poef();
        await speel(500, t => { p.schaal = 1 - t; });
        zetVak();
        p.groep.position.copy(p.doel); p.hopDuur = 0;
        p.gezicht.material.color.set('#ffffff');
        await speel(450, t => { p.schaal = t; });
        burst('✨', p.groep.position, 10); geluid.toverij();
        await wacht(300);
        return;
      }
      const opties = { klein: [0.6, 450, 0], doolhof: [1.4, 1100, 4], tapijt: [3.2, 1300, 0], vlucht: [3.0, 1200, 0] }[stijl] ?? [2.5, 1100, 0];
      const [hoogte, duur, draaien] = opties;
      const van = p.groep.position.clone();
      p.vrij = true;
      zetVak();
      const naar = p.doel.clone();
      const midden = van.clone().lerp(naar, 0.5); midden.y += hoogte;
      let tapijt = null;
      if (stijl === 'tapijt') tapijt = sprite(await figuur('plaatjes/disney/vliegend-tapijt.webp', '🪄'), 0.9);
      let laatsteSter = 0;
      await speel(duur, t => {
        const u = 1 - t, e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const q = e, w = 1 - q;
        p.groep.position.set(w * w * van.x + 2 * w * q * midden.x + q * q * naar.x,
                             w * w * van.y + 2 * w * q * midden.y + q * q * naar.y,
                             w * w * van.z + 2 * w * q * midden.z + q * q * naar.z);
        p.gezicht.material.rotation = draaien * Math.PI * 2 * t;
        if (tapijt) tapijt.position.copy(p.groep.position).add(new THREE.Vector3(0, 0.15, 0));
        if (stijl !== 'klein' && t - laatsteSter > 0.06) { laatsteSter = t; stijg('✨', p.groep.position, { schaal: 0.25, snelheid: -0.4, max: 0.8, hoogte: 0.5 }); }
        void u;
      });
      p.gezicht.material.rotation = 0;
      if (tapijt) scene.remove(tapijt);
      p.vrij = false; p.groep.position.copy(naar); p.hopDuur = 0;
      if (stijl !== 'klein') burst('✨', naar, 8);
    },

    async ruil(a, b, zetVakken) {
      const pa = pionnen.get(a), pb = pionnen.get(b);
      if (!pa || !pb) { zetVakken(); return; }
      const va = pa.groep.position.clone(), vb = pb.groep.position.clone();
      pa.vrij = pb.vrij = true;
      zetVakken();
      const na = pa.doel.clone(), nb = pb.doel.clone();
      const ma = va.clone().lerp(na, 0.5).add(new THREE.Vector3(0, 2.4, 0));
      const mb = vb.clone().lerp(nb, 0.5).add(new THREE.Vector3(0, 1.4, 0));
      geluid.zap();
      burst('⚡', va.clone().lerp(vb, 0.5), 8, 3);
      const bez = (v, m, n, t) => { const w = 1 - t; return new THREE.Vector3(
        w * w * v.x + 2 * w * t * m.x + t * t * n.x, w * w * v.y + 2 * w * t * m.y + t * t * n.y, w * w * v.z + 2 * w * t * m.z + t * t * n.z); };
      await speel(1200, t => {
        pa.groep.position.copy(bez(va, ma, na, t)); pb.groep.position.copy(bez(vb, mb, nb, t));
        pa.gezicht.material.rotation = pb.gezicht.material.rotation = t * Math.PI * 4;
      });
      pa.gezicht.material.rotation = pb.gezicht.material.rotation = 0;
      pa.vrij = pb.vrij = false;
      pa.groep.position.copy(na); pb.groep.position.copy(nb); pa.hopDuur = pb.hopDuur = 0;
      burst('✨', na, 5); burst('✨', nb, 5);
    },

    /** Wat er gebeurt op het moment dat je op een speciale tegel landt — met het plaatje van de figuur. */
    async landing(e) {
      const P = pionPos(e.speler);
      const p = pionnen.get(e.speler);
      const D = richting(Math.min(e.vak ?? 0, bord.eind));
      const tex = await figuur(e.afbeelding, e.emoji);
      switch (e.type) {
        case 'gans': {   // Dumbo vliegt op en neemt je mee de lucht in
          geluid.woesj();
          const s = sprite(tex, 0.2);
          await speel(900, t => { s.position.copy(P).add(new THREE.Vector3(0, 0.8 + t * 1.6, 0)); s.scale.setScalar(0.2 + t * 1.1); });
          burst('✨', P, 10);
          speel(700, t => { s.material.opacity = 1 - t; s.position.y += 0.03; }).then(() => scene.remove(s));
          break;
        }
        case 'vooruit': {   // Bliksem McQueen raast langs
          geluid.vroem();
          const s = sprite(tex, 1.0);
          const van = P.clone().addScaledVector(D, -3), naar = P.clone().addScaledVector(D, 4);
          if (p) p.wiebel = 0.5;
          await speel(900, t => { s.position.copy(van).lerp(naar, t * t).add(new THREE.Vector3(0, 0.7, 0)); });
          scene.remove(s);
          burst('⚡', P, 6, 2.5);
          if (p) p.wiebel = 0;
          break;
        }
        case 'terug': {   // De krokodil komt aanzwemmen en hapt
          geluid.hap();
          camApi.schud();
          const zij = new THREE.Vector3(-D.z, 0, D.x);
          const s = sprite(tex, 1.0);
          await speel(1100, t => {
            const in_ = Math.min(1, t * 2.5), hap = Math.sin(Math.max(0, t - 0.35) * 30) * 0.12 * (t > 0.35 && t < 0.75 ? 1 : 0);
            s.position.copy(P).addScaledVector(zij, 2.2 - in_ * 1.5).add(new THREE.Vector3(0, 0.7, 0));
            s.scale.setScalar(1 + hap);
          });
          if (p) p.wiebel = 1;
          speel(400, t => { s.material.opacity = 1 - t; }).then(() => scene.remove(s));
          break;
        }
        case 'nogmaals': {   // De Geest stijgt op uit een paarse wolk
          geluid.toverij();
          burst('🟣', P, 10, 1.4);
          const s = sprite(tex, 0.2);
          await speel(1100, t => { s.position.copy(P).add(new THREE.Vector3(0, 0.5 + t * 1.4, 0)); s.scale.setScalar(0.2 + t * 1.0); });
          burst('⭐', s.position, 12, 2.5);
          speel(800, t => { s.material.opacity = 1 - t; }).then(() => scene.remove(s));
          break;
        }
        case 'herberg': {
          geluid.plop();
          const s = stijg(tex, P, { schaal: 0.95, snelheid: 0.15, max: 2.2, hoogte: 1.6 });
          void s;
          for (let i = 0; i < 4; i++) setTimeout(() => stijg('☁️', P, { schaal: 0.35, snelheid: 0.7, max: 1.4, hoogte: 1.3 }), 300 + i * 300);
          await wacht(900);
          break;
        }
        case 'vast': {
          if (e.emoji === '🐙') { geluid.bubbels(); for (let i = 0; i < 10; i++) setTimeout(() => stijg('🫧', P, { schaal: 0.3, snelheid: 1.2, max: 1.4, hoogte: 0.3 }), i * 90); }
          else geluid.hap();
          stijg(tex, P, { schaal: 1.0, snelheid: 0.12, max: 2.2, hoogte: 1.7 });
          if (p) p.kooi.visible = true;
          await wacht(900);
          break;
        }
        case 'spring': {
          if (e.dood) {   // de giftige appel valt naar beneden
            geluid.oei();
            const s = sprite(tex, 0.8);
            await speel(700, t => { s.position.copy(P).add(new THREE.Vector3(0, 3 - t * t * 2.2, 0)); s.material.rotation = t * 2; });
            scene.remove(s);
            if (p) p.gezicht.material.color.set('#9dff9d');
            burst('💚', P, 6, 1.2);
          } else if ((e.naar ?? 99) < (e.vak ?? 0)) {
            geluid.duizelig(); burst('♥️', P, 6, 2); burst('♠️', P, 4, 2);
          } else {
            geluid.woesj(); burst('✨', P, 8);
          }
          break;
        }
        case 'ruil': {
          geluid.zap();
          const s = stijg(tex, P, { schaal: 0.95, snelheid: 0.2, max: 1.6, hoogte: 1.5 });
          void s;
          burst('⚡', P, 6, 2);
          await wacht(500);
          break;
        }
        default:
          geluid.toverij();
          burst('✨', P, 6);
      }
    },
  };

  function lichtOp(vak) {
    const m = tegelMeshes[vak];
    if (!m) return;
    const mat = m.material[2];
    const basis = mat.emissive.clone();
    speel(900, t => { mat.emissive.setRGB(0.6 * Math.sin(t * Math.PI), 0.5 * Math.sin(t * Math.PI), 0.2 * Math.sin(t * Math.PI)); })
      .then(() => mat.emissive.copy(basis));
  }

  // ---------------- grootte ----------------
  function pasAan() {
    const wrap = element.parentElement;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const w = Math.max(100, Math.floor(r.width)), h = Math.max(100, Math.floor(r.height));
    element.style.width = w + 'px';
    element.style.height = h + 'px';
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // ---------------- lus ----------------
  const start = wereldStand();
  cam.pos.copy(start.pos); cam.kijk.copy(start.kijk);
  zetDoel(start, 0);
  let vorige = performance.now(), actief = true, frame = 0;
  const klok = new THREE.Clock();

  function tik() {
    if (!actief) return;
    frame = requestAnimationFrame(tik);
    const nu = performance.now();
    const dt = Math.min(0.05, (nu - vorige) / 1000);
    vorige = nu;
    const t = klok.getElapsedTime();

    for (const a of [...animaties]) {
      const v = Math.min(1, (nu - a.start) / a.duur);
      try { a.f(v); } catch (err) { console.warn(err); }
      if (v >= 1 && !a.klaar) { a.klaar = true; animaties.delete(a); a.res(); }
    }

    for (const p of pionnen.values()) {
      if (!p.vrij) {
        if (p.hopDuur > 0) {
          const v = Math.min(1, (nu - p.hopStart) / p.hopDuur);
          const e = 1 - (1 - v) * (1 - v);
          p.groep.position.lerpVectors(p.van, p.doel, e);
          p.groep.position.y = p.doel.y + Math.sin(v * Math.PI) * p.hopHoogte + p.zweef;
          if (v >= 1) p.hopDuur = 0;
        } else {
          p.groep.position.lerp(p.doel, 1 - Math.exp(-dt * 12));
          p.groep.position.y = p.doel.y + p.zweef;
        }
      }
      p.zweef += (p.zweefDoel - p.zweef) * (1 - Math.exp(-dt * 6));
      const loopt = p.vrij || p.hopDuur > 0 || p.groep.position.distanceToSquared(p.doel) > 0.0004 || p.zweef > 0.05;
      p.figuur.tik(t, loopt && (stap.duur < 150 ? 'snel' : true), dt);
      if (p.figuur.kopY) p.pijlHoogte = p.figuur.kopY.waarde + 0.3;
      p.pijl.position.y = p.pijlHoogte + Math.sin(t * 3 + p.groep.id) * 0.06;
      p.pijl.rotation.y = t * 1.5;
      // Figuren kijken altijd naar de camera, zodat je ieders gezicht ziet.
      p.kijk = Math.atan2(camera.position.x - p.groep.position.x, camera.position.z - p.groep.position.z);
      let verschil = p.kijk - p.draaier.rotation.y;
      verschil = Math.atan2(Math.sin(verschil), Math.cos(verschil));
      p.draaier.rotation.y += verschil * (1 - Math.exp(-dt * 10));
      p.draaier.position.x = p.wiebel ? Math.sin(t * 40) * 0.05 * p.wiebel : 0;
      p.groep.scale.setScalar(Math.max(0.001, p.schaal));
      p.ring.scale.setScalar(1 + Math.sin(t * 5) * 0.08);
      p.thee.position.y = 1.2 + Math.sin(t * 2.5) * 0.05;
      p.schaduw.position.set(p.groep.position.x, p.doel.y + 0.005, p.groep.position.z);
      const hoog = Math.max(0, p.groep.position.y - p.doel.y);
      p.schaduw.material.opacity = Math.max(0.15, 0.85 - hoog * 0.25);
      p.schaduw.scale.setScalar(1 + hoog * 0.15);
    }

    for (let i = deeltjes.length - 1; i >= 0; i--) {
      const d = deeltjes[i];
      d.leeftijd += dt;
      d.v.y -= d.zwaarte * dt;
      d.s.position.addScaledVector(d.v, dt);
      d.s.material.opacity = Math.max(0, 1 - (d.leeftijd / d.max) ** 2);
      if (d.leeftijd >= d.max) { scene.remove(d.s); d.s.material.dispose(); deeltjes.splice(i, 1); }
    }

    for (const f of figuren) {
      f.kaart.position.y = f.basisY + Math.sin(t * 1.6 + f.fase) * 0.08;
    }
    natuur.tik(t, dt);
    kasteel.tik(t);

    // camera
    const k = 1 - Math.exp(-dt / cam.tau);
    cam.pos.lerp(cam.doelPos, k);
    cam.kijk.lerp(cam.doelKijk, k);
    cam.fov += (cam.doelFov - cam.fov) * k;
    cam.rol += (cam.doelRol - cam.rol) * k;
    camera.position.copy(cam.pos);
    if (cam.schud > 0) {
      cam.schud = Math.max(0, cam.schud - dt);
      camera.position.add(new THREE.Vector3((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(cam.schud * 0.4));
    }
    camera.lookAt(cam.kijk);
    if (cam.rol) camera.rotateZ(cam.rol);
    if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

    composer.render(dt);
  }

  requestAnimationFrame(() => { pasAan(); tik(); });

  return {
    element, posities, fx, cam: camApi, plaatsPionnen, pasAan, lichtOp,
    stop() {
      actief = false;
      cancelAnimationFrame(frame);
      renderer.dispose();
      renderer.forceContextLoss?.();
    },
  };
}
