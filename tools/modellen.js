// Zet geselecteerde CC0-modellen (Quaternius, Kenney) om naar kleine .glb-bestanden in modellen/.
//   node tools/modellen.js <map-met-uitgepakte-pakketten>
// Texturen worden verkleind naar 512 px (webp) en de geometrie wordt gecomprimeerd.
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const BRON = process.argv[2];
if (!BRON) { console.error('Geef de map met uitgepakte pakketten op.'); process.exit(1); }
const UIT = path.resolve(__dirname, '..', 'modellen');
fs.mkdirSync(UIT, { recursive: true });

const Q = 'nature-megakit/uit/glTF/';
const P = 'props-megakit/uit/Exports/glTF/';
const KP = 'kenney-pirate/uit/Models/GLB format/';
const KN = 'kenney-nature/uit/Models/GLTF format/';

// naam in het spel -> bronbestand
const LIJST = {
  boom1: Q + 'CommonTree_1.gltf', boom2: Q + 'CommonTree_2.gltf', boom3: Q + 'CommonTree_4.gltf',
  den1: Q + 'Pine_1.gltf', den2: Q + 'Pine_3.gltf',
  krom1: Q + 'TwistedTree_1.gltf', krom2: Q + 'TwistedTree_3.gltf',
  dood1: Q + 'DeadTree_1.gltf', dood2: Q + 'DeadTree_3.gltf',
  struik: Q + 'Bush_Common.gltf', struikBloem: Q + 'Bush_Common_Flowers.gltf',
  bloemen1: Q + 'Flower_3_Group.gltf', bloemen2: Q + 'Flower_4_Group.gltf',
  varen: Q + 'Fern_1.gltf', gras1: Q + 'Grass_Common_Tall.gltf', gras2: Q + 'Grass_Wispy_Tall.gltf',
  zwam1: Q + 'Mushroom_Common.gltf', zwam2: Q + 'Mushroom_Laetiporus.gltf',
  rots1: Q + 'Rock_Medium_1.gltf', rots2: Q + 'Rock_Medium_2.gltf', rots3: Q + 'Rock_Medium_3.gltf',
  plant: Q + 'Plant_1_Big.gltf',
  schip: KP + 'ship-pirate-large.glb', palmKrom: KP + 'palm-detailed-bend.glb', palmRecht: KP + 'palm-detailed-straight.glb',
  ton: KP + 'barrel.glb', kist: KP + 'chest.glb', krat: KP + 'crate.glb', zandrots: KP + 'rocks-sand-a.glb',
  kampvuur: KN + 'campfire_stones.glb', lelie: KN + 'lily_large.glb', lelieKlein: KN + 'lily_small.glb',
  houtstapel: KN + 'log_stack.glb', hek: KN + 'fence_simple.glb', cactus: KN + 'cactus_tall.glb', cactusKort: KN + 'cactus_short.glb',
  pompoen: KN + 'crop_pumpkin.glb', bordje: KN + 'sign.glb', zuil: KN + 'statue_obelisk.glb',
  kraam: P + 'Stall_Empty.gltf', tafel: P + 'Table_Large.gltf', bank: P + 'Bench.gltf', ketel: P + 'Cauldron.gltf',
  appelkrat: P + 'FarmCrate_Apple.gltf', appelton: P + 'Barrel_Apples.gltf', fakkel: P + 'Torch_Metal.gltf',
  vaandel: P + 'Banner_1.gltf', stoel: P + 'Stool.gltf',
};

const cli = path.resolve(__dirname, '..', 'node_modules', '@gltf-transform', 'cli', 'bin', 'cli.js');
let totaal = 0;
for (const [naam, bron] of Object.entries(LIJST)) {
  const inBestand = path.join(BRON, bron), uitBestand = path.join(UIT, naam + '.glb');
  if (!fs.existsSync(inBestand)) { console.warn('  ontbreekt:', bron); continue; }
  try {
    execFileSync(process.execPath, [cli, 'optimize', inBestand, uitBestand,
      '--compress', 'quantize', '--texture-compress', 'webp', '--texture-size', '512', '--simplify', 'false'], { stdio: 'pipe' });
    const kb = fs.statSync(uitBestand).size / 1024;
    totaal += kb;
    console.log(`  ${naam.padEnd(12)} ${kb.toFixed(0).padStart(5)} KB`);
  } catch (e) {
    console.warn('  mislukt:', naam, String(e.stderr || e.message).split('\n').slice(-3).join(' '));
  }
}
console.log(`Totaal: ${(totaal / 1024).toFixed(2)} MB`);
