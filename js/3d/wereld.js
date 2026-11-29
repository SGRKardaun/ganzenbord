// De 3D-omgeving: lucht, grond, bomen, lantaarns, vuurvliegjes en het kasteel.
import * as THREE from 'three';
import { bordjeTextuur, vlekTextuur } from './texturen.js';

export const naarWereld = ([px, py], y = 0) => new THREE.Vector3((px - 800) / 100, y, (py - 505) / 100);

function rng(zaad) { return () => ((zaad = (zaad * 16807) % 2147483647) / 2147483647); }

export function maakLucht(scene) {
  // Koepel met kleurverloop: diepblauw boven, roze aan de horizon.
  const geo = new THREE.SphereGeometry(80, 32, 16);
  const kleuren = [];
  const boven = new THREE.Color('#0d0b3a'), midden = new THREE.Color('#2b1b72'), horizon = new THREE.Color('#c25b9e');
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = THREE.MathUtils.clamp(p.getY(i) / 80, -1, 1);
    const k = t > 0.15 ? midden.clone().lerp(boven, (t - 0.15) / 0.85) : horizon.clone().lerp(midden, (t + 0.1) / 0.25);
    kleuren.push(k.r, k.g, k.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(kleuren, 3));
  scene.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false })));

  // Sterren
  const r = rng(11), pos = [];
  for (let i = 0; i < 700; i++) {
    const a = r() * Math.PI * 2, h = 0.12 + r() * 0.88;
    const rr = Math.sqrt(1 - h * h) * 70;
    pos.push(Math.cos(a) * rr, h * 70, Math.sin(a) * rr);
  }
  const sg = new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const sterren = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85, fog: false }));
  scene.add(sterren);

  // Maan met gloed
  const maan = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff3cf', fog: false }));
  maan.position.set(-26, 30, -40);
  scene.add(maan);
  const gloed = new THREE.Sprite(new THREE.SpriteMaterial({ map: vlekTextuur('rgba(255,240,200,0.8)'), transparent: true, depthWrite: false, fog: false }));
  gloed.scale.set(14, 14, 1);
  gloed.position.copy(maan.position);
  scene.add(gloed);
  return { sterren };
}

export function maakGrond(scene, vrijVan, terrein = () => 0) {
  // Grote ronde wei
  const grond = new THREE.Mesh(new THREE.CircleGeometry(40, 64), new THREE.MeshStandardMaterial({ color: '#1d4a5c', roughness: 0.95 }));
  grond.rotation.x = -Math.PI / 2;
  grond.receiveShadow = true;
  scene.add(grond);
  // Heuvelachtig eiland onder het bord (hoogte volgt het pad en het kasteel)
  const geo = new THREE.PlaneGeometry(26, 18, 156, 108);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, kleuren = [];
  const laag = new THREE.Color('#24605a'), hoog = new THREE.Color('#4f9a63'), rand = new THREE.Color('#1d4a5c');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + 0.3, z = pos.getZ(i) + 0.3;
    const ellips = (x / 10.2) ** 2 + (z / 6.9) ** 2;
    const randje = Math.max(0, Math.min(1, (1.15 - ellips) * 4));
    const golf = 0.06 * Math.sin(x * 1.3) * Math.cos(z * 1.1);
    const h = (terrein(x, z) + golf + 0.04) * randje;
    pos.setXYZ(i, x, h, z);
    const k = laag.clone().lerp(hoog, Math.min(1, h / 2)).lerp(rand, 1 - randje);
    kleuren.push(k.r, k.g, k.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(kleuren, 3));
  geo.computeVertexNormals();
  const eiland = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
  eiland.receiveShadow = true;
  scene.add(eiland);

  // Bomen, struiken en lantaarns op plekken waar geen tegel ligt
  const r = rng(5);
  const boomGeo = new THREE.ConeGeometry(0.5, 1.3, 7);
  const stamGeo = new THREE.CylinderGeometry(0.08, 0.1, 0.4, 6);
  const boomKleuren = ['#1f7a5a', '#26936a', '#1b6b63', '#2f8f7a'].map(k => new THREE.MeshStandardMaterial({ color: k, roughness: 0.8, flatShading: true }));
  const stamMat = new THREE.MeshStandardMaterial({ color: '#6b4a3a', roughness: 1 });
  let geplaatst = 0;
  for (let i = 0; i < 400 && geplaatst < 70; i++) {
    const a = r() * Math.PI * 2, d = 9 + r() * 10;
    const x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d * 0.85;
    if (!vrijVan(x, z, 1.4)) continue;
    const s = 0.7 + r() * 0.9;
    const boom = new THREE.Group();
    const stam = new THREE.Mesh(stamGeo, stamMat); stam.position.y = 0.2;
    const kruin = new THREE.Mesh(boomGeo, boomKleuren[geplaatst % 4]); kruin.position.y = 0.95;
    const kruin2 = new THREE.Mesh(boomGeo, boomKleuren[(geplaatst + 1) % 4]); kruin2.position.y = 1.45; kruin2.scale.setScalar(0.72);
    [stam, kruin, kruin2].forEach(m => { m.castShadow = true; boom.add(m); });
    boom.position.set(x, terrein(x, z), z);
    boom.scale.setScalar(s);
    boom.rotation.y = r() * 6;
    scene.add(boom);
    geplaatst++;
  }

  // Lantaarns langs de rand van het eiland
  const lantaarns = [];
  const paalMat = new THREE.MeshStandardMaterial({ color: '#3b2d6b', roughness: 0.6 });
  const lampMat = new THREE.MeshStandardMaterial({ color: '#ffd98a', emissive: '#ffb347', emissiveIntensity: 2.2 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const x = Math.cos(a) * 9.4, z = Math.sin(a) * 6.3;
    if (!vrijVan(x, z, 0.9)) continue;
    const paal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.1, 6), paalMat);
    const grondH = terrein(x, z);
    paal.position.set(x, grondH + 0.55, z);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), lampMat);
    lamp.position.set(x, grondH + 1.15, z);
    const gloed = new THREE.Sprite(new THREE.SpriteMaterial({ map: vlekTextuur('rgba(255,200,120,0.7)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    gloed.scale.set(1.1, 1.1, 1); gloed.position.copy(lamp.position);
    scene.add(paal, lamp, gloed);
    lantaarns.push(gloed);
  }

  // Vuurvliegjes
  const vliegPos = [];
  for (let i = 0; i < 90; i++) vliegPos.push((r() - 0.5) * 22, 0.3 + r() * 2.2, (r() - 0.5) * 15);
  const vg = new THREE.BufferGeometry();
  vg.setAttribute('position', new THREE.Float32BufferAttribute(vliegPos, 3));
  const vuurvliegjes = new THREE.Points(vg, new THREE.PointsMaterial({
    map: vlekTextuur('rgba(255,240,150,1)'), color: '#fff1a0', size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(vuurvliegjes);
  const basis = vliegPos.slice();

  return {
    tik(t) {
      const p = vg.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setY(i, basis[i * 3 + 1] + Math.sin(t * 1.3 + i) * 0.25);
        p.setX(i, basis[i * 3] + Math.sin(t * 0.5 + i * 2.1) * 0.3);
      }
      p.needsUpdate = true;
      lantaarns.forEach((l, i) => { const s = 1 + Math.sin(t * 3 + i) * 0.08; l.scale.set(1.1 * s, 1.1 * s, 1); });
    },
  };
}

/** Sprookjeskasteel uit eenvoudige vormen. */
export function maakKasteel(scene, midden) {
  const g = new THREE.Group();
  const muur = new THREE.MeshStandardMaterial({ color: '#fbe9f6', roughness: 0.7 });
  const dak = new THREE.MeshStandardMaterial({ color: '#7b5cf0', roughness: 0.5 });
  const raam = new THREE.MeshStandardMaterial({ color: '#ffd166', emissive: '#ffb020', emissiveIntensity: 1.6 });
  const vlag = new THREE.MeshStandardMaterial({ color: '#ff5d8f', side: THREE.DoubleSide });
  const schaduw = m => { m.castShadow = true; m.receiveShadow = true; return m; };

  const toren = (x, z, r, h, dakH) => {
    const t = new THREE.Group();
    t.add(schaduw(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.05, h, 18), muur))).children[0].position.y = h / 2;
    const kegel = schaduw(new THREE.Mesh(new THREE.ConeGeometry(r * 1.3, dakH, 18), dak));
    kegel.position.y = h + dakH / 2;
    t.add(kegel);
    const stok = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.45, 4), muur);
    stok.position.y = h + dakH + 0.2; t.add(stok);
    const v = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.16), vlag);
    v.position.set(0.15, h + dakH + 0.34, 0); t.add(v);
    for (let i = 0; i < 2; i++) {
      const rm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.04), raam);
      rm.position.set(0, h * (0.45 + i * 0.3), r * 0.98); t.add(rm);
    }
    t.position.set(x, 0, z);
    g.add(t);
    return t;
  };

  // Hoofdgebouw
  const romp = schaduw(new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.1, 1.2), muur));
  romp.position.y = 0.55; g.add(romp);
  for (let i = 0; i < 9; i++) {
    const k = schaduw(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 1.2), muur));
    k.position.set(-1.12 + i * 0.28, 1.18, 0); g.add(k);
  }
  // Poort
  const poort = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.06, 20, 1, false, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#4b2fb8' }));
  poort.rotation.x = Math.PI / 2; poort.rotation.z = Math.PI; poort.position.set(0, 0.42, 0.61); g.add(poort);
  const deur = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.42, 0.06), new THREE.MeshStandardMaterial({ color: '#4b2fb8' }));
  deur.position.set(0, 0.21, 0.61); g.add(deur);
  for (const x of [-0.75, 0.75]) {
    const rm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.04), raam);
    rm.position.set(x, 0.65, 0.61); g.add(rm);
  }
  toren(-1.35, -0.1, 0.32, 1.6, 0.8);
  toren(1.35, -0.1, 0.32, 1.6, 0.8);
  toren(-0.7, -0.35, 0.36, 2.1, 1.0);
  toren(0.7, -0.35, 0.36, 2.1, 1.0);
  toren(0, -0.2, 0.5, 2.8, 1.35);

  g.position.copy(midden);
  g.scale.setScalar(0.68);
  scene.add(g);

  const licht = new THREE.PointLight('#ffb6e1', 14, 9, 1.6);
  licht.position.set(midden.x, midden.y + 2.2, midden.z + 1.5);
  scene.add(licht);

  // Bordje
  const bord = new THREE.Sprite(new THREE.SpriteMaterial({ map: bordjeTextuur('63 · Het kasteel', { breed: 800, hoog: 160 }), transparent: true }));
  bord.scale.set(2.5, 0.5, 1);
  bord.position.set(midden.x, midden.y + 0.3, midden.z + 1.15);
  scene.add(bord);
  return g;
}

export function maakStartBord(scene, plek) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: bordjeTextuur('START'), transparent: true }));
  s.scale.set(1.5, 0.47, 1);
  s.position.set(plek.x - 0.2, 1.05, plek.z + 0.1);
  scene.add(s);
  const paal = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.85, 6), new THREE.MeshStandardMaterial({ color: '#7a5532' }));
  paal.position.set(plek.x - 0.2, 0.42, plek.z + 0.1);
  paal.castShadow = true;
  scene.add(paal);
}
