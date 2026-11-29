// Het centrale speelbord (TV / tablet). Dit scherm is de spelleider:
// het gooit de dobbelstenen, past de regels toe en stuurt de stand naar de telefoons.
import './polyfills.js';
import { maakBackend } from './backend.js';
import { MODI, MAX_SPELERS, KLEUREN, laadBord, tegelOp, nieuweSpeler, startSpel, speelBeurt,
         gooiDobbelstenen, eindstand, schatDuur } from './regels.js';
import { $, h, avatar, dobbelsteen, geluid, wacht, REACTIES, lichteModus, zetLichteModus } from './gedeeld.js';
import { tekenBord } from './bordtekening.js';
import { maakEffecten } from './effecten.js';
import { maakCamera } from './camera.js';
import { verdiendeBadges, badgeVan, BADGES } from './badges.js';
import qrcode from 'qrcode-generator';

const app = $('#app');

let backend, bord;   // worden geladen in start() onderaan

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
const IS_3D = typeof window.__gzMaakWeergave === 'function';
let view = null;     // de 3D-weergave (alleen op bord3d.html)
const cameraKeuze = () => staat.camera ?? (lichteModus() && !IS_3D ? 'vast' : 'mee');

function nieuweStaat() {
  return { fase: 'lobby', modus: 'normaal', bordId: 'disney', spelers: [], beurt: 0, ronde: 1, log: [], winnaar: null };
}
function maakKamercode() {
  const t = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), b => t[b % t.length]).join('');
}
function bewaar() { localStorage.setItem('gz-staat', JSON.stringify(staat)); }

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
    if (p) voegSpelerToe(p);
    stuurStaat();
  });
  kanaal.op('verlaat', ({ id }) => verwijderSpeler(id));
  kanaal.op('figuur', ({ id, figuur }) => {
    if (!/^[a-z]{2,20}$/.test(figuur ?? '')) return;
    const keuzes = JSON.parse(localStorage.getItem('gz-figuren') ?? '{}');
    keuzes[id] = figuur;
    localStorage.setItem('gz-figuren', JSON.stringify(keuzes));
    const sp = staat.spelers.find(s => s.id === id);
    if (sp) { sp.figuur = figuur; bewaar(); if (!bezig) render(); else plaatsPionnen(); stuurStaat(); }
  });
  kanaal.op('profiel', async () => { await laadProfielen(); syncNamen(); render(); stuurStaat(); });
  kanaal.op('gooi', ({ id }) => {
    if (staat.fase === 'spel' && !bezig && staat.spelers[staat.beurt]?.id === id) doeBeurt();
  });
  const laatsteReactie = {};
  kanaal.op('reactie', ({ id, emoji }) => {
    if (!REACTIES.includes(emoji) || !staat.spelers.some(s => s.id === id)) return;
    const nu = Date.now();
    if (nu - (laatsteReactie[id] ?? 0) < 600) return;
    laatsteReactie[id] = nu;
    toonReactie(id, emoji);
  });
  kanaal.op('start', () => { if (staat.fase === 'lobby' && staat.spelers.length) beginSpel(); });
  kanaal.op('opnieuw', () => { if (staat.fase === 'einde') naarLobby(true); });
  await kanaal.klaar;
  vraagWakeLock();
  render();
  stuurStaat();
}

function toonReactie(id, emoji) {
  const speler = staat.spelers.find(s => s.id === id);
  if (staat.fase !== 'lobby' && fx) {
    if (fx.reactie) return fx.reactie(id, emoji);
    const [x, y] = fx.pos(id);
    fx.deeltje(emoji, [x + (Math.random() * 3 - 1.5), y - 3], 'reactie', 2600);
    return;
  }
  // In de lobby: laat de reactie boven de speler opstijgen.
  const doel = [...document.querySelectorAll('.lobby-speler')].find(el => el.dataset.id === id);
  if (!doel) return;
  const r = doel.getBoundingClientRect();
  const el = h('div', { class: 'reactie-los', style: { left: r.left + r.width / 2 + 'px', top: r.top + 20 + 'px' } }, emoji);
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
  void speler;
}

/** Speler toevoegen, ook midden in een spel (begint dan bij de speler die het verst achter ligt). */
function voegSpelerToe(p) {
  if (staat.spelers.some(s => s.id === p.id) || staat.spelers.length >= MAX_SPELERS) return false;
  const sp = nieuweSpeler(p, staat.spelers.length);
  const gekozen = JSON.parse(localStorage.getItem('gz-figuren') ?? '{}')[p.id];
  const FIG = ['robot', 'panda', 'hondje', 'alpaca', 'kikker', 'mannetje', 'gans', 'teddy'];
  sp.figuur = gekozen ?? FIG.find(f => !staat.spelers.some(s => s.figuur === f)) ?? FIG[staat.spelers.length % FIG.length];
  const bezet = new Set(staat.spelers.map(s => s.kleur));
  sp.kleur = KLEUREN.find(k => !bezet.has(k)) ?? sp.kleur;
  if (staat.fase === 'spel') {
    sp.pos = staat.spelers.length ? Math.min(...staat.spelers.map(s => s.pos)) : 0;
    weergave[sp.id] = sp.pos;
    logRegel(`${sp.naam} doet mee! ${sp.pos ? `Begint op vak ${sp.pos}.` : ''}`);
    toonBanner('👋', `${sp.naam} doet mee!`, sp.pos ? `Je begint op vak ${sp.pos}, net als de laatste speler.` : 'Je begint bij de start.', 2200, 'klein-banner');
  }
  staat.spelers.push(sp);
  geluid.plop();
  bewaar();
  if (bezig) { renderZijbalk(); plaatsPionnen(); } else render();
  stuurStaat();
  return true;
}

/** Speler weghalen, op elk moment. Tijdens een animatie wachten we tot de beurt klaar is. */
const teVerwijderen = new Set();
function verwijderSpeler(id) {
  if (bezig) { teVerwijderen.add(id); return; }
  const i = staat.spelers.findIndex(s => s.id === id);
  if (i < 0) return;
  const [weg] = staat.spelers.splice(i, 1);
  if (staat.fase === 'spel') {
    logRegel(`${weg.naam} is gestopt.`);
    if (!staat.spelers.length) { naarLobby(true); return; }
    if (i < staat.beurt) staat.beurt--;
    if (staat.beurt >= staat.spelers.length) { staat.beurt = 0; staat.ronde++; }
  }
  bewaar(); render(); stuurStaat();
}

/** Eenvoudig keuzevenster (werkt ook met de afstandsbediening van de tv). */
function vraag(titel, tekst, knoppen) {
  const sluit = () => dlg.remove();
  const dlg = h('div', { class: 'dialoog', onclick: e => e.target === dlg && sluit() },
    h('div', { class: 'kaart vraag' },
      h('h2', {}, titel), tekst && h('p', {}, tekst),
      knoppen.map(([label, actie, klasse]) => h('button', { class: 'knop ' + (klasse ?? 'zacht'), onclick: () => { sluit(); actie?.(); } }, label))));
  document.body.append(dlg);
  dlg.querySelector('button')?.focus();
}

function spelBeeindigen() {
  vraag('Spel beëindigen?', 'Dit potje telt dan niet mee voor de statistieken.', [
    ['🔄 Nieuw potje, zelfde spelers', () => naarLobby(true), 'groot'],
    ['👥 Terug naar de lobby, nieuwe spelers', () => naarLobby(false)],
    ['▶️ Toch doorspelen', null],
  ]);
}

// ---------- volledig scherm ----------
const kanVolledig = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)
  && !matchMedia('(display-mode: fullscreen)').matches;
const isVolledig = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
async function wisselVolledig() {
  try {
    if (isVolledig()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else {
      const el = document.documentElement;
      await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen());
      try { await screen.orientation?.lock?.('landscape'); } catch {}
    }
  } catch (e) { console.warn('Volledig scherm lukt niet', e); }
}
const volledigKnop = (klasse = 'knop zacht klein') => kanVolledig() &&
  h('button', { class: klasse + ' volledig-knop', title: 'Volledig scherm', onclick: wisselVolledig }, isVolledig() ? '🗗' : '⛶');
document.addEventListener('fullscreenchange', () => { document.querySelectorAll('.volledig-knop').forEach(b => (b.textContent = isVolledig() ? '🗗' : '⛶')); });

function syncNamen() {
  for (const s of staat.spelers) { const p = profielen.get(s.id); if (p) s.naam = p.naam; }
  bewaar();
}

function stuurStaat() {
  if (!kanaal) return;
  const { fase, modus, spelers, beurt, ronde, laatsteWorp, log, winnaar } = staat;
  kanaal.stuur('staat', { fase, modus, beurt, ronde, laatsteWorp, log: log.slice(0, 4), winnaar, bezig, actief: actieveSpeler()?.id,
    bord: bord.naam, eind: bord.eind, badges: staat.badges ?? null,
    spelers: spelers.map(({ id, naam, kleur, pos, overslaan, vast, stats, figuur }) => ({ id, naam, kleur, pos, overslaan, vast, stats, figuur })) });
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
  if (view) { view.stop(); view = null; fx = null; cam = null; }
  app.dataset.scherm = 'lobby';
  const spelers = staat.spelers;
  app.replaceChildren(h('div', { class: 'lobby' },
    h('header', { class: 'lobby-kop' },
      h('div', { class: 'logo' }, '🏰'),
      h('div', {}, h('h1', {}, bord.naam), h('p', {}, bord.ondertitel)),
      h('a', { class: 'knop zacht wissel-knop', href: 'index.html', title: 'Naar de startpagina' }, '🏠'),
      volledigKnop('knop zacht wissel-knop'),
      h('a', { class: 'knop zacht wissel-knop', href: IS_3D ? 'bord.html' : 'bord3d.html',
        title: IS_3D ? 'Lichte 2D-versie, voor trage schermen' : 'Bord in 3D (voor tablet, laptop of pc)' }, IS_3D ? '⚡ 2D-bord' : '🧊 3D-bord'),
      h('button', { class: 'knop zacht eregalerij-knop', onclick: toonEregalerij }, '🏆 Eregalerij')),

    h('section', { class: 'kaart qr-kaart' },
      qrSvg(speelUrl()),
      h('h2', {}, 'Scan om mee te doen'),
      h('p', { class: 'klein' }, 'Open de camera van je telefoon en richt hem op de code.'),
      backend.soort === 'lokaal' && h('a', { class: 'klein link', href: speelUrl(), target: '_blank' }, 'Testmodus: open een telefoon-tabblad ↗')),

    h('section', { class: 'kaart spelers-kaart' },
      h('h2', {}, `Spelers `, h('span', { class: 'teller' }, `${spelers.length}/${MAX_SPELERS}`)),
      spelers.length
        ? h('div', { class: 'lobby-spelers' }, spelers.map(s => h('div', { class: 'lobby-speler', 'data-id': s.id },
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
      h('div', { class: 'camera-keuze' }, h('span', {}, '🎥 Camera'),
        [['mee', 'Beweegt mee'], ['vast', 'Vast']].map(([id, label]) => h('button', {
          class: 'keuze-knop' + (cameraKeuze() === id ? ' gekozen' : ''),
          onclick: () => { staat.camera = id; bewaar(); render(); } }, label))),
      !IS_3D && h('div', { class: 'camera-keuze' }, h('span', {}, '⚡ Lichte modus'),
        [[true, 'Aan'], [false, 'Uit']].map(([aan, label]) => h('button', {
          class: 'keuze-knop' + (lichteModus() === aan ? ' gekozen' : ''),
          onclick: () => { zetLichteModus(aan); delete app.dataset.scherm; render(); } }, label)),
        h('span', { class: 'klein' }, 'voor trage tv-browsers')),
      h('button', { class: 'knop groot start', disabled: !spelers.length, onclick: beginSpel },
        spelers.length ? 'Start het spel! ✨' : 'Wachten op spelers…'))));
}

async function toonEregalerij() {
  await laadProfielen().catch(() => {});
  const spellen = await backend.spellen(sleutel).catch(() => []);
  const lijst = [...profielen.values()].filter(p => p.gespeeld > 0);
  const sluit = () => dlg.remove();
  const rij = (p, waarde, sub) => h('li', {}, avatar(p, '#b388ff', 's'), h('span', { class: 'naam' }, p.naam),
    sub && h('span', { class: 'klein' }, sub), h('strong', {}, waarde));

  const ranglijst = [...lijst].sort((a, b) => b.gewonnen - a.gewonnen || (b.gewonnen / b.gespeeld) - (a.gewonnen / a.gespeeld)).slice(0, 8);
  const record = (titel, emoji, sorteer, waarde, filter = () => true) => {
    const p = [...lijst].filter(filter).sort(sorteer)[0];
    return h('div', { class: 'record' }, h('span', { class: 'record-emoji' }, emoji),
      h('div', {}, h('span', { class: 'klein' }, titel),
        p ? h('div', { class: 'record-wie' }, avatar(p, '#b388ff', 's'), h('strong', {}, p.naam), h('span', {}, waarde(p))) : h('span', {}, '–')));
  };

  // Onderlinge scores: wie eindigde hoger in potjes die je samen speelde?
  const plek = (sp, id) => {
    const stand = [...sp.spelers].sort((a, b) => (b.id === sp.winnaar) - (a.id === sp.winnaar) || (b.pos ?? 0) - (a.pos ?? 0));
    return stand.findIndex(x => x.id === id);
  };
  const focus = (staat.spelers.length >= 2 ? staat.spelers.map(s => s.id) : ranglijst.map(p => p.id)).slice(0, 6);
  const paren = [];
  for (let i = 0; i < focus.length; i++) for (let j = i + 1; j < focus.length; j++) {
    const [a, b] = [focus[i], focus[j]];
    let wa = 0, wb = 0;
    for (const sp of spellen) {
      if (!sp.spelers?.some(x => x.id === a) || !sp.spelers.some(x => x.id === b)) continue;
      plek(sp, a) < plek(sp, b) ? wa++ : wb++;
    }
    if (wa + wb) paren.push({ a, b, wa, wb });
  }
  paren.sort((x, y) => (y.wa + y.wb) - (x.wa + x.wb));

  const dlg = h('div', { class: 'dialoog eregalerij', onclick: e => e.target === dlg && sluit() },
    h('div', { class: 'kaart' },
      h('header', { class: 'rij-tussen' }, h('h2', {}, '🏆 Eregalerij'), h('button', { class: 'knop zacht klein', onclick: sluit }, 'Sluiten')),
      lijst.length === 0 ? h('p', {}, 'Nog geen potjes gespeeld. Speel er eentje en kom terug!') : h('div', { class: 'eregalerij-raster' },
        h('section', {}, h('h3', {}, 'Meeste overwinningen'),
          h('ol', { class: 'ranglijst' }, ranglijst.map(p => rij(p, `${p.gewonnen} 🏆`, `${p.gespeeld} gespeeld · ${Math.round(p.gewonnen / p.gespeeld * 100)}%`)))),
        h('section', {}, h('h3', {}, 'Records'),
          h('div', { class: 'records' },
            record('Snelste overwinning', '⚡', (a, b) => (a.snelste_winst ?? 999) - (b.snelste_winst ?? 999), p => `${p.snelste_winst} worpen`, p => p.snelste_winst != null),
            record('Meeste keer zes', '🎯', (a, b) => b.max_worpen - a.max_worpen, p => `${p.max_worpen}×`, p => p.max_worpen > 0),
            record('Grootste Dumbo-vlieger', '🐘', (a, b) => b.ganzen - a.ganzen, p => `${p.ganzen}×`, p => p.ganzen > 0),
            record('Meeste badges', '🎖️', (a, b) => Object.keys(b.badges ?? {}).length - Object.keys(a.badges ?? {}).length, p => `${Object.keys(p.badges ?? {}).length} van ${BADGES.length}`, p => Object.keys(p.badges ?? {}).length > 0),
            record('Grootste pechvogel', '🍎', (a, b) => b.keer_dood - a.keer_dood, p => `${p.keer_dood}× giftige appel`, p => p.keer_dood > 0))),
        h('section', {}, h('h3', {}, 'Onderling'),
          paren.length ? h('ul', { class: 'onderling' }, paren.slice(0, 8).map(({ a, b, wa, wb }) => h('li', {},
            avatar(profielen.get(a), '#ff5d8f', 's'), h('span', {}, profielen.get(a)?.naam),
            h('strong', { class: 'score' }, `${wa} – ${wb}`),
            h('span', {}, profielen.get(b)?.naam), avatar(profielen.get(b), '#4cc9f0', 's'))))
          : h('p', { class: 'klein' }, 'Speel samen een paar potjes, dan verschijnen hier de onderlinge scores.')))));
  document.body.append(dlg);
}

function kiesGast() {
  const beschikbaar = [...profielen.values()].filter(p => !staat.spelers.some(s => s.id === p.id));
  const naam = h('input', { placeholder: 'Naam', maxlength: 24 });
  const sluit = () => dlg.remove();
  const voegToe = p => { voegSpelerToe(p); sluit(); };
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
  delete staat.badges;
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
let posities = [];   // vak -> [x, y] in viewBox-eenheden
let fx = null;       // animaties voor speciale tegels
let cam = null;      // camera die meebeweegt tijdens een beurt
function bouwBord() {
  if (IS_3D) {
    view?.stop();
    view = window.__gzMaakWeergave({ bord, modus: staat.modus, profielVan: id => profielen.get(id) });
    posities = view.posities;
    fx = view.fx;
    return view.element;
  }
  const { element, posities: p } = tekenBord(bord, staat.modus, { licht: lichteModus() });
  posities = p;
  element.append(h('div', { class: 'pionnen' }));
  fx = maakEffecten(element, id => $(`.pion[data-id="${id}"]`, app));
  return element;
}

function renderSpel() {
  if (app.dataset.scherm !== 'spel' || app.dataset.modus !== staat.modus) {
    app.dataset.scherm = 'spel';
    app.dataset.modus = staat.modus;
    const wrap = h('div', { class: 'bord-wrap' }, bouwBord());
    app.replaceChildren(h('div', { class: 'spel' }, wrap, h('aside', { class: 'zijbalk' })));
    cam = view ? view.cam : maakCamera(wrap, $('.bord', wrap), vak => posities[vak] ?? posities[0]);
    cam.aan = cameraKeuze() === 'mee';
    for (const s of staat.spelers) weergave[s.id] ??= s.pos;
  }
  if (!bezig) for (const s of staat.spelers) weergave[s.id] = s.pos;
  pasBordAan();
  plaatsPionnen();
  renderZijbalk();
}

/** Bord zo groot mogelijk maken met de juiste verhouding (werkt ook in oude tv-browsers). */
function pasBordAan() {
  if (view) return view.pasAan();
  const wrap = $('.bord-wrap', app), el = $('.bord', app);
  if (!wrap || !el) return;
  const r = wrap.getBoundingClientRect();
  const w = Math.min(r.width, r.height * 1.6);
  el.style.width = w + 'px';
  el.style.height = w / 1.6 + 'px';
}
window.addEventListener('resize', () => { pasBordAan(); cam?.herstel(); });

function plaatsPionnen() {
  if (view) return view.plaatsPionnen({ spelers: staat.spelers, weergave, actief: staat.fase === 'spel' ? actieveSpeler()?.id : null,
    bezig, animatieSpeler: animatieSpeler?.id });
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
    const [px, py] = posities[vak] ?? posities[0];
    const hoek = (i / n) * Math.PI * 2 - Math.PI / 2;
    const afstand = n > 1 ? 26 : 0;
    const x = (px + Math.cos(hoek) * afstand) / 1600 * 100;
    const y = (py + Math.sin(hoek) * afstand) / 1000 * 100;
    el.style.left = x + '%';
    el.style.top = y + '%';
    el.style.setProperty('--schaal', n > 1 ? 0.7 : 1);
    el.classList.toggle('aan-beurt', s.id === aanBeurt && staat.fase === 'spel');
    el.style.zIndex = s.id === aanBeurt ? 5 : 2;
    if (!bezig || s.id !== animatieSpeler?.id) {
      el.classList.toggle('opgesloten', s.vast > 0);
      el.classList.toggle('thee', s.overslaan > 0);
    }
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
    h('div', { class: 'zij-knoppen' },
      volledigKnop(),
      h('button', { class: 'knop zacht klein', onclick: () => { geluid.aan = !geluid.aan; renderZijbalk(); } }, geluid.aan ? '🔊' : '🔇'),
      h('button', { class: 'knop zacht klein', onclick: () => {
        staat.camera = cameraKeuze() === 'vast' ? 'mee' : 'vast'; bewaar();
        if (cam) cam.aan = staat.camera === 'mee';
        renderZijbalk(); } }, cameraKeuze() === 'vast' ? '📌' : '🎥'),
      h('button', { class: 'knop zacht klein', title: 'Spel beëindigen (Esc)', onclick: spelBeeindigen }, '⏹ Stoppen')),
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
      h('span', { class: 'pos' }, s.pos),
      h('button', { class: 'weg-klein', title: `${s.naam} laten stoppen`,
        onclick: () => vraag(`${s.naam} laten stoppen?`, null, [[`Ja, ${s.naam} stopt`, () => verwijderSpeler(s.id), 'groot'], ['Nee', null]]) }, '×')))),
    staat.fase === 'spel' && h('div', { class: 'meedoen-klein' },
      qrSvg(speelUrl()),
      h('div', {}, h('strong', {}, 'Meedoen?'), h('span', { class: 'klein' }, 'Scan de code, ook midden in het spel.'),
        staat.spelers.length < MAX_SPELERS && h('button', { class: 'knop zacht klein', onclick: kiesGast }, '＋ Speler zonder telefoon'))),
    h('ol', { class: 'log' }, staat.log.slice(0, 5).map(r => h('li', {}, r)))
].filter(Boolean));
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
        h('span', { class: 'klein' }, `vak ${s.pos} · ${s.stats.ganzen}× Dumbo · ${s.stats.maxWorpen}× zes`),
        (staat.badges?.[s.id]?.nieuw ?? []).length > 0 && h('div', { class: 'nieuwe-badges' },
          staat.badges[s.id].nieuw.map(id => { const b = badgeVan(id); return b && h('span', { class: 'badge-chip', title: b.uitleg }, `${b.emoji} ${b.naam}`); }))))),
      h('p', { class: 'klein opslag' }, staat.opgeslagen ? '✔ Statistieken opgeslagen' : 'Statistieken opslaan…'),
      h('div', { class: 'rij' },
        h('button', { class: 'knop groot', onclick: () => naarLobby(true) }, 'Nog een potje!'),
        h('button', { class: 'knop zacht', onclick: () => naarLobby(false) }, 'Nieuwe spelers')))));
}

// ---------------------------------------------------------------- een beurt
async function doeBeurt(geforceerd) {
  if (bezig || staat.fase !== 'spel') return;
  bezig = true;
  geluid.ontgrendel();
  animatieSpeler = staat.spelers[staat.beurt];
  const ogen = geforceerd ?? gooiDobbelstenen(MODI[staat.modus].dobbelstenen);
  const posVoor = Object.fromEntries(staat.spelers.map(s => [s.id, s.pos]));
  const gebeurtenissen = speelBeurt(staat, bord, ogen);
  bewaar();
  Object.assign(weergave, posVoor);
  renderZijbalk();
  stuurStaat();
  try {
    await cam?.naar(weergave[animatieSpeler.id], 'volg', 900);
    await speelAf(gebeurtenissen);
    await wacht(250);
  }
  finally {
    cam?.overzicht(1000);
    bezig = false;
    animatieSpeler = null;
    for (const id of teVerwijderen) verwijderSpeler(id);
    teVerwijderen.clear();
    for (const s of staat.spelers) weergave[s.id] = s.pos;
    render();
    stuurStaat();
  }
  if (staat.fase === 'einde') slaResultaatOp();
}

const naamVan = id => staat.spelers.find(s => s.id === id)?.naam ?? '';
function logRegel(tekst) { staat.log.unshift(tekst); staat.log.length = Math.min(staat.log.length, 12); bewaar(); }

async function speelAf(lijst) {
  let stijl = null;   // hoe de volgende beweging eruitziet (race, vlieg, terug…)
  const zet = (id, vak) => { weergave[id] = vak; plaatsPionnen(); };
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
        if (stijl === 'race') cam?.snelheid(true);
        await fx.loop(e.speler, e.pad, stijl, vak => { zet(e.speler, vak); cam?.volgStap(vak, stijl); });
        cam?.snelheid(false);
        cam?.volgStap(weergave[e.speler], null);
        stijl = null;
        break;
      case 'spring':
        if (e.klein) { await fx.spring(e.speler, () => zet(e.speler, e.naar), 'klein'); break; }
        {
          const soort = stijl ?? 'vlucht';
          if (soort === 'dood') {
            await fx.spring(e.speler, () => { zet(e.speler, e.naar); cam?.naar(e.naar, 'volg', 0); }, 'dood');
            cam?.donker(false);
          } else if (soort === 'doolhof') {
            cam?.naar(weergave[e.speler], { zoom: 2.2, kantel: 30, draai: -14 }, 500);
            await fx.spring(e.speler, () => { zet(e.speler, e.naar); cam?.naar(e.naar, { zoom: 2.3, kantel: 34, draai: 10 }, 1100, 'ease-in-out'); }, 'doolhof');
            await cam?.naar(e.naar, 'volg', 500);
          } else {
            await cam?.naar(weergave[e.speler], 'wijd', 500);
            await fx.spring(e.speler, () => { zet(e.speler, e.naar); cam?.naar(e.naar, 'wijd', 1200, 'cubic-bezier(.45,0,.55,1)'); }, soort);
            await cam?.naar(e.naar, 'volg', 600);
          }
        }
        stijl = null;
        break;
      case 'ruil':
        kanaal?.stuur('gebeurtenis', { speler: e.b, emoji: '👽', tekst: `Stitch ruilt jou met ${naamVan(e.a)}!`, slecht: true });
        await cam?.overzicht(600);
        await fx.ruil(e.a, e.b, () => { weergave[e.a] = e.posA; weergave[e.b] = e.posB; plaatsPionnen(); });
        await cam?.naar(e.posA, 'volg', 700);
        stijl = null;
        break;
      case 'effect':
        await wachtOpBanner();
        kanaal?.stuur('gebeurtenis', { speler: e.speler, emoji: e.emoji, tekst: e.tekst, slecht: e.slecht });
        logRegel(e.tekst);
        lichtOp(weergave[e.speler]);
        toonBanner(e.emoji, e.naam, e.tekst, 2800, '', e.afbeelding);
        stijl = stijlVoor(e);
        await wacht(450);
        if (e.type === 'terug') cam?.schud();
        if (e.type === 'spring' && e.dood) { cam?.naar(e.vak, 'dichtbij', 700); cam?.donker(true); }
        if (['herberg', 'vast', 'nogmaals'].includes(e.type)) cam?.naar(e.vak, 'dichtbij', 900);
        if (e.type === 'vooruit') cam?.naar(e.vak, 'race', 500);
        await fx.landing(e);
        await wacht(['herberg', 'vast', 'nogmaals'].includes(e.type) ? 1700 : 350);
        break;
      case 'kaart':
        kanaal?.stuur('gebeurtenis', { speler: e.speler, emoji: e.emoji, tekst: e.tekst });
        logRegel(e.tekst);
        await wachtOpBanner();
        await toonKaart(e);
        toonBanner(e.emoji, 'Toverkaart', e.tekst, 2600, 'kaart-banner', e.afbeelding);
        fx.regen('✨', fx.pos(e.speler), 8);
        stijl = 'magie';
        await wacht(700);
        break;
      case 'melding':
        await wachtOpBanner();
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
        cam?.naar(bord.eind, { zoom: 1.7, kantel: 22 }, 1200);
        fx.regen('🎆', fx.pos(e.speler), 12, 'spat', 12);
        await toonBanner('🏰', 'Gewonnen!', e.tekst, 2400, 'groot-banner');
        break;
    }
  }
}

function stijlVoor(e) {
  switch (e.type) {
    case 'gans': return 'vlieg';
    case 'vooruit': return 'race';
    case 'terug': return 'terug';
    case 'spring': return e.dood ? 'dood' : (e.naar ?? 99) < (e.vak ?? 0) ? 'doolhof' : 'tapijt';
    default: return null;
  }
}

function lichtOp(vak) {
  if (view) return view.lichtOp(vak);
  const el = $(`.tegel[data-vak="${vak}"]`, app);
  if (!el) return;
  el.classList.remove('licht-op'); void el.getBBox(); el.classList.add('licht-op');
}

let bannerNr = 0, bannerSinds = 0;
const MIN_BANNER = 1800;   // een melding blijft minstens zo lang staan voordat de volgende komt
async function wachtOpBanner() {
  const b = $('#banner');
  if (!b || b.hidden) return;
  const rest = MIN_BANNER - (Date.now() - bannerSinds);
  if (rest > 0) await wacht(rest);
}

/** Grote toverkaart die midden in beeld verschijnt, omdraait en daarna wegvliegt. */
async function toonKaart(e) {
  const speler = staat.spelers.find(s => s.id === e.speler);
  const voorkant = h('div', { class: 'tk-kant tk-voor' },
    h('div', { class: 'tk-plaatje' }, e.emoji ?? '✨'),
    h('h2', {}, 'Toverkaart'),
    h('p', {}, e.tekst));
  if (e.afbeelding) {
    const img = h('img', { src: e.afbeelding, alt: '' });
    img.onload = () => $('.tk-plaatje', voorkant)?.replaceChildren(img);
  }
  const achterkant = h('div', { class: 'tk-kant tk-achter' },
    h('div', { class: 'tk-fee' }, h('img', { src: 'plaatjes/disney/tinkelbel.webp', alt: '', onerror: ev => ev.target.replaceWith('🧚') })),
    h('strong', {}, '✨ Toverkaart ✨'),
    speler && h('div', { class: 'tk-voor-wie' }, avatar(profielen.get(speler.id), speler.kleur, 's'), h('span', {}, `voor ${speler.naam}`)));
  const kaart = h('div', { class: 'tk-kaart' }, achterkant, voorkant);
  const laag = h('div', { class: 'toverkaart' }, h('div', { class: 'tk-glans' }), kaart);
  document.body.append(laag);
  geluid.woesj();
  await wacht(700);                                   // kaart verschijnt
  kaart.classList.add('tk-trillen');
  geluid.bubbels();
  await wacht(900);                                   // gloeit en trilt
  kaart.classList.remove('tk-trillen');
  kaart.classList.add('tk-om');
  geluid.toverij();
  await wacht(800);                                   // draait om
  laag.classList.add('tk-sterren');
  await wacht(2600);                                  // even lezen
  laag.classList.add('tk-weg');
  await wacht(550);
  laag.remove();
}

async function toonBanner(emoji, titel, tekst, duur, extraKlasse = '', afbeelding = null) {
  const nr = ++bannerNr;
  bannerSinds = Date.now();
  const b = $('#banner');
  b.hidden = true;
  void b.offsetWidth;
  b.className = 'banner ' + extraKlasse;
  const beeld = h('div', { class: 'banner-emoji' }, emoji);
  if (afbeelding) {
    const img = h('img', { class: 'banner-plaatje', src: afbeelding, alt: '' });
    img.onload = () => beeld.replaceChildren(img);
  }
  b.replaceChildren(beeld, titel && h('h2', {}, titel), h('p', {}, tekst));
  b.hidden = false;
  await wacht(duur);
  if (nr === bannerNr) b.hidden = true;
}

async function slaResultaatOp() {
  if (staat.opgeslagen) return;
  if (!staat.badges) {
    staat.badges = {};
    for (const s of staat.spelers) staat.badges[s.id] = verdiendeBadges(s, s.id === staat.winnaar, profielen.get(s.id), staat.modus);
    bewaar();
    stuurStaat();
    if (staat.fase === 'einde') renderEinde();
  }
  const spel = {
    id: staat.spelId, bord: bord.id, modus: staat.modus, gestart: staat.gestart, winnaar: staat.winnaar,
    spelers: staat.spelers.map(({ id, naam, pos, stats }) => ({ id, naam, pos, stats, badges: staat.badges[id]?.verdiend ?? [] })),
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
  if ((e.key === 'Escape' || e.key === 'Esc') && staat.fase === 'spel' && !document.querySelector('.dialoog')) { e.preventDefault(); spelBeeindigen(); return; }
  if (e.code === 'Space' && staat.fase === 'spel' && e.target === document.body) { e.preventDefault(); doeBeurt(); }
});

// Een spel dat al bezig was na herladen gewoon weer tonen.
if (staat.fase !== 'lobby') staat.spelers.forEach(s => (weergave[s.id] = s.pos));
if (staat.fase === 'spel') delete staat.opgeslagen;
if (staat.fase === 'einde' && !staat.opgeslagen) setTimeout(slaResultaatOp, 1000);

(async function start() {
  try {
    backend = await maakBackend();
    bord = laadBord(await (await fetch('borden/disney.json')).json());
  } catch (e) { return toonFout('Het spel kon niet laden.', e); }
  // Testhulp (alleen in de lokale testmodus): gzTest.zet(speler, vak) en gzTest.gooi([3]).
  if (backend.soort === 'lokaal') window.gzTest = {
    zet(i, vak) { staat.spelers[i].pos = vak; weergave[staat.spelers[i].id] = vak; staat.beurt = i; bewaar(); render(); },
    gooi: ogen => doeBeurt(ogen),
  };
  document.body.classList.toggle('licht', lichteModus() && !IS_3D);
  document.body.classList.toggle('is-3d', IS_3D);
  {   // spelers uit een eerder bewaard spel een figuur geven
    const keuzes = JSON.parse(localStorage.getItem('gz-figuren') ?? '{}');
    const FIG = ['robot', 'panda', 'hondje', 'alpaca', 'kikker', 'mannetje', 'gans', 'teddy'];
    staat.spelers.forEach((sp, i) => { sp.figuur ??= keuzes[sp.id] ?? FIG[i % FIG.length]; });
  }
  window.__gzGestart = true;
  opstarten();
})();
