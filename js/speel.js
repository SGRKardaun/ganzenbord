// De telefoon: profiel kiezen/maken, meedoen, en op je beurt de toverstaf schudden.
import './polyfills.js';
import { maakBackend } from './backend.js';
import { laadBord, tegelOp, MODI, schatDuur } from './regels.js';
import { $, h, avatar, dobbelsteen, leesHash, wacht, REACTIES } from './gedeeld.js';
import { BADGES, badgeVan } from './badges.js';
import { tekenBord } from './bordtekening.js';

const FIGUREN = [['robot', '🤖', 'Robot'], ['panda', '🐼', 'Panda'], ['hondje', '🐕', 'Hondje'], ['alpaca', '🦙', 'Alpaca'], ['kikker', '🐸', 'Kikker'], ['mannetje', '🧒', 'Mannetje'], ['gans', '🪿', 'Gans'], ['teddy', '🧸', 'Teddy']];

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

let backend, bord;   // worden geladen in start() onderaan

let profielen = new Map();
let kanaal = null;
let staat = null;
let tab = 'spel';
let verzonden = 0;          // tijdstip waarop we 'gooi' stuurden
let bewegingAan = false;
let laatsteMeedoen = 0;     // wanneer we voor het laatst 'meedoen' stuurden
const uitgestapt = () => sessionStorage.getItem('gz-uitgestapt') === kamer;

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

function doeMee() {
  sessionStorage.removeItem('gz-uitgestapt');
  laatsteMeedoen = Date.now();
  kanaal.stuur('meedoen', { id: mijnId });
}

function stop() {
  if (!confirm('Wil je stoppen met dit spel? Je pion gaat van het bord.')) return;
  sessionStorage.setItem('gz-uitgestapt', kamer);
  kanaal.stuur('verlaat', { id: mijnId });
}

function kies(id) {
  mijnId = id;
  sessionStorage.removeItem('gz-uitgestapt');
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
      try { const nieuw = await snijBij(inp.files[0]); if (nieuw) { foto = nieuw; toonFoto(); } }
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

/** Laat je de foto verschuiven en inzoomen binnen een rondje; geeft een JPEG van 320×320 terug. */
async function snijBij(bestand) {
  const bitmap = await createImageBitmap(bestand, { imageOrientation: 'from-image' });
  const Z = 560;                                   // interne resolutie van het voorbeeld
  const basis = Math.max(Z / bitmap.width, Z / bitmap.height);
  let zoom = 1, x = 0, y = 0;
  const doek = h('canvas', { width: Z, height: Z, class: 'snij-doek' });
  const ctx = doek.getContext('2d');
  const teken = () => {
    const w = bitmap.width * basis * zoom, hh = bitmap.height * basis * zoom;
    const mx = (w - Z) / 2, my = (hh - Z) / 2;
    x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
    ctx.clearRect(0, 0, Z, Z);
    ctx.drawImage(bitmap, Z / 2 - w / 2 + x, Z / 2 - hh / 2 + y, w, hh);
  };
  teken();

  // Slepen met één vinger, knijpen met twee vingers.
  const vingers = new Map();
  let knijpStart = null;
  const schaal = () => Z / doek.getBoundingClientRect().width;
  doek.addEventListener('pointerdown', e => { doek.setPointerCapture(e.pointerId); vingers.set(e.pointerId, [e.clientX, e.clientY]); });
  doek.addEventListener('pointermove', e => {
    const vorig = vingers.get(e.pointerId);
    if (!vorig) return;
    vingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (vingers.size === 1) { x += (e.clientX - vorig[0]) * schaal(); y += (e.clientY - vorig[1]) * schaal(); }
    else if (vingers.size === 2) {
      const [a, b] = [...vingers.values()];
      const afstand = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (knijpStart) zoom = Math.max(1, Math.min(4, knijpStart.zoom * afstand / knijpStart.afstand));
      else knijpStart = { afstand, zoom };
      schuif.value = zoom;
    }
    teken();
  });
  const los = e => { vingers.delete(e.pointerId); if (vingers.size < 2) knijpStart = null; };
  doek.addEventListener('pointerup', los);
  doek.addEventListener('pointercancel', los);
  const schuif = h('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1, class: 'zoom-schuif' });
  schuif.addEventListener('input', () => { zoom = +schuif.value; teken(); });

  return new Promise(resolve => {
    const klaar = gebruik => {
      dlg.remove();
      if (!gebruik) return resolve(null);
      const uit = document.createElement('canvas');
      uit.width = uit.height = 320;
      uit.getContext('2d').drawImage(doek, 0, 0, Z, Z, 0, 0, 320, 320);
      resolve(uit.toDataURL('image/jpeg', 0.82));
    };
    const dlg = h('div', { class: 'dialoog snijden' },
      h('div', { class: 'kaart' },
        h('h2', {}, 'Zet je gezicht in het rondje'),
        h('div', { class: 'snij-kader' }, doek, h('div', { class: 'snij-masker' })),
        h('label', { class: 'zoom-rij' }, '🔍', schuif),
        h('p', { class: 'klein' }, 'Sleep om te verschuiven, knijp of schuif om in te zoomen.'),
        h('button', { class: 'knop groot', onclick: () => klaar(true) }, 'Gebruik deze foto'),
        h('button', { class: 'knop zacht', onclick: () => klaar(false) }, 'Annuleren')));
    document.body.append(dlg);
  });
}

// ---------------------------------------------------------------- verbinding
async function verbind() {
  if (!kamer) { tab = 'profiel'; return render(); }
  kanaal = backend.kanaal(kamer);
  kanaal.op('staat', async nieuw => {
    const vorige = staat;
    staat = nieuw;
    if (staat.spelers.some(s => !profielen.has(s.id))) await laadProfielen().catch(() => {});
    if (!ikInSpel() && !uitgestapt() && staat.spelers.length < 6 && Date.now() - laatsteMeedoen > 3000) {
      laatsteMeedoen = Date.now();
      kanaal.stuur('meedoen', { id: mijnId });
    }
    if (verzonden && (staat.bezig || aanBeurt()?.id !== mijnId)) verzonden = 0;
    const wasAlMijnBeurt = vorige?.fase === 'spel' && !vorige.bezig && vorige.spelers[vorige.beurt]?.id === mijnId;
    if (ikBenAanDeBeurt() && !staat.bezig && !wasAlMijnBeurt) navigator.vibrate?.([80, 60, 80]);
    render();
  });
  kanaal.op('statsBijgewerkt', async () => { await laadProfielen(); render(); });
  kanaal.op('gebeurtenis', g => {
    if (g.speler !== mijnId) return;
    navigator.vibrate?.(g.slecht ? [300, 100, 300] : [80, 50, 80, 50, 160]);
    toonToast(g.emoji, g.tekst);
  });
  await kanaal.klaar;
  kanaal.stuur('hallo', {});
  // Blijf het bord groeten tot er antwoord is.
  (async () => { while (!staat) { await wacht(2500); kanaal.stuur('hallo', {}); } })();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { kanaal.stuur('hallo', {}); houdWakker(); }
  });
  render();
}

async function houdWakker() {
  try { await navigator.wakeLock?.request('screen'); } catch {}
}

function toonToast(emoji, tekst) {
  document.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast' }, h('span', { class: 'toast-emoji' }, emoji ?? '✨'), h('span', {}, tekst));
  document.body.append(t);
  setTimeout(() => t.classList.add('weg'), 3200);
  setTimeout(() => t.remove(), 3700);
}

// ---------------------------------------------------------------- reacties
let laatsteReactie = 0;
function reactieBalk() {
  if (!ikInSpel()) return null;
  return h('div', { class: 'reacties' }, REACTIES.map(emoji => h('button', {
    class: 'reactie-knop',
    onclick: e => {
      if (Date.now() - laatsteReactie < 700) return;
      laatsteReactie = Date.now();
      kanaal.stuur('reactie', { id: mijnId, emoji });
      navigator.vibrate?.(20);
      const k = e.currentTarget;
      k.classList.remove('pop'); void k.offsetWidth; k.classList.add('pop');
    } }, emoji)));
}

// ---------------------------------------------------------------- minibord
let mini = null;
function miniBord() {
  if (!mini || mini.modus !== staat.modus) {
    const { element, posities } = tekenBord(bord, staat.modus);
    element.classList.add('mini-bord');
    const laag = h('div', { class: 'mini-pionnen' });
    element.append(laag);
    mini = { element, posities, laag, modus: staat.modus };
  }
  const groepen = {};
  for (const sp of staat.spelers) (groepen[sp.pos] ??= []).push(sp);
  mini.laag.replaceChildren(...staat.spelers.map(sp => {
    const [px, py] = mini.posities[sp.pos] ?? mini.posities[0];
    const groep = groepen[sp.pos], i = groep.indexOf(sp), n = groep.length;
    const hoek = (i / n) * Math.PI * 2, r = n > 1 ? 22 : 0;
    const el = h('div', { class: 'mini-pion' + (sp.id === mijnId ? ' ik' : ''),
      style: { left: (px + Math.cos(hoek) * r) / 16 + '%', top: (py + Math.sin(hoek) * r) / 10 + '%', '--kleur': sp.kleur } },
      avatar(profielen.get(sp.id), sp.kleur));
    return el;
  }));
  return mini.element;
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
          staat.spelers.length < 6 && h('button', { class: 'knop groot', onclick: doeMee }, 'Meedoen')),
    h('div', { class: 'mini-spelers' }, staat.spelers.map(s => h('div', {}, avatar(profielen.get(s.id), s.kleur), h('span', {}, s.naam)))),
    doetMee && figuurKiezer(doetMee),
    doetMee && !bewegingAan && h('button', { class: 'knop zacht', onclick: async () => {
      const ok = await zetBewegingAan();
      if (!ok) alert('Schudden lukt niet op deze telefoon. Je kunt ook gewoon op de knop tikken.');
      render();
    } }, '🪄 Toverstaf (schudden) aanzetten'),
    doetMee && bewegingAan && h('p', { class: 'klein midden-tekst' }, '🪄 Schudden staat aan'),
    doetMee && h('button', { class: 'knop groot', onclick: () => kanaal.stuur('start', { id: mijnId }) }, 'Start het spel! ✨'),
    reactieBalk(),
    h('button', { class: 'knop zacht klein', onclick: () => { sessionStorage.setItem('gz-uitgestapt', kamer); kanaal.stuur('verlaat', { id: mijnId }); kiesProfiel(); } }, 'Ander profiel kiezen')));
}

function renderSpel() {
  const mij = ikInSpel();
  const huidig = (staat.bezig && staat.spelers.find(s => s.id === staat.actief)) || aanBeurt();
  const tegel = mij && (mij.pos === 0 ? bord.start : tegelOp(bord, mij.pos, staat.modus));
  const worp = staat.laatsteWorp;

  let midden;
  if (!mij) {
    midden = h('div', { class: 'kaart midden-kaart' }, h('h1', {}, 'Er is een spel bezig'),
      staat.spelers.length < 6
        ? [h('p', {}, 'Je kunt meteen aanschuiven! Je begint bij de speler die het verst achter ligt.'),
           h('button', { class: 'knop groot', onclick: doeMee }, 'Doe mee! 🎲')]
        : h('p', {}, 'Het spel zit vol (6 spelers). Bij het volgende potje kun je meedoen.'));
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
    staat.log?.[0] && h('p', { class: 'laatste' }, staat.log[0]),
    reactieBalk(),
    mij && miniBord(),
    mij && h('button', { class: 'knop zacht klein', onclick: stop }, '🚪 Stoppen met spelen')));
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
      plek > 0 && !gewonnen && h('p', {}, `Jij bent ${plek}e geworden. Goed gespeeld!`),
      (staat.badges?.[mijnId]?.nieuw ?? []).length > 0 && h('div', { class: 'nieuwe-badges-tel' },
        h('strong', {}, 'Nieuwe badges!'),
        h('div', { class: 'badge-raster' }, staat.badges[mijnId].nieuw.map(id => { const b = badgeVan(id); return b && badgeTegel(b, true, 1); })))),
    reactieBalk(),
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
    h('h2', { class: 'kopje-badges' }, `🎖️ Badges ${Object.keys(p.badges ?? {}).length}/${BADGES.length}`),
    h('div', { class: 'badge-raster' }, BADGES.map(b => badgeTegel(b, !!p.badges?.[b.id], p.badges?.[b.id]?.aantal))),
    !kamer && h('p', { class: 'klein midden-tekst' }, 'Scan de QR-code op het bord om mee te spelen.'),
    !kamer && h('a', { class: 'knop zacht klein', href: 'index.html', style: { textAlign: 'center', textDecoration: 'none' } }, '🏠 Startpagina'),
    h('button', { class: 'knop zacht klein', onclick: () => { if (kanaal) { sessionStorage.setItem('gz-uitgestapt', kamer); kanaal.stuur('verlaat', { id: mijnId }); } kiesProfiel(); } }, 'Wissel van speler')));
}

/** Kies je speelfiguur voor het 3D-bord. */
function figuurKiezer(mij) {
  return h('div', { class: 'figuur-kiezer' },
    h('strong', {}, 'Kies je figuur (3D-bord)'),
    h('div', { class: 'figuren' }, FIGUREN.map(([id, emoji, naam]) => h('button', {
      class: 'figuur-knop' + (mij.figuur === id ? ' gekozen' : ''),
      onclick: () => { kanaal.stuur('figuur', { id: mijnId, figuur: id }); navigator.vibrate?.(30); mij.figuur = id; render(); } },
      h('span', { class: 'figuur-emoji' }, emoji), h('span', {}, naam)))));
}

function badgeTegel(b, verdiend, aantal) {
  return h('div', { class: 'badge' + (verdiend ? ' verdiend' : ''), title: b.uitleg },
    h('span', { class: 'badge-emoji' }, verdiend ? b.emoji : '❔'),
    h('strong', {}, b.naam),
    h('span', { class: 'klein' }, b.uitleg),
    verdiend && aantal > 1 && h('span', { class: 'badge-aantal' }, `${aantal}×`));
}

(async function start() {
  try {
    backend = await maakBackend();
    bord = laadBord(await (await fetch('borden/disney.json')).json());
  } catch (e) {
    return scherm(h('div', { class: 'midden kaart' }, h('h1', {}, '😿 Oeps'), h('p', {}, 'Het spel kon niet laden.'), h('p', { class: 'klein' }, String(e && e.message))));
  }
  window.__gzGestart = true;
  opstarten();
})();
