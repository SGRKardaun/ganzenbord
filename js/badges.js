// Badges die je verdient tijdens het spelen. `check` krijgt:
//   st   = statistieken van dit potje
//   won  = of je dit potje hebt gewonnen
//   tot  = totalen in je profiel NA dit potje (gespeeld, gewonnen, stappen, …)
//   modus = 'kort' | 'normaal' | 'lang'
export const BADGES = [
  { id: 'eerste-potje',  emoji: '🎈', naam: 'Eerste potje',      uitleg: 'Speel je eerste potje',                    check: ({ tot }) => tot.gespeeld >= 1 },
  { id: 'eerste-winst',  emoji: '🏆', naam: 'Eerste overwinning', uitleg: 'Win een potje',                            check: ({ won }) => won },
  { id: 'kampioen',      emoji: '👑', naam: 'Kampioen',          uitleg: 'Win 5 potjes',                             check: ({ tot }) => tot.gewonnen >= 5 },
  { id: 'legende',       emoji: '🌟', naam: 'Legende',           uitleg: 'Win 25 potjes',                            check: ({ tot }) => tot.gewonnen >= 25 },
  { id: 'trouw',         emoji: '🎟️', naam: 'Trouwe speler',     uitleg: 'Speel 10 potjes',                          check: ({ tot }) => tot.gespeeld >= 10 },
  { id: 'zessen',        emoji: '🎯', naam: 'Zessenkoning',      uitleg: 'Gooi 3× zes in één potje',                 check: ({ st }) => st.maxWorpen >= 3 },
  { id: 'dumbo',         emoji: '🐘', naam: 'Dumbo-vlieger',     uitleg: 'Vlieg 3× met Dumbo in één potje',          check: ({ st }) => st.ganzen >= 3 },
  { id: 'wensen',        emoji: '🧞', naam: 'Drie wensen',       uitleg: 'Mag 2× opnieuw gooien in één potje',       check: ({ st }) => st.nogmaals >= 2 },
  { id: 'chaos',         emoji: '👽', naam: 'Chaosmaker',        uitleg: 'Ruil 2× van plek in één potje',            check: ({ st }) => st.geruild >= 2 },
  { id: 'appel',         emoji: '🍎', naam: 'Hapje appel',       uitleg: 'Beland op de giftige appel',               check: ({ st }) => st.dood >= 1 },
  { id: 'opgesloten',    emoji: '🔒', naam: 'Opgesloten',        uitleg: 'Zit 2× vast in één potje',                 check: ({ st }) => st.vast >= 2 },
  { id: 'held',          emoji: '🦸', naam: 'Held',              uitleg: 'Red iemand uit de toren of de grot',        check: ({ st }) => st.gered >= 1 },
  { id: 'recht-door',    emoji: '🚀', naam: 'Recht door zee',    uitleg: 'Win zonder één keer terug te moeten',      check: ({ st, won }) => won && st.achteruit === 0 },
  { id: 'comeback',      emoji: '💪', naam: 'Comeback',          uitleg: 'Win nadat je de giftige appel kreeg',      check: ({ st, won }) => won && st.dood >= 1 },
  { id: 'bliksem',       emoji: '⚡', naam: 'Bliksemsnel',       uitleg: 'Win in weinig worpen (8 bij Kort, anders 12)', check: ({ st, won, modus }) => won && st.worpen <= (modus === 'kort' ? 8 : 12) },
  { id: 'marathon',      emoji: '👟', naam: 'Marathonloper',     uitleg: 'Zet in totaal 1000 stappen',               check: ({ tot }) => tot.stappen >= 1000 },
];

/** Welke badges verdient deze speler met dit potje, en welke daarvan zijn nieuw? */
export function verdiendeBadges(speler, won, profiel, modus) {
  const st = speler.stats;
  const tot = {
    gespeeld: (profiel?.gespeeld ?? 0) + 1,
    gewonnen: (profiel?.gewonnen ?? 0) + (won ? 1 : 0),
    stappen: (profiel?.stappen ?? 0) + st.stappen,
  };
  const al = profiel?.badges ?? {};
  const verdiend = BADGES.filter(b => b.check({ st, won, tot, modus })).map(b => b.id);
  return { verdiend, nieuw: verdiend.filter(id => !al[id]) };
}

export const badgeVan = id => BADGES.find(b => b.id === id);
