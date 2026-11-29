// Spelregels van ganzenbord. Pure logica: muteert de spelstaat en geeft een
// lijst gebeurtenissen terug die het bord daarna één voor één animeert.

export const MODI = {
  kort:    { id: 'kort',    naam: 'Kort',    dobbelstenen: 2, kaarten: false, duur: '± 10 min', minuten: [7, 9, 11], uitleg: '2 dobbelstenen, snel klaar' },
  normaal: { id: 'normaal', naam: 'Normaal', dobbelstenen: 1, kaarten: false, duur: '± 15 min', minuten: [10, 14, 18], uitleg: '1 dobbelsteen, makkelijk tellen' },
  lang:    { id: 'lang',    naam: 'Lang',    dobbelstenen: 1, kaarten: true,  duur: '± 20 min', minuten: [12, 17, 21], uitleg: '1 dobbelsteen + toverkaarten' },
};

/** Geschatte speelduur (uit simulaties) voor n spelers. */
export function schatDuur(modus, n) {
  const [m2, m4, m6] = MODI[modus].minuten;
  const m = n <= 2 ? m2 : n <= 4 ? m2 + (m4 - m2) * (n - 2) / 2 : m4 + (m6 - m4) * (n - 4) / 2;
  return `± ${Math.round(m)} min`;
}

export const KLEUREN = ['#ff5d8f', '#4cc9f0', '#ffd166', '#7ae582', '#b388ff', '#ff9f43'];

export const MAX_SPELERS = 6;

/** Maakt van de JSON-definitie een opzoektabel vak -> tegel (met sjabloon ingevuld). */
export function laadBord(def) {
  const vakken = {};
  for (const v of def.vakken) {
    const sjabloon = def.sjablonen?.[v.type] ?? {};
    vakken[v.vak] = { ...sjabloon, ...v };
  }
  return { ...def, vakken };
}

/** Tegel op een vak, rekening houdend met de modus (kaartvakken zijn alleen actief in 'lang'). */
export function tegelOp(bord, vak, modus) {
  const t = bord.vakken[vak];
  if (!t) return null;
  if (t.type === 'kaart' && !MODI[modus].kaarten) return null;
  return t;
}

export function legeStats() {
  return { worpen: 0, maxWorpen: 0, stappen: 0, ganzen: 0, dood: 0, vast: 0, herberg: 0, geruild: 0, nogmaals: 0, kaarten: 0, achteruit: 0, gered: 0 };
}

export function nieuweSpeler(profiel, index) {
  return {
    id: profiel.id,
    naam: profiel.naam,
    kleur: KLEUREN[index % KLEUREN.length],
    pos: 0,
    overslaan: 0,
    vast: 0,
    stats: legeStats(),
  };
}

export function startSpel(staat) {
  staat.fase = 'spel';
  staat.beurt = 0;
  staat.ronde = 1;
  staat.winnaar = null;
  staat.gestart = Date.now();
  staat.spelId = crypto.randomUUID();
  staat.laatsteWorp = null;
  staat.log = [];
  staat.spelers.forEach((s, i) => {
    s.pos = 0; s.overslaan = 0; s.vast = 0; s.stats = legeStats(); s.kleur = KLEUREN[i % KLEUREN.length];
  });
}

const vul = (tekst, waarden) => tekst.replace(/\{(\w+)\}/g, (_, k) => waarden[k] ?? '');

export function gooiDobbelstenen(aantal) {
  return Array.from({ length: aantal }, () => 1 + Math.floor(Math.random() * 6));
}

/**
 * Speelt één beurt voor de speler die aan de beurt is.
 * @returns {Array} gebeurtenissen voor de animatie
 */
export function speelBeurt(staat, bord, ogen) {
  const ev = [];
  const speler = staat.spelers[staat.beurt];
  const modus = MODI[staat.modus];
  const eind = bord.eind;
  const worp = ogen.reduce((a, b) => a + b, 0);
  const eersteWorp = speler.stats.worpen === 0;

  speler.stats.worpen++;
  if (ogen.every(o => o === 6)) speler.stats.maxWorpen++;
  staat.laatsteWorp = { speler: speler.id, ogen };
  ev.push({ t: 'worp', speler: speler.id, ogen });

  let nogEenKeer = false;

  const loop = (van, stappen) => {
    // Stap voor stap lopen, met terugkaatsen voorbij het eind.
    const pad = [];
    let pos = van, richting = Math.sign(stappen) || 1;
    for (let i = 0; i < Math.abs(stappen); i++) {
      if (pos === eind && richting > 0) richting = -1;
      pos += richting;
      if (pos < 0) { pos = 0; break; }
      pad.push(pos);
    }
    speler.stats.stappen += pad.length;
    if (pad.length) ev.push({ t: 'loop', speler: speler.id, pad });
    return { pos, richting };
  };

  const zegt = (tegel, extra = {}) =>
    ev.push({ t: 'effect', speler: speler.id, emoji: tegel.emoji, naam: tegel.naam, afbeelding: tegel.afbeelding,
              vak: speler.pos, dood: !!tegel.dood, naar: tegel.naar,
              type: tegel.type, slecht: ['terug', 'herberg', 'vast'].includes(tegel.type) || !!tegel.dood || (tegel.naar ?? 99) < speler.pos,
              tekst: vul(tegel.tekst ?? '', { worp, naam: speler.naam, ...tegel, ...extra }) });

  const landOp = (pos, richting, diepte = 0) => {
    speler.pos = pos;
    if (diepte > 8) return;
    const tegel = tegelOp(bord, pos, staat.modus);
    if (!tegel) return;

    switch (tegel.type) {
      case 'gans': {
        speler.stats.ganzen++;
        zegt(tegel);
        const r = loop(pos, richting * worp);
        return landOp(r.pos, r.richting, diepte + 1);
      }
      case 'spring': {
        if (tegel.dood) speler.stats.dood++;
        if (tegel.naar < pos) speler.stats.achteruit++;
        zegt(tegel);
        speler.pos = tegel.naar;
        ev.push({ t: 'spring', speler: speler.id, naar: tegel.naar });
        return;
      }
      case 'vooruit':
      case 'terug': {
        const n = tegel.type === 'terug' ? -tegel.n : tegel.n;
        if (n < 0) speler.stats.achteruit++;
        zegt(tegel);
        const r = loop(pos, n);
        return landOp(r.pos, Math.sign(n), diepte + 1);
      }
      case 'herberg':
        speler.stats.herberg++;
        speler.overslaan = tegel.beurten ?? 1;
        return zegt(tegel);
      case 'vast': {
        speler.stats.vast++;
        for (const ander of staat.spelers) {
          if (ander !== speler && ander.pos === pos && ander.vast > 0) {
            ander.vast = 0;
            speler.stats.gered++;
            ev.push({ t: 'effect', speler: ander.id, emoji: '🦸', naam: 'Gered!',
                      tekst: `${speler.naam} redt ${ander.naam}!` });
          }
        }
        speler.vast = tegel.beurten ?? 2;
        return zegt(tegel);
      }
      case 'nogmaals':
        speler.stats.nogmaals++;
        nogEenKeer = true;
        return zegt(tegel);
      case 'ruil': {
        const anderen = staat.spelers.filter(s => s !== speler && s.pos !== pos);
        if (!anderen.length) return zegt({ ...tegel, tekst: 'Stitch wil ruilen, maar er is niemand om mee te ruilen!' });
        const ander = anderen[Math.floor(Math.random() * anderen.length)];
        zegt(tegel, { ander: ander.naam });
        speler.stats.geruild++;
        ander.stats.geruild++;
        [speler.pos, ander.pos] = [ander.pos, speler.pos];
        speler.vast = 0; ander.vast = 0;
        ev.push({ t: 'ruil', a: speler.id, b: ander.id, posA: speler.pos, posB: ander.pos });
        return;
      }
      case 'kaart': {
        speler.stats.kaarten++;
        zegt(tegel);
        const kaart = bord.kaarten[Math.floor(Math.random() * bord.kaarten.length)];
        ev.push({ t: 'kaart', speler: speler.id, emoji: kaart.emoji, tekst: kaart.tekst, afbeelding: kaart.afbeelding });
        if (kaart.soort === 'stappen' && kaart.n < 0) speler.stats.achteruit++;
        if (kaart.soort === 'stappen') {
          const r = loop(pos, kaart.n);
          return landOp(r.pos, Math.sign(kaart.n), diepte + 1);
        }
        if (kaart.soort === 'nogmaals') { speler.stats.nogmaals++; nogEenKeer = true; }
        if (kaart.soort === 'overslaan') speler.overslaan = 1;
        if (kaart.soort === 'anderenTerug') {
          for (const ander of staat.spelers) {
            if (ander === speler || ander.pos === 0) continue;
            ander.pos = Math.max(0, ander.pos - kaart.n);
            ev.push({ t: 'spring', speler: ander.id, naar: ander.pos, klein: true });
          }
        }
        return;
      }
      case 'finish':
        return;
    }
  };

  // Toverworp bij de allereerste worp (alleen met 2 dobbelstenen).
  const speciaal = eersteWorp && ogen.length === 2 &&
    bord.eersteWorp?.find(e => (e.ogen[0] === ogen[0] && e.ogen[1] === ogen[1]) || (e.ogen[0] === ogen[1] && e.ogen[1] === ogen[0]));

  if (speciaal) {
    ev.push({ t: 'effect', speler: speler.id, emoji: '🌟', naam: 'Toverworp', tekst: speciaal.tekst });
    speler.pos = speciaal.naar;
    ev.push({ t: 'spring', speler: speler.id, naar: speciaal.naar });
  } else {
    const r = loop(speler.pos, worp);
    landOp(r.pos, r.richting);
  }

  if (speler.pos === eind) {
    staat.fase = 'einde';
    staat.winnaar = speler.id;
    staat.geeindigd = Date.now();
    const t = bord.vakken[eind];
    ev.push({ t: 'winst', speler: speler.id, tekst: vul(t?.tekst ?? '{naam} wint!', { naam: speler.naam }) });
    return ev;
  }

  if (!nogEenKeer) volgendeBeurt(staat, ev);
  else ev.push({ t: 'beurt', speler: speler.id, opnieuw: true });
  return ev;
}

/** Schuift de beurt door en slaat spelers over die in de herberg zitten of vastzitten. */
export function volgendeBeurt(staat, ev = []) {
  const n = staat.spelers.length;
  for (let poging = 0; poging < n * 4; poging++) {
    staat.beurt = (staat.beurt + 1) % n;
    if (staat.beurt === 0) staat.ronde++;
    const s = staat.spelers[staat.beurt];
    if (s.overslaan > 0) {
      s.overslaan--;
      ev.push({ t: 'melding', speler: s.id, tekst: `${s.naam} slaat een beurt over.` });
      continue;
    }
    if (s.vast > 0) {
      s.vast--;
      ev.push({ t: 'melding', speler: s.id,
                tekst: s.vast > 0 ? `${s.naam} zit nog vast…` : `${s.naam} zit nog vast, maar is de volgende keer vrij.` });
      continue;
    }
    break;
  }
  ev.push({ t: 'beurt', speler: staat.spelers[staat.beurt].id });
  return ev;
}

/** Eindstand: winnaar eerst, daarna op positie. */
export function eindstand(staat) {
  return [...staat.spelers].sort((a, b) =>
    (b.id === staat.winnaar) - (a.id === staat.winnaar) || b.pos - a.pos);
}
