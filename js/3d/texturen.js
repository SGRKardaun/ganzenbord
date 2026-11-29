// Texturen die we zelf tekenen op een <canvas>: tegelvlakken, emoji's, avatars en bordjes.
import * as THREE from 'three';

const plaatjes = new Map();
/** Laadt een plaatje één keer (geeft een Promise<HTMLImageElement|null>). */
export function laadPlaatje(src) {
  if (!src) return Promise.resolve(null);
  if (!plaatjes.has(src)) {
    plaatjes.set(src, new Promise(res => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => res(null);
      img.src = src;
    }));
  }
  return plaatjes.get(src);
}

function tex(doek) {
  const t = new THREE.CanvasTexture(doek);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function afgerond(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function cover(c, img, x, y, w, h) {
  const s = Math.max(w / img.width, h / img.height);
  const iw = img.width * s, ih = img.height * s;
  c.drawImage(img, x + (w - iw) / 2, y + (h - ih) / 2, iw, ih);
}

/** Bovenkant van een tegel: kleur, eventueel plaatje, en het nummer. */
export function tegelTextuur(vak, kleur, img, emoji) {
  const N = 256, d = document.createElement('canvas');
  d.width = d.height = N;
  const c = d.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, N);
  g.addColorStop(0, kleur[0]); g.addColorStop(1, kleur[1]);
  c.fillStyle = g;
  c.fillRect(0, 0, N, N);
  if (img) {
    c.save(); afgerond(c, 14, 14, N - 28, N - 28, 26); c.clip(); cover(c, img, 14, 14, N - 28, N - 28); c.restore();
    c.lineWidth = 8; c.strokeStyle = 'rgba(255,255,255,.9)'; afgerond(c, 14, 14, N - 28, N - 28, 26); c.stroke();
  } else if (emoji) {
    c.font = '120px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(emoji, N / 2, N / 2 + 18);
  }
  // nummer
  if (img || emoji) {
    c.fillStyle = 'rgba(20,10,60,.82)';
    afgerond(c, N / 2 - 40, 18, 80, 50, 25); c.fill();
    c.fillStyle = '#fff'; c.font = 'bold 36px Fredoka, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(vak), N / 2, 45);
  } else {
    c.fillStyle = 'rgba(59,42,122,.78)'; c.font = 'bold 110px Fredoka, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(vak), N / 2, N / 2 + 8);
  }
  return tex(d);
}

const emojiCache = new Map();
export function emojiTextuur(emoji) {
  if (!emojiCache.has(emoji)) {
    const N = 128, d = document.createElement('canvas');
    d.width = d.height = N;
    const c = d.getContext('2d');
    c.font = '100px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(emoji, N / 2, N / 2 + 6);
    emojiCache.set(emoji, tex(d));
  }
  return emojiCache.get(emoji);
}

/** Rond kaartje met een plaatje en witte rand (voor de zwevende figuren). */
export function kaartjeTextuur(img, rand = '#ffffff') {
  const N = 256, d = document.createElement('canvas');
  d.width = d.height = N;
  const c = d.getContext('2d');
  c.save(); afgerond(c, 10, 10, N - 20, N - 20, 40); c.clip(); cover(c, img, 10, 10, N - 20, N - 20); c.restore();
  c.lineWidth = 12; c.strokeStyle = rand; afgerond(c, 10, 10, N - 20, N - 20, 40); c.stroke();
  return tex(d);
}

/** Avatar van een speler: rond, met gekleurde rand. */
export function avatarTextuur(profiel, kleur) {
  const N = 256, d = document.createElement('canvas');
  d.width = d.height = N;
  const c = d.getContext('2d');
  const t = tex(d);
  const teken = img => {
    c.clearRect(0, 0, N, N);
    c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 6, 0, Math.PI * 2); c.fillStyle = kleur; c.fill();
    c.save(); c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 22, 0, Math.PI * 2); c.clip();
    if (img) cover(c, img, 22, 22, N - 44, N - 44);
    else {
      c.fillStyle = kleur; c.fillRect(0, 0, N, N);
      c.fillStyle = '#fff'; c.font = 'bold 120px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText((profiel?.naam ?? '?').trim().charAt(0).toUpperCase(), N / 2, N / 2 + 8);
    }
    c.restore();
    c.lineWidth = 8; c.strokeStyle = '#fff'; c.beginPath(); c.arc(N / 2, N / 2, N / 2 - 20, 0, Math.PI * 2); c.stroke();
    t.needsUpdate = true;
  };
  teken(null);
  if (profiel?.foto) laadPlaatje(profiel.foto).then(img => img && teken(img));
  return t;
}

/** Tekstbordje (START, kasteel). */
export function bordjeTextuur(tekst, { breed = 512, hoog = 160, achter = '#ffd166', voor = '#3a2300' } = {}) {
  const d = document.createElement('canvas');
  d.width = breed; d.height = hoog;
  const c = d.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, hoog);
  g.addColorStop(0, '#ffeeb0'); g.addColorStop(1, achter);
  c.fillStyle = g; afgerond(c, 6, 6, breed - 12, hoog - 12, hoog / 2 - 6); c.fill();
  c.lineWidth = 8; c.strokeStyle = '#fff'; c.stroke();
  c.fillStyle = voor; c.font = `bold ${Math.round(hoog * 0.48)}px Fredoka, sans-serif`;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(tekst, breed / 2, hoog / 2 + 4);
  return tex(d);
}

/** Zachte ronde vlek (schaduw onder pionnen, gloed). */
export function vlekTextuur(kleur = 'rgba(0,0,0,0.55)') {
  const N = 128, d = document.createElement('canvas');
  d.width = d.height = N;
  const c = d.getContext('2d');
  const g = c.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  g.addColorStop(0, kleur); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, N, N);
  return tex(d);
}
