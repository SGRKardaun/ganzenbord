// Laadt de 3D-modellen (CC0, Quaternius en Kenney) uit modellen/*.glb
// en geeft kopieën terug die al op de gewenste hoogte zijn geschaald.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const NAMEN = [
  'boom1', 'boom2', 'boom3', 'den1', 'den2', 'krom1', 'krom2', 'dood1', 'dood2',
  'struik', 'struikBloem', 'bloemen1', 'bloemen2', 'varen', 'gras1', 'gras2', 'zwam1', 'zwam2',
  'rots1', 'rots2', 'rots3', 'plant',
  'schip', 'palmKrom', 'palmRecht', 'ton', 'kist', 'krat', 'zandrots',
  'kampvuur', 'lelie', 'lelieKlein', 'houtstapel', 'hek', 'cactus', 'cactusKort', 'pompoen', 'bordje', 'zuil',
  'kraam', 'tafel', 'bank', 'ketel', 'appelkrat', 'appelton', 'fakkel', 'vaandel', 'stoel',
];

const cache = new Map();

/** Laadt alle modellen tegelijk. Wat niet lukt, wordt overgeslagen (dan valt de wereld terug op eigen vormen). */
export async function laadModellen(basis = 'modellen/') {
  const loader = new GLTFLoader();
  await Promise.all(NAMEN.map(naam => new Promise(res => {
    loader.load(basis + naam + '.glb', gltf => {
      const model = gltf.scene;
      model.traverse(o => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true;
          const m = o.material;
          if (m && m.vertexColors) { m.vertexColors = false; m.needsUpdate = true; }   // Quaternius: windmasker in de vertexkleuren
          if (m && m.map) m.map.anisotropy = 4;
          if (m && m.transparent && m.alphaTest === 0) { m.alphaTest = 0.4; m.transparent = false; }   // bladeren zonder sorteerproblemen
        }
      });
      const box = new THREE.Box3().setFromObject(model);
      cache.set(naam, { model, hoogte: Math.max(0.001, box.max.y - box.min.y), bodem: box.min.y });
      res();
    }, undefined, () => res());
  })));
  // De struiken gebruiken standaard rode herfstbladeren: geef ze de groene bladeren van de gewone bomen.
  let groen = null;
  cache.get('boom1')?.model.traverse(o => { if (o.isMesh && /Leaves_NormalTree/.test(o.material.name)) groen = o.material.map; });
  if (groen) for (const naam of ['struik', 'struikBloem']) cache.get(naam)?.model.traverse(o => {
    if (o.isMesh && /Leaves_TwistedTree/.test(o.material.name)) { o.material.map = groen; o.material.needsUpdate = true; }
  });
  return cache.size;
}

export const heeftModel = naam => cache.has(naam);

/** Kopie van een model, geschaald naar `hoogte` (in wereldeenheden), met de onderkant op y = 0. */
export function model(naam, hoogte = 1) {
  const c = cache.get(naam);
  if (!c) return null;
  const kopie = c.model.clone(true);
  const s = hoogte / c.hoogte;
  const groep = new THREE.Group();
  kopie.scale.setScalar(s);
  kopie.position.y = -c.bodem * s;
  groep.add(kopie);
  return groep;
}
