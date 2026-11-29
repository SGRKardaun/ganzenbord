// "Camera" die tijdens een beurt inzoomt op de pion, het bord schuin kantelt
// en meeloopt over het pad. Werkt met CSS-transforms op het hele bord
// (tegels, pionnen en effecten bewegen dus samen mee).
import { wacht } from './gedeeld.js';

export const STAND = {
  volg:   { zoom: 2.2, kantel: 36 },
  race:   { zoom: 2.6, kantel: 42 },
  vlieg:  { zoom: 1.6, kantel: 18 },
  terug:  { zoom: 2.4, kantel: 34 },
  dichtbij: { zoom: 2.9, kantel: 30 },
  wijd:   { zoom: 1.3, kantel: 14 },
};

/**
 * @param {HTMLElement} wrap      .bord-wrap (snijdt af wat buiten beeld valt)
 * @param {HTMLElement} bordEl    .bord (wordt bewogen)
 * @param {(vak:number)=>[number,number]} positie  vak -> [x, y] in viewBox-eenheden (1600×1000)
 */
export function maakCamera(wrap, bordEl, positie) {
  let aan = true;
  let scherpTimer = null;
  const huidig = { x: 0.5, y: 0.5, zoom: 1, kantel: 0, draai: 0 };

  const donker = document.createElement('div');
  donker.className = 'cam-donker';
  const snel = document.createElement('div');
  snel.className = 'cam-snel';
  wrap.append(donker, snel);

  function pas({ x = 0.5, y = 0.5, zoom = 1, kantel = 0, draai = 0 }, duur = 800, ease = 'cubic-bezier(.45,.05,.25,1)') {
    Object.assign(huidig, { x, y, zoom, kantel, draai });
    const W = bordEl.offsetWidth || 1, H = bordEl.offsetHeight || 1;
    // Niet verder schuiven dan nodig: aan de rand van het bord blijft de camera binnen beeld.
    const marge = zoom > 1 ? 0.5 / zoom : 0.5;
    const cx = Math.min(1 - marge, Math.max(marge, x)), cy = Math.min(1 - marge * 0.8, Math.max(marge * 0.6, y));
    const tx = (0.5 - cx) * W, ty = (0.5 - cy) * H;
    bordEl.style.transition = duur ? `transform ${duur}ms ${ease}` : 'none';
    bordEl.style.transform = `perspective(${Math.round(W * 1.3)}px) rotateX(${kantel}deg) rotateZ(${draai}deg) scale(${zoom}) translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;
    // Tijdens bewegen als laag op de grafische kaart (vloeiend); daarna opnieuw scherp tekenen.
    bordEl.style.willChange = 'transform';
    clearTimeout(scherpTimer);
    scherpTimer = setTimeout(() => { bordEl.style.willChange = 'auto'; }, duur + 400);
  }

  const opVak = vak => {
    const [px, py] = positie(vak);
    return { x: px / 1600, y: py / 1000 };
  };

  return {
    get aan() { return aan; },
    set aan(v) { aan = v; if (!v) this.overzicht(600); },

    /** Camera naar een vak, in een bepaalde stand (volg/race/vlieg/…). */
    async naar(vak, stand = 'volg', duur = 800, ease) {
      if (!aan) return;
      const s = typeof stand === 'string' ? STAND[stand] : stand;
      pas({ ...opVak(vak), zoom: s.zoom, kantel: s.kantel, draai: s.draai ?? 0 }, duur, ease);
      if (duur) await wacht(duur);
    },

    /** Zonder wachten meeschuiven met een stap. */
    volgStap(vak, stijl) {
      if (!aan) return;
      const stand = { race: 'race', vlieg: 'vlieg', terug: 'terug' }[stijl] ?? 'volg';
      const duur = { race: 110, vlieg: 220, terug: 160, magie: 240 }[stijl] ?? 300;
      pas({ ...opVak(vak), ...STAND[stand] }, duur, stijl === 'race' ? 'linear' : 'ease-out');
    },

    async overzicht(duur = 1000) {
      pas({}, duur);
      snel.classList.remove('aan');
      donker.classList.remove('aan');
      if (duur) await wacht(duur);
    },

    /** Even het beeld laten trillen (krokodil, knal). */
    schud() {
      if (!aan) return;
      wrap.classList.remove('schud'); void wrap.offsetWidth; wrap.classList.add('schud');
    },
    donker(v) { if (aan || !v) donker.classList.toggle('aan', v); },
    snelheid(v) { if (aan || !v) snel.classList.toggle('aan', v); },

    /** Na een venstergrootte-wijziging opnieuw uitrekenen. */
    herstel() { pas(huidig, 0); },
  };
}
