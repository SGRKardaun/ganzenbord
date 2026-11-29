// Bouwt de versie die ook in oudere browsers (smart-tv's) werkt:
//   js/dist/bord.js, js/dist/speel.js, css/dist/bord.css, css/dist/speel.css
// Draaien met:  node tools/bouw.js   (online-zetten.bat doet dit automatisch)
const path = require('path');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
// Oudste browsers waar we op mikken: LG webOS 5 (Chrome 68), Samsung Tizen 5.5 (Chrome 69), iOS 12.
const DOEL = ['chrome68', 'firefox78'];   // telefoons zijn modern; Safari laten we met rust

(async () => {
  await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: { bord: 'js/bord.js', bord3d: 'js/bord3d.js', speel: 'js/speel.js' },
    outdir: 'js/dist',
    bundle: true,
    format: 'iife',
    target: DOEL,
    minify: true,
    sourcemap: true,
    legalComments: 'none',
    logLevel: 'warning',
  });
  await esbuild.build({
    absWorkingDir: ROOT,
    entryPoints: { bord: 'css/bord.bundel.css', speel: 'css/speel.bundel.css' },
    outdir: 'css/dist',
    bundle: true,
    target: DOEL,
    minify: true,
    logLevel: 'warning',
  });
  console.log('  Gebouwd: js/dist en css/dist');
})().catch(e => { console.error(e.message); process.exit(1); });
