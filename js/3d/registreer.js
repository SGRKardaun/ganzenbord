// Vertelt bord.js dat het 3D-bord gebruikt moet worden (wordt vóór bord.js geladen).
import { maak3D } from './weergave.js';

window.__gzMaakWeergave = maak3D;
