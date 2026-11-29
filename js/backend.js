// Eén laag voor opslag + live verbinding. Supabase online, of een lokale
// testmodus (localStorage + BroadcastChannel) als er geen config is.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const LOKAAL = !SUPABASE_URL || new URLSearchParams(location.search).has('lokaal');

export async function maakBackend() {
  return LOKAAL ? lokaleBackend() : await supabaseBackend();
}

// ---------- Supabase ----------
async function supabaseBackend() {
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const rpc = async (fn, args) => {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    soort: 'supabase',
    status: sleutel => rpc('gz_status', { p_sleutel: sleutel }),
    instellen: sleutel => rpc('gz_instellen', { p_sleutel: sleutel }),
    profielen: sleutel => rpc('gz_profielen', { p_sleutel: sleutel }),
    bewaarProfiel: (sleutel, p) => rpc('gz_bewaar_profiel', {
      p_sleutel: sleutel, p_id: p.id ?? null, p_naam: p.naam, p_foto: p.foto ?? null }),
    spelKlaar: (sleutel, spel) => rpc('gz_spel_klaar', { p_sleutel: sleutel, p_spel: spel }),
    spellen: (sleutel, aantal = 300) => rpc('gz_spellen', { p_sleutel: sleutel, p_aantal: aantal }).catch(() => []),
    kanaal(kamer) {
      const ch = sb.channel('gz-' + kamer, { config: { broadcast: { self: false } } });
      const luisteraars = {};
      ch.on('broadcast', { event: '*' }, ({ event, payload }) => luisteraars[event]?.forEach(f => f(payload)));
      let klaarRes;
      const klaar = new Promise(r => (klaarRes = r));
      const verbonden = { waarde: false, bij: () => {} };
      ch.subscribe(st => {
        verbonden.waarde = st === 'SUBSCRIBED';
        verbonden.bij(verbonden.waarde);
        if (st === 'SUBSCRIBED') klaarRes();
      });
      return {
        klaar,
        bijVerbinding: f => (verbonden.bij = f),
        stuur: (event, payload) => ch.send({ type: 'broadcast', event, payload }),
        op: (event, f) => (luisteraars[event] ??= []).push(f),
      };
    },
  };
}

// ---------- Lokale testmodus ----------
function lokaleBackend() {
  const lees = (k, d) => JSON.parse(localStorage.getItem('gzlok-' + k) ?? 'null') ?? d;
  const schrijf = (k, v) => localStorage.setItem('gzlok-' + k, JSON.stringify(v));
  const hash = async s => {
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ganzenbord:' + s));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  };
  const controleer = async sleutel => {
    const h = lees('sleutel', null);
    if (!h) return 'nieuw';
    return h === await hash(sleutel) ? 'ok' : 'fout';
  };
  const eis = async sleutel => { if (await controleer(sleutel) !== 'ok') throw new Error('Geen toegang'); };
  const STATS = ['gespeeld', 'gewonnen', 'verloren', 'worpen', 'max_worpen', 'stappen', 'ganzen',
                 'keer_dood', 'keer_vast', 'keer_herberg', 'keer_geruild', 'keer_nogmaals'];

  return {
    soort: 'lokaal',
    status: controleer,
    async instellen(sleutel) {
      if (lees('sleutel', null)) return false;
      schrijf('sleutel', await hash(sleutel));
      return true;
    },
    async profielen(sleutel) {
      await eis(sleutel);
      return lees('profielen', []);
    },
    async bewaarProfiel(sleutel, p) {
      await eis(sleutel);
      const lijst = lees('profielen', []);
      let prof = lijst.find(x => x.id === p.id);
      if (!prof) {
        prof = { id: crypto.randomUUID(), snelste_winst: null };
        STATS.forEach(k => (prof[k] = 0));
        lijst.push(prof);
      }
      prof.naam = p.naam;
      if (p.foto === '') prof.foto = null; else if (p.foto) prof.foto = p.foto;
      schrijf('profielen', lijst);
      return prof;
    },
    async spelKlaar(sleutel, spel) {
      await eis(sleutel);
      const gedaan = lees('spellen', []);
      if (gedaan.includes(spel.id)) return false;
      gedaan.push(spel.id); schrijf('spellen', gedaan);
      const historie = lees('historie', []);
      historie.unshift({ id: spel.id, modus: spel.modus, geeindigd: new Date().toISOString(), winnaar: spel.winnaar,
        spelers: spel.spelers.map(s => ({ id: s.id, pos: s.pos })) });
      schrijf('historie', historie.slice(0, 300));
      const lijst = lees('profielen', []);
      for (const s of spel.spelers) {
        const p = lijst.find(x => x.id === s.id);
        if (!p) continue;
        const st = s.stats, won = s.id === spel.winnaar;
        p.gespeeld++; won ? p.gewonnen++ : p.verloren++;
        p.worpen += st.worpen; p.max_worpen += st.maxWorpen; p.stappen += st.stappen;
        p.ganzen += st.ganzen; p.keer_dood += st.dood; p.keer_vast += st.vast;
        p.keer_herberg += st.herberg; p.keer_geruild += st.geruild; p.keer_nogmaals += st.nogmaals;
        if (won && (p.snelste_winst == null || st.worpen < p.snelste_winst)) p.snelste_winst = st.worpen;
        p.badges ??= {};
        for (const b of s.badges ?? []) p.badges[b] = { aantal: (p.badges[b]?.aantal ?? 0) + 1, eerst: p.badges[b]?.eerst ?? new Date().toISOString() };
      }
      schrijf('profielen', lijst);
      return true;
    },
    async spellen(sleutel) { await eis(sleutel); return lees('historie', []); },
    kanaal(kamer) {
      const bc = new BroadcastChannel('gz-' + kamer);
      const luisteraars = {};
      bc.onmessage = ({ data }) => luisteraars[data.event]?.forEach(f => f(data.payload));
      return {
        klaar: Promise.resolve(),
        bijVerbinding: f => f(true),
        stuur: (event, payload) => bc.postMessage({ event, payload }),
        op: (event, f) => (luisteraars[event] ??= []).push(f),
      };
    },
  };
}
