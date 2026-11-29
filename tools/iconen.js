// Maakt de app-iconen (iconen/*.png) uit een getekend SVG-kasteel.
//   node tools/iconen.js
const fs = require('fs');
const path = require('path');
const sharp = require(require.resolve('sharp', { paths: [require.resolve('@gltf-transform/cli')] }));

const UIT = path.resolve(__dirname, '..', 'iconen');
fs.mkdirSync(UIT, { recursive: true });

const toren = (x, breed, hoog, dak) => `
  <rect x="${x - breed / 2}" y="${400 - hoog}" width="${breed}" height="${hoog}" fill="url(#muur)"/>
  <path d="M${x - breed / 2 - 8} ${400 - hoog} L${x} ${400 - hoog - dak} L${x + breed / 2 + 8} ${400 - hoog} Z" fill="url(#dak)"/>
  <rect x="${x - 6}" y="${400 - hoog + 26}" width="12" height="20" rx="6" fill="#ffd166"/>`;

const svg = (marge) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="lucht" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1b72"/><stop offset=".6" stop-color="#8d4bbd"/><stop offset="1" stop-color="#ff8fb1"/></linearGradient>
    <linearGradient id="muur" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7fd"/><stop offset="1" stop-color="#f4c6e3"/></linearGradient>
    <linearGradient id="dak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9d8cff"/><stop offset="1" stop-color="#5b3fd6"/></linearGradient>
  </defs>
  <rect width="512" height="512" rx="${marge ? 0 : 110}" fill="url(#lucht)"/>
  <g transform="translate(256 ${marge ? 286 : 276}) scale(${marge ? 0.7 : 0.86}) translate(-256 -286)">
    <circle cx="390" cy="120" r="34" fill="#fff6d8"/>
    <circle cx="120" cy="90" r="5" fill="#fff"/><circle cx="170" cy="150" r="3" fill="#fff"/><circle cx="300" cy="70" r="4" fill="#fff"/>
    ${toren(126, 50, 160, 76)}${toren(386, 50, 160, 76)}${toren(190, 58, 214, 92)}${toren(322, 58, 214, 92)}
    <rect x="116" y="270" width="280" height="130" fill="url(#muur)"/>
    ${toren(256, 78, 270, 124)}
    <path d="M222 400 V352 A34 34 0 0 1 290 352 V400 Z" fill="#5b3fd6"/>
    <path d="M60 410 Q 180 380 256 404 T 452 400 V 470 H 60 Z" fill="#241a66"/>
  </g>
</svg>`;

(async () => {
  for (const [naam, maat, maskeerbaar] of [['icoon-192.png', 192, false], ['icoon-512.png', 512, false], ['icoon-maskable-512.png', 512, true], ['apple-touch-icon.png', 180, false]]) {
    await sharp(Buffer.from(svg(maskeerbaar))).resize(maat, maat).png().toFile(path.join(UIT, naam));
    console.log('  ' + naam);
  }
})();
