// De telefoon: profiel kiezen/maken, meedoen, en op je beurt de toverstaf schudden.
import { maakBackend } from './backend.js';
import { laadBord, tegelOp, MODI, schatDuur } from './regels.js';
import { $, h, avatar, dobbelsteen, leesHash, wacht } from './gedeeld.js';

const app = $('#app');
const tabs = $('#tabs');

// Sleutel en kamer uit de QR-code bewaren en de sleutel uit de adresbalk halen.
const hash = leesHash();
if (hash.k) localStorage.setItem('gz-sleutel', hash.k);
if (hash.r) sessionStorage.setItem('gz-kamer', hash.r);
if (hash.k) history.replaceState(null, '', location.pathname + location.search + (hash.r ? '#r=' + hash.r : ''));

const sleutel = localStorage.getItem('gz-sleutel') ?? '';
const kamer = hash.r ?? sessionStorage.getItem('gz-kamer');
let mijnId = localStorage.getItem('gz-mijn-profiel');

const backend = await maakBackend();
const bord = laadBord(await (await fetch('borden/disney.json')).json());

let profielen = new Map();
let kanaal = null;
let staat = null;
let tab = 'spel';
let verzonden = 0;          // tijdstip waarop we 'gooi' stuurden
let bewegingAan = false;

const ik = () => profielen.get(mijnId);
const ikInSpel = () => staat?.spelers.find(s => s.id === mijnId);
const aanBeurt = () => staat?.spelers[staat.beurt];
const ikBenAanDeBeurt = () => staat?.fase === 'spel' && aanBeurt()?.id === mijnId;

// ---------------------------------------------------------------- start
async function opstarten() {
  if (!sleutel) return scherm(h('div', { class: 'midden kaart' },
    h('div', { class: 'groot-emoji' }, '📷'),
    h('h1', {}, 'Scan de QR-code'),
    h('p', {}, 'Open dit spel door met je camera de QR-code op het grote scherm te scannen.')));
  try {
    if (await backend.status(sleutel) !== 'ok') {
      localStorage.removeItem('gz-sleutel');
      return scherm(h('div', { class: 'midden kaart' }, h('div', { class: 'groot-emoji' }, '🔑'),
        h('h1', {}, 'Code werkt niet meer'), h('p', {}, 'Scan de QR-code op het bord opnieuw.')));
    }
    await laadProfielen();
  } catch (e) {
    return scherm(h('div', { class: 'midden kaart' }, h('h1', {}, '😿 Geen verbinding'),
      h('p', {}, e.message), h('button', { class: 'knop', onclick: () => location.reload() }, 'Opnieuw')));
  }
  if (!ik()) { mijnId = null; return kiesProfiel(); }
  verbind();
}

async function laadProfielen() {
  profielen = new Map((await backend.profielen(sleutel)).map(p => [p.id, p]));
}

function scherm(...inhoud) { app.replaceChildren(...inhoud); }

// ---------------------------------------------------------------- profielen
function kiesProfiel() {
  tabs.hidden = true;
  const lijst = [...profielen.values()];
  scherm(h('div', { class: 'pagina' },
    h('h1', { class: 'titel' }, 'Wie ben jij?'),
    h('div', { class: 'profiel-raster' },
      lijst.map(p => h('button', { class: 'profiel-knop', onclick: () => kies(p.id) },
        avatar(p, '#b388ff', 'l'), h('span', {}, p.naam))),
      h('button', { class: 'profiel-knop nieuw', onclick: () => bewerkProfiel(null) },
        h('div', { class: 'avatar l plus' }, h('span', {}, '＋')), h('span', {}, 'Nieuw profiel')))));
}

function kies(id) {
  mijnId = id;
  localStorage.setItem('gz-mijn-profiel', id);
  if (kanaal) { kanaal.stuur('meedoen', { id }); render(); }
  else verbind();
}

function bewerkProfiel(profiel) {
  tabs.hidden = true;
  let foto = profiel?.foto ?? null;
  const naam = h('input', { value: profiel?.naam ?? '', placeholder: 'Je naam', maxlength: 24, autocomplete: 'off' });
  const voorbeeld = h('div', { class: 'foto-voorbeeld' });
  const toonFoto = () => voorbeeld.replaceChildren(avatar({ naam: naam.value || '?', foto }, '#ff5d8f', 'xxl'),
    foto && h('button', { type: 'button', class: 'knop zacht klein', onclick: () => { foto = null; toonFoto(); } }, 'Foto weghalen'));
  naam.addEventListener('input', toonFoto);
  toonFoto();
  const melding = h('p', { class: 'melding' });

  const kiesBestand = camera => {
    const inp = h('input', { type: 'file', accept: 'image/*', ...(camera ? { capture: 'user' } : {}) });
    inp.onchange = async () => {
      if (!inp.files[0]) return;
      try { foto = await maakAvatarFoto(inp.files[0]); toonFoto(); }
      catch { melding.textContent = 'Die foto kon ik niet lezen.'; }
    };
    inp.click();
  };

  const opslaan = async e => {
    e.preventDefault();
    if (!naam.value.trim()) { melding.textContent = 'Vul een naam in.'; return; }
    try {
      const p = await backend.bewaarProfiel(sleutel, { id: profiel?.id, naam: naam.value.trim(), foto: foto ?? '' });
      profielen.set(p.id, p);
      kanaal?.stuur('profiel', { id: p.id });
      if (!profiel) kies(p.id); else { tab = 'profiel'; render(); }
    } catch (err) { melding.textContent = err.message; }
  };

  scherm(h('form', { class: 'pagina', onsubmit: opslaan },
    h('h1', { class: 'titel' }, profiel ? 'Profiel aanpassen' : 'Nieuw profiel'),
    voorbeeld,
    h('div', { class: 'rij' },
      h('button', { type: 'button', class: 'knop zacht', onclick: () => kiesBestand(true) }, '📷 Maak een foto'),
      h('button', { type: 'button', class: 'knop zacht', onclick: () => kiesBestand(false) }, '🖼️ Kies een foto')),
    h('p', { class: 'klein' }, 'Je foto wordt je pion op het bord.'),
    naam, melding,
    h('button', { class: 'knop groot' }, 'Opslaan'),
    h('button', { type: 'button', class: 'knop zacht', onclick: () => (profiel ? (tab = 'profiel', render()) : kiesProfiel()) }, 'Terug')));
}

/** Snijdt het midden vierkant uit, verkleint naar 320×320 en maakt er een JPEG van. */
async function maakAvatarFoto(bestand) {
  const bitmap = await createImageBitmap(bestand, { imageOrientation: 'from-image' });
  const zijde = Math.min(bitmap.width, bitmap.height);
  const doek = document.createElement('canvas');
  doek.width = doek.height = 320;
  doek.getContext('2d').drawImage(bitmap, (bitmap.width - zijde) / 2, (bitmap.height - zijde) / 2, zijde, zijde, 0, 0, 320, 320);
  return doek.toDataURL('image/jpeg', 0.82);
}

// ---------------------------------------------------------------- verbinding
async function verbind() {
  if (!kamer) { tab = 'profiel'; return render(); }
  kanaal = backend.kanaal(kamer);
  kanaal.op('staat', async nieuw => {
    const vorige = staat;
    staat = nieuw;
    if (staat.spelers.some(s => !profielen.has(s.id))) await laadProfielen().catch(() => {});
    if (verzonden && (staat.bezig || aanBeurt()?.id !== mijnId)) verzonden = 0;
    const wasAlMijnBeurt = vorige?.fase === 'spel' && !vorige.bezig && vorige.spelers[vorige.beurt]?.id === mijnId;
    if (ikBenAanDeBeurt() && !staat.bezig && !wasAlMijnBeurt) navigator.vibrate?.([80, 60, 80]);
    render();
  });
  kanaal.op('statsBijgewerkt', async () => { await laadProfielen(); render(); });
  await kanaal.klaar;
  kanaal.stuur('hallo', {});
  kanaal.stuur('meedoen', { id: mijnId });
  // Blijf het bord groeten tot er antwoord is.
  (async () => { while (!staat) { await wacht(2500); kanaal.stuur('hallo', {}); kanaal.stuur('meedoen', { id: mijnId }); } })();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { kanaal.stuur('hallo', {}); houdWakker(); }
  });
  render();
}

async function houdWakker() {
  try { await navigator.wakeLock?.request('screen'); } catch {}
}

// ---------------------------------------------------------------- schudden
async function zetBewegingAan() {
  if (bewegingAan) return true;
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      if (await DeviceMotionEvent.requestPermission() !== 'granted') return false;
    }
  } catch { return false; }
  window.addEventListener('devicemotion', opBeweging);
  bewegingAan = true;
  houdWakker();
  return true;
}

let pieken = [], laatsteSchud = 0;
function opBeweging(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  const kracht = Math.abs(Math.hypot(a.x, a.y, a.z) - 9.81);
  const nu = performance.now();
  if (kracht > 11) {
    pieken = pieken.filter(t => nu - t < 1000);
    if (!pieken.length || nu - pieken[pieken.length - 1] > 90) pieken.push(nu);
    if (pieken.length >= 3 && nu - laatsteSchud > 1500) {
      laatsteSchud = nu; pieken = [];
      if (ikBenAanDeBeurt()) gooi();
    }
  }
}

function gooi() {
  if (!ikBenAanDeBeurt() || staat.bezig) return;
  if (verzonden && Date.now() - verzonden < 3000) return;
  verzonden = Date.now();
  navigator.vibrate?.(150);
  kanaal.stuur('gooi', { id: mijnId });
  render();
  setTimeout(() => { if (verzonden) render(); }, 3100);
}

// ---------------------------------------------------------------- weergave
tabs.addEventListener('click', e => {
  const knop = e.target.closest('[data-tab]');
  if (!knop) return;
  tab = knop.dataset.tab;
  render();
  if (tab === 'profiel') laadProfielen().then(render).catch(() => {});
});

function render() {
  if (!ik()) return kiesProfiel();
  tabs.hidden = !kamer;
  tabs.querySelectorAll('button').forEach(b => b.classList.toggle('aan', b.dataset.tab === tab));
  if (tab === 'profiel' || !kamer) return renderProfiel();
  if (!staat) return scherm(h('div', { class: 'midden' }, h('div', { class: 'laden' }, '✨'), h('p', {}, 'Verbinden met het bord…')));
  if (staat.fase === 'lobby') return renderLobby();
  if (staat.fase === 'spel') return renderSpel();
  return renderEinde();
}

function kopje() {
  return h('header', { class: 'kopje' }, avatar(ik(), ikInSpel()?.kleur ?? '#b388ff', 's'),
    h('span', {}, ik().naam), h('span', { class: 'bordnaam' }, staat?.bord ?? ''));
}

function renderLobby() {
  const doetMee = ikInSpel();
  scherm(h('div', { class: 'pagina' },
    kopje(),
    doetMee
      ? h('div', { class: 'kaart midden-kaart' },
          avatar(ik(), doetMee.kleur, 'xxl'),
          h('h1', {}, 'Je doet mee! 🎉'),
          h('p', {}, `Speelduur: ${MODI[staat.modus].naam} (${schatDuur(staat.modus, Math.max(2, staat.spelers.length))}). Wachten tot iedereen er is…`))
      : h('div', { class: 'kaart midden-kaart' },
          h('h1', {}, staat.spelers.length >= 6 ? 'Het spel zit vol' : 'Doe je mee?'),
          staat.spelers.length < 6 && h('button', { class: 'knop groot', onclick: () => kanaal.stuur('meedoen', { id: mijnId }) }, 'Meedoen')),
    h('div', { class: 'mini-spelers' }, staat.spelers.map(s => h('div', {}, avatar(profielen.get(s.id), s.kleur), h('span', {}, s.naam)))),
    doetMee && !bewegingAan && h('button', { class: 'knop zacht', onclick: async () => {
      const ok = await zetBewegingAan();
      if (!ok) alert('Schudden lukt niet op deze telefoon. Je kunt ook gewoon op de knop tikken.');
      render();
    } }, '🪄 Toverstaf (schudden) aanzetten'),
    doetMee && bewegingAan && h('p', { class: 'klein midden-tekst' }, '🪄 Schudden staat aan'),
    doetMee && h('button', { class: 'knop groot', onclick: () => kanaal.stuur('start', { id: mijnId }) }, 'Start het spel! ✨'),
    h('button', { class: 'knop zacht klein', onclick: () => { kanaal.stuur('verlaat', { id: mijnId }); kiesProfiel(); } }, 'Ander profiel kiezen')));
}

function renderSpel() {
  const mij = ikInSpel();
  const huidig = (staat.bezig && staat.spelers.find(s => s.id === staat.actief)) || aanBeurt();
  const tegel = mij && (mij.pos === 0 ? bord.start : tegelOp(bord, mij.pos, staat.modus));
  const worp = staat.laatsteWorp;

  let midden;
  if (!mij) {
    midden = h('div', { class: 'kaart midden-kaart' }, h('h1', {}, 'Er is een spel bezig'), h('p', {}, 'Bij het volgende potje kun je meedoen.'));
  } else if (ikBenAanDeBeurt() && !staat.bezig) {
    const wachtOpBord = verzonden && Date.now() - verzonden < 3000;
    midden = h('button', { class: 'toverstaf' + (wachtOpBord ? ' verzonden' : ''), onclick: async () => { await zetBewegingAan(); gooi(); } },
      h('span', { class: 'staf' }, '🪄'),
      h('strong', {}, wachtOpBord ? 'Toverij…' : 'Jij bent!'),
      h('span', {}, bewegingAan ? 'Schud je telefoon of tik hier' : 'Tik hier om te gooien'));
  } else {
    midden = h('div', { class: 'kaart midden-kaart wachten', style: { '--kleur': huidig?.kleur } },
      avatar(profielen.get(huidig?.id), huidig?.kleur, 'xl'),
      h('h2', {}, huidig?.id === mijnId ? 'Je pion loopt…' : `${huidig?.naam} is aan de beurt`),
      worp && h('div', { class: 'dobbels klein' }, worp.ogen.map(o => dobbelsteen(o))));
  }

  scherm(h('div', { class: 'pagina' },
    kopje(),
    midden,
    mij && h('div', { class: 'kaart mijn-vak' },
      h('div', { class: 'vak-nr' }, mij.pos),
      h('div', {},
        h('strong', {}, tegel?.naam ? `Vak ${mij.pos}: ${tegel.naam} ${tegel.emoji ?? ''}` : `Je staat op vak ${mij.pos}`),
        h('span', { class: 'klein' },
          mij.vast > 0 ? '🔒 Je zit vast…' : mij.overslaan > 0 ? '🫖 Je slaat een beurt over' : `Nog ${staat.eind - mij.pos} vakjes tot het kasteel`))),
    staat.log?.[0] && h('p', { class: 'laatste' }, staat.log[0])));
}

function renderEinde() {
  const winnaar = staat.spelers.find(s => s.id === staat.winnaar);
  const stand = [...staat.spelers].sort((a, b) => (b.id === staat.winnaar) - (a.id === staat.winnaar) || b.pos - a.pos);
  const plek = stand.findIndex(s => s.id === mijnId) + 1;
  const gewonnen = staat.winnaar === mijnId;
  scherm(h('div', { class: 'pagina' },
    kopje(),
    h('div', { class: 'kaart midden-kaart' },
      h('div', { class: 'groot-emoji' }, gewonnen ? '👑' : plek === 2 ? '🥈' : plek === 3 ? '🥉' : '🎈'),
      h('h1', {}, gewonnen ? 'Jij hebt gewonnen!' : `${winnaar?.naam} heeft gewonnen!`),
      plek > 0 && !gewonnen && h('p', {}, `Jij bent ${plek}e geworden. Goed gespeeld!`)),
    h('button', { class: 'knop groot', onclick: () => kanaal.stuur('opnieuw', {}) }, 'Nog een potje!'),
    h('button', { class: 'knop zacht', onclick: async () => { tab = 'profiel'; await laadProfielen().catch(() => {}); render(); } }, '⭐ Bekijk mijn statistieken')));
}

function renderProfiel() {
  const p = ik();
  const percentage = p.gespeeld ? Math.round((p.gewonnen / p.gespeeld) * 100) : 0;
  const stat = (emoji, label, waarde) => h('div', { class: 'stat' }, h('span', { class: 'stat-emoji' }, emoji),
    h('strong', {}, waarde ?? '–'), h('span', { class: 'klein' }, label));
  scherm(h('div', { class: 'pagina' },
    h('div', { class: 'profiel-kop' },
      avatar(p, '#ff5d8f', 'xxl'),
      h('h1', {}, p.naam),
      h('button', { class: 'knop zacht klein', onclick: () => bewerkProfiel(p) }, '✏️ Aanpassen')),
    h('div', { class: 'stats' },
      stat('🎲', 'gespeeld', p.gespeeld),
      stat('🏆', 'gewonnen', p.gewonnen),
      stat('💪', 'verloren', p.verloren),
      stat('📈', 'winst', percentage + '%'),
      stat('🎯', 'keer zes gegooid', p.max_worpen),
      stat('🐘', 'keer Dumbo', p.ganzen),
      stat('👣', 'stappen gezet', p.stappen),
      stat('🍎', 'giftige appel', p.keer_dood),
      stat('🔒', 'keer vastgezeten', p.keer_vast),
      stat('👽', 'keer geruild', p.keer_geruild),
      stat('🧞', 'extra wensen', p.keer_nogmaals),
      stat('⚡', 'snelste winst (worpen)', p.snelste_winst)),
    !kamer && h('p', { class: 'klein midden-tekst' }, 'Scan de QR-code op het bord om mee te spelen.'),
    h('button', { class: 'knop zacht klein', onclick: () => { if (kanaal && staat?.fase === 'lobby') kanaal.stuur('verlaat', { id: mijnId }); kiesProfiel(); } }, 'Wissel van speler')));
}

opstarten();
