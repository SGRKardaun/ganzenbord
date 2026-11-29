// Animaties voor speciale tegels: racen, vliegen, happen, vergiftigd worden…
import { geluid, wacht } from './gedeeld.js';

// Wacht op een animatie, maar nooit langer dan nodig: in een tabblad op de
// achtergrond lopen animaties niet door en zou het spel anders blijven hangen.
const klaar = (anim, duur) => anim.finished ? Promise.race([anim.finished.catch(() => {}), wacht(duur + 150)]) : wacht(duur);

/**
 * @param {HTMLElement} bordEl   het .bord-element (pionnen + effecten liggen erin)
 * @param {(id:string)=>HTMLElement} pionVan
 */
export function maakEffecten(bordEl, pionVan) {
  const laag = document.createElement('div');
  laag.className = 'effecten';
  bordEl.append(laag);

  const pos = id => {
    const el = pionVan(id);
    return el ? [parseFloat(el.style.left), parseFloat(el.style.top)] : [50, 50];
  };

  /** Losse emoji of vorm op het bord die vanzelf weer verdwijnt. */
  function deeltje(inhoud, [x, y], klasse, duur = 1200, extra = {}) {
    const d = document.createElement('div');
    d.className = 'deeltje ' + klasse;
    d.textContent = inhoud;
    d.style.left = x + '%';
    d.style.top = y + '%';
    for (const [k, v] of Object.entries(extra)) d.style.setProperty(k, v);
    laag.append(d);
    setTimeout(() => d.remove(), duur);
    return d;
  }

  function regen(emoji, p, aantal, klasse = 'spat', spreiding = 7) {
    if (document.body.classList.contains('licht')) aantal = Math.ceil(aantal / 3);
    for (let i = 0; i < aantal; i++) {
      const a = Math.random() * Math.PI * 2, r = spreiding * (0.5 + Math.random());
      deeltje(emoji, p, klasse, 1300, { '--dx': `${Math.cos(a) * r}vw`, '--dy': `${Math.sin(a) * r}vw`, '--draai': `${Math.random() * 720 - 360}deg` });
    }
  }

  /** Vlucht in een boog (Web Animations) van de huidige naar de nieuwe plek. */
  async function boog(id, verplaats, { hoogte = 18, duur = 950, draai = 0, schaal = 1.35 } = {}) {
    const el = pionVan(id);
    if (!el) { verplaats(); return; }
    const [x0, y0] = pos(id);
    el.classList.add('geen-transitie');
    verplaats();
    const [x1, y1] = pos(id);
    const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - hoogte;
    const frames = [];
    for (let k = 0; k <= 20; k++) {
      const t = k / 20, u = 1 - t;
      frames.push({ left: `${u * u * x0 + 2 * u * t * cx + t * t * x1}%`, top: `${u * u * y0 + 2 * u * t * cy + t * t * y1}%` });
    }
    const binnen = el.querySelector('.pion-binnen');
    binnen?.animate([{ transform: 'scale(1) rotate(0deg)' }, { transform: `scale(${schaal}) rotate(${draai / 2}deg)` }, { transform: `scale(1) rotate(${draai}deg)` }],
      { duration: duur, easing: 'ease-in-out' });
    await klaar(el.animate(frames, { duration: duur, easing: 'cubic-bezier(.45,0,.55,1)' }), duur);
    el.classList.remove('geen-transitie');
  }

  return {
    deeltje, regen, pos,

    /** Wat er gebeurt op het moment dat je op een speciale tegel landt. */
    async landing(e) {
      const p = pos(e.speler);
      const el = pionVan(e.speler);
      switch (e.type) {
        case 'gans':
          geluid.woesj();
          deeltje('🐘', p, 'opstijgen', 1400);
          regen('✨', p, 8);
          break;
        case 'vooruit':
          geluid.vroem();
          deeltje('🏎️', [p[0] - 12, p[1]], 'langsrazen', 1100);
          regen('⚡', p, 5, 'spat', 4);
          el?.classList.add('startklaar');
          await wacht(500);
          break;
        case 'terug':
          geluid.hap();
          deeltje('🐊', [p[0] + 9, p[1]], 'hap', 1300);
          el?.classList.add('bang');
          await wacht(700);
          break;
        case 'nogmaals':
          geluid.toverij();
          for (let i = 0; i < 3; i++) deeltje('', p, 'rookring', 1600, { 'animation-delay': `${i * 0.18}s` });
          regen('⭐', p, 10, 'spat', 9);
          deeltje('🧞', [p[0], p[1] - 6], 'opstijgen', 1600);
          break;
        case 'herberg':
          geluid.plop();
          deeltje('🫖', [p[0], p[1] - 7], 'wip', 2000);
          for (let i = 0; i < 4; i++) deeltje('☁️', [p[0] + 1, p[1] - 10], 'stoom', 2000, { 'animation-delay': `${0.3 + i * 0.3}s` });
          break;
        case 'vast':
          if (e.emoji === '🐙') { geluid.bubbels(); for (let i = 0; i < 10; i++) deeltje('🫧', [p[0] + (Math.random() * 6 - 3), p[1] + 2], 'bubbel', 1800, { 'animation-delay': `${i * 0.1}s` }); }
          else { geluid.hap(); regen('🔒', p, 3, 'spat', 4); }
          deeltje(e.emoji, [p[0], p[1] - 8], 'wip', 1800);
          break;
        case 'spring':
          if (e.dood) { geluid.oei(); deeltje('🍎', [p[0], p[1] - 12], 'val', 900); await wacht(650); el?.classList.add('vergiftigd'); }
          else if ((e.naar ?? 99) < (e.vak ?? 0)) { geluid.duizelig(); regen('♥️', p, 6, 'spat', 5); regen('♠️', p, 4, 'spat', 5); }
          else { geluid.woesj(); deeltje('🪄', p, 'wip', 1200); regen('✨', p, 8); }
          break;
        case 'ruil':
          geluid.zap();
          regen('⚡', p, 6, 'spat', 5);
          break;
        default:
          geluid.toverij();
          regen('✨', p, 6);
      }
    },

    /** Stap voor stap lopen, in de stijl van de tegel waar je net op kwam. */
    async loop(id, pad, stijl, zet) {
      const el = pionVan(id);
      const snel = { race: 85, vlieg: 170, terug: 120, magie: 200 }[stijl] ?? 280;
      el?.classList.toggle('racen', stijl === 'race');
      el?.classList.toggle('zweven', stijl === 'vlieg');
      el?.classList.toggle('bang', stijl === 'terug');
      if (stijl === 'terug') geluid.tiktak();
      for (const vak of pad) {
        const voor = pos(id);
        zet(vak);
        const na = pos(id);
        if (stijl === 'race') {
          const hoek = Math.atan2((na[1] - voor[1]) * 0.625, na[0] - voor[0]) * 180 / Math.PI;
          deeltje('', voor, 'streep', 500, { '--hoek': `${hoek}deg` });
          if (Math.random() < 0.6) deeltje('💨', voor, 'rook', 700);
        } else if (stijl === 'vlieg') {
          deeltje('✨', voor, 'spoor', 900);
        } else if (stijl === 'magie') {
          deeltje('✨', voor, 'spoor', 900);
          geluid.stap();
        } else if (stijl === 'terug') {
          if (Math.random() < 0.5) deeltje('💦', voor, 'rook', 700);
        } else {
          el?.querySelector('.pion-binnen')?.classList.remove('hop');
          void el?.offsetWidth;
          el?.querySelector('.pion-binnen')?.classList.add('hop');
          geluid.stap();
        }
        await wacht(snel);
      }
      if (stijl === 'race') { regen('💥', pos(id), 4, 'spat', 3); geluid.plop(); }
      await wacht(stijl === 'race' ? 250 : 150);
      el?.classList.remove('racen', 'zweven', 'bang', 'startklaar');
    },

    /** Springen naar een ander vak (tapijt, doolhof, giftige appel, kaart-effecten). */
    async spring(id, zet, stijl) {
      const el = pionVan(id);
      if (stijl === 'dood') {
        const p = pos(id);
        deeltje('💨', p, 'poef', 900);
        geluid.poef();
        el?.classList.add('weg');
        await wacht(600);
        el?.classList.add('geen-transitie');
        zet();
        await wacht(50);
        el?.classList.remove('geen-transitie', 'weg', 'vergiftigd');
        regen('✨', pos(id), 10);
        geluid.toverij();
        await wacht(600);
        return;
      }
      if (stijl === 'doolhof') return boog(id, zet, { hoogte: 6, duur: 1100, draai: 720, schaal: 1.1 });
      if (stijl === 'klein') return boog(id, zet, { hoogte: 4, duur: 450, schaal: 1 });
      // vliegend tapijt / toverworp
      const tapijt = stijl === 'tapijt' ? deeltje('🪄', pos(id), 'meevliegen', 1400) : null;
      const volg = tapijt && setInterval(() => { const [x, y] = pos(id); tapijt.style.left = x + '%'; tapijt.style.top = y + '%'; }, 16);
      const sterren = setInterval(() => deeltje('✨', pos(id), 'spoor', 800), 70);
      await boog(id, zet, { hoogte: 26, duur: 1200, schaal: 1.5 });
      clearInterval(sterren); clearInterval(volg);
      regen('✨', pos(id), 8);
    },

    /** Stitch: twee pionnen wisselen in een kruisende boog. */
    async ruil(a, b, zet) {
      const pa = pos(a), pb = pos(b);
      const midden = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2];
      deeltje('⚡', midden, 'wip', 900);
      geluid.zap();
      const elA = pionVan(a), elB = pionVan(b);
      [elA, elB].forEach(el => el?.classList.add('geen-transitie'));
      zet();
      const vliegen = [[elA, pa, pos(a), 16], [elB, pb, pos(b), -16]].map(([el, van, naar, h]) => {
        if (!el) return Promise.resolve();
        const frames = [];
        const cx = (van[0] + naar[0]) / 2, cy = (van[1] + naar[1]) / 2 - h;
        for (let k = 0; k <= 20; k++) { const t = k / 20, u = 1 - t;
          frames.push({ left: `${u * u * van[0] + 2 * u * t * cx + t * t * naar[0]}%`, top: `${u * u * van[1] + 2 * u * t * cy + t * t * naar[1]}%` }); }
        el.querySelector('.pion-binnen')?.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(720deg)' }], { duration: 1100, easing: 'ease-in-out' });
        return klaar(el.animate(frames, { duration: 1100, easing: 'ease-in-out' }), 1100);
      });
      await Promise.all(vliegen);
      [elA, elB].forEach(el => el?.classList.remove('geen-transitie'));
      regen('✨', pos(a), 5); regen('✨', pos(b), 5);
    },
  };
}
