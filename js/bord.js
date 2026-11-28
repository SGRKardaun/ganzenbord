// Het centrale speelbord (TV / tablet). Dit scherm is de spelleider:
// het gooit de dobbelstenen, past de regels toe en stuurt de stand naar de telefoons.
import { maakBackend } from './backend.js';
import { MODI, MAX_SPELERS, laadBord, tegelOp, nieuweSpeler, startSpel, speelBeurt,
         gooiDobbelstenen, eindstand, schatDuur } from './regels.js';
import { $, h, avatar, dobbelsteen, geluid, wacht } from './gedeeld.js';

const app = $('#app');
const COLS = 11, ROWS = 6;

const backend = await maakBackend();
const bord = laadBord(await (await fetch('borden/disney.json')).json());

let sleutel = localStorage.getItem('gz-sleutel') ?? '';
let kamer = localStorage.getItem('gz-kamer');
if (!kamer) { kamer = maakKamercode(); localStorage.setItem('gz-kamer', kamer); }

let staat = JSON.parse(localStorage.getItem('gz-staat') ?? 'null') ?? nieuweStaat();
let profielen = new Map();
let kanaal = null;
let bezig = false;
let animatieSpeler = null;     // wiens beurt er nu op het scherm wordt afgespeeld
const actieveSpeler = () => (bezig && animatieSpeler) || staat.spelers[staat.beurt];
const weergave = {};               // speler-id -> vak dat nu op het scherm staat
const pad = spiraal(COLS, ROWS, bord.eind + 1);
// Het kasteel (laatste vak) mag de lege vakjes in het midden opvullen.
const finishKol = (() => {
  const [ec, er] = pad[bord.eind];
  const bezet = new Set(pad.map(([c, r]) => `${c},${r}`));
  const vrij = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!bezet.has(`${c},${r}`)) vrij.push([c, r]);
  if (!vrij.every(([, r]) => r === er)) return [ec, ec];
  const cs = [ec, ...vrij.map(([c]) => c)];
  const min = Math.min(...cs), max = Math.max(...cs);
  return max - min + 1 === cs.length ? [min, max] : [ec, ec];
})();
pad[bord.eind] = [(finishKol[0] + finishKol[1]) / 2, pad[bord.eind][1]];

function nieuweStaat() {
  return { fase: 'lobby', modus: 'normaal', bordId: bord.id, spelers: [], beurt: 0, ronde: 1, log: [], winnaar: null };
}
function maakKamercode() {
  const t = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => t[b % t.length]).join('');
}
function bewaar() { localStorage.setItem('gz-staat', JSON.stringify(staat)); }

/** Kronkelend pad van buiten naar binnen, tegen de klok in, start linksonder. */
function spiraal(cols, rows, n) {
  const uit = [];
  let l = 0, r = cols - 1, t = 0, b = rows - 1;
  while (uit.length < n && l <= r && t <= b) {
    for (let c = l; c <= r; c++) uit.push([c, b]);
    for (let y = b - 1; y >= t; y--) uit.push([r, y]);
    if (t < b) for (let c = r - 1; c >= l; c--) uit.push([c, t]);
    if (l < r) for (let y = t + 1; y <= b - 1; y++) uit.push([l, y]);
    l++; r--; t++; b--;
  }
  return uit.slice(0, n);
}

// ---------------------------------------------------------------- opstarten
async function opstarten() {
  try {
    const st = await backend.status(sleutel);
    if (st === 'ok') return verbind();
    toonSleutelScherm(st === 'nieuw');
  } catch (e) {
    toonFout('Kan geen verbinding maken met de server.', e);
  }
}

function toonFout(tekst, e) {
  console.error(e);
  app.replaceChildren(h('div', { class: 'midden kaart' },
    h('h1', {}, '😿 Oeps'), h('p', {}, tekst), h('p', { class: 'klein' }, String(e?.message ?? '')),
    h('button', { class: 'knop', onclick: () => location.reload() }, 'Opnieuw proberen')));
}

function toonSleutelScherm(nieuw) {
  const invoer = h('input', { type: 'password', placeholder: 'Gezinscode', minlength: 8, autocomplete: 'off' });
  const melding = h('p', { class: 'melding' });
  const verstuur = async e => {
    e.preventDefault();
    const code = invoer.value.trim();
    if (code.length < 8) { melding.textContent = 'Gebruik minstens 8 tekens.'; return; }
    try {
      if (nieuw) await backend.instellen(code);
      if (await backend.status(code) !== 'ok') { melding.textContent = 'Die code klopt niet.'; return; }
      sleutel = code;
      localStorage.setItem('gz-sleutel', code);
      verbind();
    } catch (err) { melding.textContent = err.message; }
  };
  app.replaceChildren(h('form', { class: 'midden kaart sleutel', onsubmit: verstuur },
    h('div', { class: 'groot-emoji' }, '🏰'),
    h('h1', {}, nieuw ? 'Welkom bij Ganzenbord!' : 'Gezinscode'),
    h('p', {}, nieuw
      ? 'Kies een gezinscode. Alleen telefoons die de QR-code op dit scherm scannen krijgen die code, dus je hoeft hem maar één keer in te typen.'
      : 'Typ de gezinscode om dit scherm als speelbord te gebruiken.'),
    invoer, melding,
    h('button', { class: 'knop groot' }, nieuw ? 'Opslaan en beginnen' : 'Verder')));
  invoer.focus();
}

async function laadProfielen() {
  const lijst = await backend.profielen(sleutel);
  profielen = new Map(lijst.map(p => [p.id, p]));
}

async function verbind() {
  await laadProfielen();
  kanaal = backend.kanaal(kamer);
  kanaal.op('hallo', () => stuurStaat());
  kanaal.op('meedoen', async ({ id }) => {
    if (!profielen.has(id)) await laadProfielen();
    const p = profielen.get(id);
    if (p && staat.fase === 'lobby' && !staat.spelers.some(s => s.id === id) && staat.spelers.length < MAX_SPELERS) {
      staat.spelers.push(nieuweSpeler(p, staat.spelers.length));
      geluid.plop();
      bewaar(); render();
    }
    stuurStaat();
  });
  kanaal.op('verlaat', ({ id }) => {
    if (staat.fase !== 'lobby') return;
    staat.spelers = staat.spelers.filter(s => s.id !== id);
    bewaar(); render(); stuurStaat();
  });
  kanaal.op('profiel', async () => { await laadProfielen(); syncNamen(); render(); stuurStaat(); });
  kanaal.op('gooi', ({ id }) => {
    if (staat.fase === 'spel' && !bezig && staat.spelers[staat.beurt]?.id === id) doeBeurt();
  });
  kanaal.op('start', () => { if (staat.fase === 'lobby' && staat.spelers.length) beginSpel(); });
  kanaal.op('opnieuw', () => { if (staat.fase === 'einde') naarLobby(true); });
  await kanaal.klaar;
  vraagWakeLock();
  render();
  stuurStaat();
}

function syncNamen() {
  for (const s of staat.spelers) { const p = profielen.get(s.id); if (p) s.naam = p.naam; }
  bewaar();
}

function stuurStaat() {
  if (!kanaal) return;
  const { fase, modus, spelers, beurt, ronde, laatsteWorp, log, winnaar } = staat;
  kanaal.stuur('staat', { fase, modus, beurt, ronde, laatsteWorp, log: log.slice(0, 4), winnaar, bezig, actief: actieveSpeler()?.id,
    bord: bord.naam, eind: bord.eind,
    spelers: spelers.map(({ id, naam, kleur, pos, overslaan, vast, stats }) => ({ id, naam, kleur, pos, overslaan, vast, stats })) });
}

async function vraagWakeLock() {
  try { await navigator.wakeLock?.request('screen'); } catch {}
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {});
  }, { once: true });
}

// ---------------------------------------------------------------- weergave
function render() {
  if (staat.fase === 'lobby') return renderLobby();
  renderSpel();
  if (staat.fase === 'einde') renderEinde();
}

function speelUrl() {
  const basis = location.href.replace(/[^/]*([?#].*)?$/, '');
  return `${basis}speel.html#k=${encodeURIComponent(sleutel)}&r=${kamer}`;
}

function qrSvg(tekst) {
  const qr = qrcode(0, 'M');
  qr.addData(tekst);
  qr.make();
  const div = h('div', { class: 'qr' });
  div.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  return div;
}

function renderLobby() {
  app.dataset.scherm = 'lobby';
  const spelers = staat.spelers;
  app.replaceChildren(h('div', { class: 'lobby' },
    h('header', { class: 'lobby-kop' },
      h('div', { class: 'logo' }, '🏰'),
      h('div', {}, h('h1', {}, bord.naam), h('p', {}, bord.ondertitel))),

    h('section', { class: 'kaart qr-kaart' },
      qrSvg(speelUrl()),
      h('h2', {}, 'Scan om mee te doen'),
      h('p', { class: 'klein' }, 'Open de camera van je telefoon en richt hem op de code.'),
      backend.soort === 'lokaal' && h('a', { class: 'klein link', href: speelUrl(), target: '_blank' }, 'Testmodus: open een telefoon-tabblad ↗')),

    h('section', { class: 'kaart spelers-kaart' },
      h('h2', {}, `Spelers `, h('span', { class: 'teller' }, `${spelers.length}/${MAX_SPELERS}`)),
      spelers.length
        ? h('div', { class: 'lobby-spelers' }, spelers.map(s => h('div', { class: 'lobby-speler' },
            avatar(profielen.get(s.id), s.kleur, 'xl'),
            h('strong', {}, s.naam),
            h('button', { class: 'weg', title: 'Verwijderen', onclick: () => {
              staat.spelers = staat.spelers.filter(x => x !== s); bewaar(); render(); stuurStaat(); } }, '×'))))
        : h('p', { class: 'leeg' }, 'Nog niemand… scan de QR-code!'),
      spelers.length < MAX_SPELERS && h('button', { class: 'knop zacht', onclick: kiesGast }, '＋ Speler zonder telefoon')),

    h('section', { class: 'kaart modus-kaart' },
      h('h2', {}, 'Hoe lang spelen we?'),
      h('div', { class: 'modi' }, Object.values(MODI).map(m => h('button', {
        class: 'modus' + (staat.modus === m.id ? ' gekozen' : ''),
        onclick: () => { staat.modus = m.id; bewaar(); render(); stuurStaat(); } },
        h('strong', {}, m.naam), h('span', { class: 'duur' }, schatDuur(m.id, Math.max(2, spelers.length))), h('span', { class: 'klein' }, m.uitleg)))),
      h('button', { class: 'knop groot start', disabled: !spelers.length, onclick: beginSpel },
        spelers.length ? 'Start het spel! ✨' : 'Wachten op spelers…'))));
}

function kiesGast() {
  const beschikbaar = [...profielen.values()].filter(p => !staat.spelers.some(s => s.id === p.id));
  const naam = h('input', { placeholder: 'Naam', maxlength: 24 });
  const sluit = () => dlg.remove();
  const voegToe = p => {
    if (staat.spelers.length >= MAX_SPELERS) return;
    staat.spelers.push(nieuweSpeler(p, staat.spelers.length));
    bewaar(); sluit(); render(); stuurStaat();
  };
  const dlg = h('div', { class: 'dialoog', onclick: e => e.target === dlg && sluit() },
    h('div', { class: 'kaart' },
      h('h2', {}, 'Wie speelt er mee zonder telefoon?'),
      h('p', { class: 'klein' }, 'Deze speler gooit met de knop op dit scherm.'),
      beschikbaar.length > 0 && h('div', { class: 'profiel-raster' }, beschikbaar.map(p =>
        h('button', { class: 'profiel-knop', onclick: () => voegToe(p) }, avatar(p, '#b388ff', 'l'), h('span', {}, p.naam)))),
      h('form', { class: 'rij', onsubmit: async e => {
          e.preventDefault();
          if (!naam.value.trim()) return;
          const p = await backend.bewaarProfiel(sleutel, { naam: naam.value.trim() });
          profielen.set(p.id, p); voegToe(p);
        } },
        naam, h('button', { class: 'knop' }, 'Nieuw profiel')),
      h('button', { class: 'knop zacht', onclick: sluit }, 'Annuleren')));
  document.body.append(dlg);
  naam.focus();
}

function beginSpel() {
  if (!staat.spelers.length) return;
  geluid.ontgrendel();
  startSpel(staat);
  delete staat.opgeslagen;
  staat.log = [`Het spel begint! ${staat.spelers[0].naam} mag beginnen.`];
  staat.spelers.forEach(s => (weergave[s.id] = 0));
  bewaar(); render(); stuurStaat();
  geluid.toverij();
}

function naarLobby(zelfdeSpelers) {
  staat.fase = 'lobby';
  staat.winnaar = null;
  if (!zelfdeSpelers) staat.spelers = [];
  bewaar(); render(); stuurStaat();
}

// ---------- het speelbord ----------
function bouwBord() {
  const veld = h('div', { class: 'bord', style: { '--cols': COLS, '--rows': ROWS } });
  pad.forEach(([c, r], vak) => {
    const t = vak === 0 ? { type: 'start', ...bord.start } : tegelOp(bord, vak, staat.modus);
    const kolom = vak === bord.eind ? `${finishKol[0] + 1} / ${finishKol[1] + 2}` : c + 1;
    const el = h('div', { class: `vak ${t ? 'type-' + t.type : 'gewoon'} kleur${vak % 4}`, style: { gridColumn: kolom, gridRow: r + 1 }, 'data-vak': vak },
      h('span', { class: 'nr' }, vak),
      t && h('span', { class: 'emoji' }, t.emoji),
      t && h('span', { class: 'naam' }, t.naam));
    if (t?.afbeelding) el.style.setProperty('--plaatje', `url(${t.afbeelding})`);
    veld.append(el);
  });
  veld.append(h('div', { class: 'pionnen' }));
  return veld;
}

function renderSpel() {
  if (app.dataset.scherm !== 'spel' || app.dataset.modus !== staat.modus) {
    app.dataset.scherm = 'spel';
    app.dataset.modus = staat.modus;
    app.replaceChildren(h('div', { class: 'spel' },
      h('div', { class: 'bord-wrap' }, bouwBord()),
      h('aside', { class: 'zijbalk' })));
    for (const s of staat.spelers) weergave[s.id] ??= s.pos;
  }
  if (!bezig) for (const s of staat.spelers) weergave[s.id] = s.pos;
  plaatsPionnen();
  renderZijbalk();
}

function plaatsPionnen() {
  const laag = $('.pionnen', app);
  if (!laag) return;
  const groepen = {};
  for (const s of staat.spelers) (groepen[weergave[s.id] ?? s.pos] ??= []).push(s);
  const aanBeurt = actieveSpeler()?.id;
  for (const s of staat.spelers) {
    let el = laag.querySelector(`[data-id="${s.id}"]`);
    if (!el) {
      el = h('div', { class: 'pion', 'data-id': s.id, style: { '--kleur': s.kleur } },
        h('div', { class: 'pion-binnen' }, avatar(profielen.get(s.id), s.kleur)));
      laag.append(el);
    }
    const vak = weergave[s.id] ?? s.pos;
    const groep = groepen[vak];
    const i = groep.indexOf(s), n = groep.length;
    const [c, r] = pad[vak];
    const hoek = (i / n) * Math.PI * 2 - Math.PI / 2;
    const afstand = n > 1 ? 0.24 : 0;
    const x = (c + 0.5 + Math.cos(hoek) * afstand) / COLS * 100;
    const y = (r + 0.5 + Math.sin(hoek) * afstand * 1.1) / ROWS * 100;
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.setProperty('--schaal', n > 1 ? 0.62 : 0.9);
    el.classList.toggle('aan-beurt', s.id === aanBeurt && staat.fase === 'spel');
    el.style.zIndex = s.id === aanBeurt ? 5 : 2;
  }
  laag.querySelectorAll('.pion').forEach(el => { if (!staat.spelers.some(s => s.id === el.dataset.id)) el.remove(); });
}

function renderZijbalk() {
  const zij = $('.zijbalk', app);
  const huidig = actieveSpeler();
  const worp = staat.laatsteWorp;
  zij.replaceChildren(...[
    h('header', { class: 'zij-kop' },
      h('h1', {}, bord.naam), h('span', { class: 'label' }, `${MODI[staat.modus].naam} · ronde ${staat.ronde}`)),
    staat.fase === 'spel' && huidig && h('div', { class: 'beurt-kaart', style: { '--kleur': huidig.kleur } },
      avatar(profielen.get(huidig.id), huidig.kleur, 'l'),
      h('div', {},
        h('strong', {}, huidig.naam),
        h('span', {}, bezig ? 'is aan het lopen…' : 'schud je toverstaf! 🪄'))),
    h('div', { class: 'dobbels', id: 'dobbels' },
      (worp?.ogen ?? Array(MODI[staat.modus].dobbelstenen).fill(6)).map(o => dobbelsteen(o))),
    staat.fase === 'spel' && h('button', { class: 'knop gooi-tv', disabled: bezig, onclick: () => doeBeurt() },
      `Gooi voor ${huidig?.naam ?? ''}`),
    h('ul', { class: 'spelers-lijst' }, [...staat.spelers].map(s => h('li', { class: s === huidig ? 'aan' : '', style: { '--kleur': s.kleur } },
      avatar(profielen.get(s.id), s.kleur, 's'),
      h('span', { class: 'naam' }, s.naam),
      s.overslaan > 0 && h('span', { title: 'Slaat een beurt over' }, '🫖'),
      s.vast > 0 && h('span', { title: 'Zit vast' }, '🔒'),
      h('span', { class: 'pos' }, s.pos)))),
    h('ol', { class: 'log' }, staat.log.slice(0, 5).map(r => h('li', {}, r))),
    h('footer', { class: 'zij-voet' },
      h('button', { class: 'knop zacht klein', onclick: () => { geluid.aan = !geluid.aan; renderZijbalk(); } }, geluid.aan ? '🔊 Geluid' : '🔇 Geluid'),
      h('button', { class: 'knop zacht klein', onclick: () => { if (confirm('Spel stoppen en terug naar de lobby?')) naarLobby(true); } }, '⏹ Stoppen'))].filter(Boolean));
}

function renderEinde() {
  $('.einde')?.remove();
  const stand = eindstand(staat);
  const winnaar = stand[0];
  const medaille = ['🥇', '🥈', '🥉'];
  app.append(h('div', { class: 'einde' },
    h('div', { class: 'confetti' }, Array.from({ length: 60 }, (_, i) => h('i', { style: {
      left: Math.random() * 100 + '%', animationDelay: Math.random() * 3 + 's',
      background: ['#ff5d8f', '#ffd166', '#4cc9f0', '#7ae582', '#b388ff'][i % 5] } }))),
    h('div', { class: 'kaart einde-kaart' },
      h('div', { class: 'kroon' }, '👑'),
      avatar(profielen.get(winnaar.id), winnaar.kleur, 'xxl'),
      h('h1', {}, `${winnaar.naam} wint!`),
      h('p', {}, `In ${winnaar.stats.worpen} worpen naar het kasteel.`),
      h('ol', { class: 'stand' }, stand.map((s, i) => h('li', {},
        h('span', { class: 'plek' }, medaille[i] ?? `${i + 1}.`),
        avatar(profielen.get(s.id), s.kleur, 's'),
        h('span', { class: 'naam' }, s.naam),
        h('span', { class: 'klein' }, `vak ${s.pos} · ${s.stats.ganzen}× Dumbo · ${s.stats.maxWorpen}× zes`)))),
      h('p', { class: 'klein opslag' }, staat.opgeslagen ? '✔ Statistieken opgeslagen' : 'Statistieken opslaan…'),
      h('div', { class: 'rij' },
        h('button', { class: 'knop groot', onclick: () => naarLobby(true) }, 'Nog een potje!'),
        h('button', { class: 'knop zacht', onclick: () => naarLobby(false) }, 'Nieuwe spelers')))));
}

// ---------------------------------------------------------------- een beurt
async function doeBeurt() {
  if (bezig || staat.fase !== 'spel') return;
  bezig = true;
  geluid.ontgrendel();
  animatieSpeler = staat.spelers[staat.beurt];
  const ogen = gooiDobbelstenen(MODI[staat.modus].dobbelstenen);
  const posVoor = Object.fromEntries(staat.spelers.map(s => [s.id, s.pos]));
  const gebeurtenissen = speelBeurt(staat, bord, ogen);
  bewaar();
  Object.assign(weergave, posVoor);
  renderZijbalk();
  stuurStaat();
  try { await speelAf(gebeurtenissen); }
  finally {
    bezig = false;
    animatieSpeler = null;
    for (const s of staat.spelers) weergave[s.id] = s.pos;
    render();
    stuurStaat();
  }
  if (staat.fase === 'einde') slaResultaatOp();
}

const naamVan = id => staat.spelers.find(s => s.id === id)?.naam ?? '';
function logRegel(tekst) { staat.log.unshift(tekst); staat.log.length = Math.min(staat.log.length, 12); bewaar(); }

async function speelAf(lijst) {
  for (const e of lijst) {
    switch (e.t) {
      case 'worp': {
        const doos = $('#dobbels');
        geluid.rol();
        for (let i = 0; i < 9; i++) {
          doos.replaceChildren(...e.ogen.map(() => dobbelsteen(1 + Math.floor(Math.random() * 6))));
          doos.classList.add('rollen');
          await wacht(80);
        }
        doos.classList.remove('rollen');
        doos.replaceChildren(...e.ogen.map(o => dobbelsteen(o)));
        const som = e.ogen.reduce((a, b) => a + b, 0);
        logRegel(`${naamVan(e.speler)} gooit ${e.ogen.join(' + ')}${e.ogen.length > 1 ? ' = ' + som : ''}.`);
        await wacht(350);
        break;
      }
      case 'loop':
        for (const vak of e.pad) {
          weergave[e.speler] = vak;
          plaatsPionnen();
          hop(e.speler);
          geluid.stap();
          await wacht(280);
        }
        await wacht(150);
        break;
      case 'spring':
        weergave[e.speler] = e.naar;
        vlieg(e.speler);
        plaatsPionnen();
        await wacht(e.klein ? 400 : 900);
        break;
      case 'ruil':
        weergave[e.a] = e.posA; weergave[e.b] = e.posB;
        vlieg(e.a); vlieg(e.b);
        plaatsPionnen();
        await wacht(1000);
        break;
      case 'effect':
        e.slecht ? geluid.oei() : geluid.toverij();
        logRegel(e.tekst);
        await toonBanner(e.emoji, e.naam, e.tekst, 2300);
        break;
      case 'kaart':
        geluid.toverij();
        logRegel(e.tekst);
        await toonBanner(e.emoji, 'Toverkaart', e.tekst, 2800, 'kaart-banner');
        break;
      case 'melding':
        logRegel(e.tekst);
        renderZijbalk();
        await toonBanner('⏳', '', e.tekst, 1300, 'klein-banner');
        break;
      case 'beurt':
        if (e.opnieuw) logRegel(`${naamVan(e.speler)} mag nog een keer!`);
        break;
      case 'winst':
        geluid.fanfare();
        logRegel(e.tekst);
        await toonBanner('🏰', 'Gewonnen!', e.tekst, 2200);
        break;
    }
  }
}

function hop(id) {
  const el = $(`.pion[data-id="${id}"] .pion-binnen`, app);
  if (!el) return;
  el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop');
}
function vlieg(id) {
  const el = $(`.pion[data-id="${id}"]`, app);
  if (!el) return;
  el.classList.add('vlieg');
  setTimeout(() => el.classList.remove('vlieg'), 1000);
}

async function toonBanner(emoji, titel, tekst, duur, extraKlasse = '') {
  const b = $('#banner');
  b.className = 'banner ' + extraKlasse;
  b.replaceChildren(h('div', { class: 'banner-emoji' }, emoji), titel && h('h2', {}, titel), h('p', {}, tekst));
  b.hidden = false;
  await wacht(duur);
  b.hidden = true;
}

async function slaResultaatOp() {
  if (staat.opgeslagen) return;
  const spel = {
    id: staat.spelId, bord: bord.id, modus: staat.modus, gestart: staat.gestart, winnaar: staat.winnaar,
    spelers: staat.spelers.map(({ id, naam, pos, stats }) => ({ id, naam, pos, stats })),
  };
  for (let poging = 0; poging < 5; poging++) {
    try {
      await backend.spelKlaar(sleutel, spel);
      staat.opgeslagen = true;
      bewaar();
      await laadProfielen();
      if (staat.fase === 'einde') renderEinde();
      kanaal?.stuur('statsBijgewerkt', {});
      return;
    } catch (e) { console.warn('Opslaan mislukt, nieuwe poging…', e); await wacht(3000); }
  }
}

// Spatiebalk = gooien (handig op een tablet met toetsenbord of bij testen).
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && staat.fase === 'spel' && e.target === document.body) { e.preventDefault(); doeBeurt(); }
});

// Een spel dat al bezig was na herladen gewoon weer tonen.
if (staat.fase !== 'lobby') staat.spelers.forEach(s => (weergave[s.id] = s.pos));
if (staat.fase === 'spel') delete staat.opgeslagen;
if (staat.fase === 'einde' && !staat.opgeslagen) setTimeout(slaResultaatOp, 1000);

opstarten();
