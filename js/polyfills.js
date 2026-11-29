// Aanvullingen voor oudere browsers (zoals de browser van smart-tv's).
// Alleen als iets ontbreekt; moderne browsers gebruiken hun eigen versie.
/* eslint-disable no-extend-native */
if (typeof globalThis === 'undefined') window.globalThis = window;

if (!Array.prototype.flat) {
  Array.prototype.flat = function (diepte = 1) {
    return diepte > 0
      ? this.reduce((acc, x) => acc.concat(Array.isArray(x) ? x.flat(diepte - 1) : x), [])
      : this.slice();
  };
}
if (!Array.prototype.flatMap) Array.prototype.flatMap = function (f, t) { return this.map(f, t).flat(); };
if (!Array.prototype.at) {
  Array.prototype.at = function (i) { i = Math.trunc(i) || 0; if (i < 0) i += this.length; return this[i]; };
}
if (!Object.fromEntries) {
  Object.fromEntries = lijst => { const o = {}; for (const [k, v] of lijst) o[k] = v; return o; };
}
if (!String.prototype.replaceAll) {
  String.prototype.replaceAll = function (zoek, door) {
    return typeof zoek === 'string' ? this.split(zoek).join(door) : this.replace(zoek, door);
  };
}
if (!Promise.allSettled) {
  Promise.allSettled = ps => Promise.all([...ps].map(p => Promise.resolve(p).then(
    value => ({ status: 'fulfilled', value }), reason => ({ status: 'rejected', reason }))));
}
if (typeof queueMicrotask !== 'function') window.queueMicrotask = f => Promise.resolve().then(f);

for (const proto of [Element.prototype, Document.prototype, DocumentFragment.prototype]) {
  if (!proto.replaceChildren) {
    proto.replaceChildren = function (...nodes) {
      while (this.lastChild) this.removeChild(this.lastChild);
      this.append(...nodes);
    };
  }
}

if (window.crypto && !crypto.randomUUID) {
  crypto.randomUUID = () => {
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };
}
