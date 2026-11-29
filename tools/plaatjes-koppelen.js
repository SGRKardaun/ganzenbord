// Koppelt de plaatjes in plaatjes/<bord>/ aan het bord, wat de extensie ook is
// (.webp, .jpg, .jpeg, .png, .avif). Wordt automatisch gedraaid door online-zetten.bat.
//   node tools/plaatjes-koppelen.js
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const EXT = ['.webp', '.jpg', '.jpeg', '.png', '.avif', '.gif'];

for (const bordBestand of fs.readdirSync(path.join(ROOT, 'borden')).filter(f => f.endsWith('.json'))) {
  const bordPad = path.join(ROOT, 'borden', bordBestand);
  const tekst = fs.readFileSync(bordPad, 'utf8');
  const bordId = path.basename(bordBestand, '.json');
  const map = path.join(ROOT, 'plaatjes', bordId);
  const aanwezig = fs.existsSync(map) ? fs.readdirSync(map) : [];

  const gevonden = [], ontbreekt = new Set();
  const nieuw = tekst.replace(/"afbeelding":\s*"plaatjes\/[^/"]+\/([^".]+)\.[a-z0-9]+"/gi, (heel, naam) => {
    const bestand = aanwezig.find(f => path.parse(f).name.toLowerCase() === naam.toLowerCase() && EXT.includes(path.extname(f).toLowerCase()));
    if (!bestand) { ontbreekt.add(naam); return heel; }
    gevonden.push(naam);
    return `"afbeelding": "plaatjes/${bordId}/${bestand}"`;
  });
  if (nieuw !== tekst) fs.writeFileSync(bordPad, nieuw);

  const uniek = [...new Set(gevonden)];
  console.log(`  Bord "${bordId}": ${uniek.length} plaatjes gekoppeld.`);
  if (ontbreekt.size) console.log(`  Nog niet gevonden: ${[...ontbreekt].join(', ')}`);
}
