/* Ahora: que esta pasando en Bogota. Sin dependencias.
   Uso: const a = Ahora.crear({cruces, paradas, lugares}); const r = await a.leer(llamar, new Date());
   Regla de salida: todo item con tipo distinto de 'aviso' trae x,z. Lo que no se pudo ubicar sale
   como 'aviso' sin x,z y con `clase` (accidente, cierre, trancon, evento, lluvia...).
   Todo lo que llega de afuera es DATO: solo se lee con expresiones regulares; los titulos y detalles
   salen de plantillas y son texto plano (usar textContent, nunca innerHTML). */
(function (raiz, fabrica) {
  const m = fabrica();
  if (typeof module === 'object' && module.exports) module.exports = m;
  if (typeof window !== 'undefined') window.Ahora = m;
  else if (raiz && typeof module === 'undefined') raiz.Ahora = m;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const KX = 111.32 * Math.cos(4.65 * Math.PI / 180), KZ = 110.57;
  const aXZ = (lon, lat) => [red((lon + 74.10) * KX), red(-(lat - 4.65) * KZ)];
  const red = n => Math.round(n * 1000) / 1000;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const HORA = 3600e3, DIA = 24 * HORA;

  // ---------- texto ----------
  const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ntilde: 'ñ', Ntilde: 'Ñ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', uuml: 'ü', Uuml: 'Ü', iquest: '¿', iexcl: '¡', laquo: '«', raquo: '»', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’', ndash: '–', mdash: '—', hellip: '…', deg: '°', ordm: 'º', ordf: 'ª' };
  function entidades(s) {
    const paso = t => t.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (m, e) => {
      if (e[0] === '#') { const n = /x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 31 && n < 0x110000 && !(n >= 0xD800 && n < 0xE000) ? String.fromCodePoint(n) : ' '; }
      return ENT[e] || m;
    });
    return paso(paso(s));
  }
  function limpio(s, max) {
    s = entidades(String(s == null ? '' : s)).replace(/<[^>]{0,400}>/g, ' ').replace(/[<>]/g, ' ')
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim();
    return max && s.length > max ? s.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : s;
  }
  // quita tildes sin cambiar la longitud (los indices siguen sirviendo)
  const PLANO = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u', ü: 'u', ñ: 'n', Á: 'A', É: 'E', Í: 'I', Ó: 'O', Ú: 'U', Ü: 'U', Ñ: 'N' };
  const llano = s => s.normalize('NFC').replace(/[áéíóúüñÁÉÍÓÚÜÑ]/g, c => PLANO[c]);
  const bajo = s => llano(s).toLowerCase();
  const mayus = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const palabras = (s, n) => { const p = s.split(' '); return p.length > n ? p.slice(0, n).join(' ') + '…' : s; };
  function urlSegura(u) { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; } }

  // ---------- vias: del texto a claves ----------
  // clave numerica: C|D|K|T + numero + letras + (~letra si es Bis) + s(sur)/e(este).  clave con nombre: '@boyaca'
  const VACIAS = new Set(['de', 'del', 'la', 'el', 'las', 'los', 'ciudad', 'avenida', 'av', 'transversal', 'al', 'san']);
  const SINON = { 'eldorado': 'dorado', 'quito': 'nqs', 'autopista bogota medellin': 'autopista medellin', 'autosur': 'autopista sur', 'autonorte': 'autopista norte', 'paseo libertadores': 'autopista norte', '1 mayo': 'primero mayo', '1ro mayo': 'primero mayo', '1ero mayo': 'primero mayo', '1a mayo': 'primero mayo', '1era mayo': 'primero mayo', '1ra mayo': 'primero mayo', 'primera mayo': 'primero mayo', 'primer mayo': 'primero mayo', 'colon': 'jimenez', 'jimenez quesada': 'jimenez', 'congreso eucaristico': '68', 'alfredo d bateman': 'suba', 'llano': 'autopista llano' };
  const EQUIV = { caracas: ['K14'], nqs: ['K30'], 'autopista norte': ['K45', 'K20'], boyaca: ['K72'], cali: ['K86'], '68': ['K68'], dorado: ['C26'], medellin: ['C80'], 'primero mayo': ['C22s'], centenario: ['C13'], jimenez: ['C13'], esperanza: ['C24'], chile: ['C72'], 'jose celestino mutis': ['C63'], 'pablo vi': ['C53'], callejas: ['C127'], 'pepe sierra': ['C116'], circunvalar: ['K1'] };
  const DE_NUM = { K14: ['@caracas'], K30: ['@nqs'], K45: ['@autopista norte'], K72: ['@boyaca'], K86: ['@cali'], K68: ['@68'], C26: ['@dorado'], C13: ['@centenario', '@jimenez'], C24: ['@esperanza'], C22s: ['@primero mayo'] };
  const ETIQ = { caracas: 'Av. Caracas', nqs: 'NQS', 'autopista norte': 'Autopista Norte', 'autopista sur': 'Autopista Sur', 'autopista medellin': 'Autopista Medellín', 'autopista llano': 'Autopista al Llano', boyaca: 'Av. Boyacá', cali: 'Av. Ciudad de Cali', '68': 'Av. 68', dorado: 'Av. El Dorado', 'primero mayo': 'Av. Primero de Mayo', centenario: 'Av. Centenario', jimenez: 'Av. Jiménez', esperanza: 'Av. La Esperanza', suba: 'Av. Suba', americas: 'Av. de las Américas', villavicencio: 'Av. Villavicencio', circunvalar: 'Av. Circunvalar', 'jose celestino mutis': 'Av. José Celestino Mutis', chile: 'Av. Chile' };
  // familia segun como corre la via: C = se cruza con carreras, K = se cruza con calles, X = ambas
  const FAM = { caracas: 'K', nqs: 'K', 'autopista norte': 'K', boyaca: 'X', cali: 'X', '68': 'K', dorado: 'C', 'primero mayo': 'X', centenario: 'C', jimenez: 'C', esperanza: 'C', americas: 'X', circunvalar: 'K', medellin: 'C', chile: 'C', 'jose celestino mutis': 'C' };
  const ORD = { primera: 1, tercera: 3, cuarta: 4, quinta: 5, sexta: 6, septima: 7, octava: 8, novena: 9, decima: 10, once: 11, trece: 13, quince: 15 };
  const NOMTIPO = { C: 'Calle', D: 'Diagonal', K: 'Carrera', T: 'Transversal' };

  function slug(nombre) {
    const p = bajo(nombre).replace(/\bn\.?q\.?s\b/, 'nqs').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !VACIAS.has(w));
    const s = p.join(' ');
    return SINON[s] || s;
  }
  function etiquetaClave(k) {
    if (k[0] === '@') return ETIQ[k.slice(1)] || 'Av. ' + k.slice(1).split(' ').map(mayus).join(' ');
    const m = /^([CDKT])(\d+)([A-Z]*)(~[A-Z]*)?([se]*)$/.exec(k);
    return NOMTIPO[m[1]] + ' ' + m[2] + m[3] + (m[4] ? ' Bis' + (m[4][1] ? ' ' + m[4].slice(1) : '') : '') + (m[5].includes('s') ? ' Sur' : '') + (m[5].includes('e') ? ' Este' : '');
  }

  // lee lo que sigue al tipo de via: numero, letra, bis, sur/este. Devuelve {cola, fin}
  function leerNumero(o, i, fam) {
    let m = /^\s*(?:n[o°º]?\.?\s*)?(\d{1,3})(?!\d)(?:\s?\.?[ªº°])?/i.exec(o.slice(i)); // "4.ª"
    if (!m) return null;
    const n = +m[1]; if (!n || n > 260) return null;
    let j = i + m[0].length, let1 = '', bis = '', suf = '';
    const letra = () => {
      let r = /^([A-Za-z])(?![A-Za-z0-9])/.exec(o.slice(j)) || /^([A-Za-z])(?=bis)/i.exec(o.slice(j));
      if (r && !(/s/i.test(r[1]) && fam !== 'K' && fam !== 'T') ) { j += 1; return r[1].toUpperCase(); }
      r = /^ ([A-DF-NP-RT-WZ])(?![A-Za-z0-9.])(?!\s+(?:la|las|los|LA|LAS|LOS)\b)/.exec(o.slice(j));
      if (r) { j += 2; return r[1]; }
      return '';
    };
    let1 = letra();
    m = /^\s*bis(?![a-z]{2})/i.exec(o.slice(j));
    if (m) { j += m[0].length; bis = '~'; const l = letra(); bis += l; }
    m = /^\s*(sur|S)(?![A-Za-z])(?!\s*(?:[-–—→]|a)\s*(?:norte|N\b))/i.exec(o.slice(j));
    if (m && (m[1].length > 1 || m[1] === 'S')) { j += m[0].length; suf = 's'; }
    m = /^\s*(este|E)(?![A-Za-z])(?!\s*[-–—→])/i.exec(o.slice(j));
    if (m && (m[1].length > 1 || (m[1] === 'E' && (fam === 'K' || fam === 'T')))) { j += m[0].length; suf += 'e'; }
    if (fam === 'K' || fam === 'T') suf = suf.replace('s', ''); else suf = suf.replace('e', '');
    return { cola: n + let1 + bis + suf, fin: j };
  }

  const RE_TIPO = /(?<![a-z0-9])(?:(av(?:enida|da)?\.?)\s*)?(calles?|carreras?|cll?\.?|cra\.?s?|crr\.?|cr\.?|kra?\.?|diagonal|diag\.?|dg\.?|transversal|transv\.?|tv\.?|tr\.?|ac|ak)(?![a-z])\s*/g;
  const famDe = t => /^(ca?ll|cl|ac)/.test(t) ? 'C' : /^(d)/.test(t) ? 'D' : /^t/.test(t) ? 'T' : 'K';

  /* menciones(texto, nombres) -> [{ini, fin, claves, etiqueta, plural}] */
  function menciones(texto, nombres) {
    const o = llano(texto), t = o.toLowerCase(), r = [];
    let m;
    RE_TIPO.lastIndex = 0;
    while ((m = RE_TIPO.exec(t))) {
      const fam = famDe(m[2]), i = m.index + m[0].length;
      let q = leerNumero(o, i, fam);
      if (!q) { const p = /^(?:la\s+)?([a-z]+)/.exec(t.slice(i)); if (p && ORD[p[1]]) q = { cola: String(ORD[p[1]]), fin: i + p[0].length }; }
      if (!q) continue;
      const pl = /s$/.test(m[2]) && m[2].length > 5;
      let fin = q.fin;
      // "Av. Calle 71 Sur (Av. Boyaca)" se queda como dos menciones seguidas: aqui solo la numerica
      r.push({ ini: m.index, fin, claves: [fam + q.cola], etiqueta: (m[1] || /^a[ck]$/.test(m[2]) ? 'Av. ' : '') + etiquetaClave(fam + q.cola), plural: pl });
      if (pl) { // "carreras 103 y 128"
        let k; while ((k = /^\s*(?:,|y|e|a)\s+(?=\d)/.exec(t.slice(fin)))) { const w = leerNumero(o, fin + k[0].length, fam); if (!w) break; r.push({ ini: fin + k[0].length, fin: w.fin, claves: [fam + w.cola], etiqueta: etiquetaClave(fam + w.cola), dePlural: true }); fin = w.fin; }
      }
      RE_TIPO.lastIndex = fin;
    }
    const libre = (a, b) => !r.some(x => a < x.fin && b > x.ini);
    const nombrada = (a, b, s) => { if (libre(a, b)) r.push({ ini: a, fin: b, claves: ['@' + s].concat(EQUIV[s] || []), etiqueta: etiquetaClave('@' + s) }); };
    // con prefijo Av./Autopista: nombre mas largo que exista en el indice
    const re = /(?<![a-z0-9])(av(?:enida|da)?\.?|autop(?:ista|\.)?|troncal)\s+/g;
    while ((m = re.exec(t))) {
      const i = m.index + m[0].length, auto = m[1].startsWith('autop');
      const w = [], rw = /[a-z0-9]+\.?/g; rw.lastIndex = i; let k, ult = i;
      while (w.length < 7 && (k = rw.exec(t)) && /^[\s.]*$/.test(t.slice(ult, k.index))) { w.push([k[0].replace('.', ''), k.index + k[0].length]); ult = k.index + k[0].length; }
      let ok = false;
      for (let n = w.length; n > 0 && !ok; n--) {
        const s = slug((auto ? 'autopista ' : '') + w.slice(0, n).map(z => z[0]).join(' '));
        if (s && (ETIQ[s] || (nombres && nombres.has(s)))) { nombrada(m.index, w[n - 1][1], s); ok = true; }
      }
      if (!ok && !auto) { // "Av. 68", "Avenida 19", "la Avenida Septima"
        const q = leerNumero(o, i, 'K'), p = w[0] && ORD[w[0][0]];
        if (p) { if (libre(m.index, w[0][1])) r.push({ ini: m.index, fin: w[0][1], claves: ['K' + p, 'C' + p], etiqueta: 'Av. ' + p }); }
        else if (q && libre(m.index, q.fin) && !/^\s*(de|h|hs)\b/.test(t.slice(q.fin))) r.push({ ini: m.index, fin: q.fin, claves: ['K' + q.cola, 'C' + q.cola], etiqueta: 'Av. ' + q.cola });
      }
    }
    // sin prefijo
    const sueltos = [[/\bn\.?q\.?s\b/g, 'nqs'], [/\bautonorte\b/g, 'autopista norte'], [/\bautosur\b/g, 'autopista sur'], [/\b(?:la|troncal|x) caracas\b/g, 'caracas'], [/\b(?:la|x) boyaca\b/g, 'boyaca'], [/\bvia al llano\b/g, 'autopista llano'], [/\blas americas\b/g, 'americas'], [/\b(?:la |x )circunvalar\b/g, 'circunvalar'], [/\b(?:calle|cll?) del dorado\b/g, 'dorado']];
    for (const [q, s] of sueltos) while ((m = q.exec(t))) nombrada(m.index, m.index + m[0].length, s);
    const q7 = /\bla (septima|decima)\b/g;
    while ((m = q7.exec(t))) if (libre(m.index, m.index + m[0].length)) r.push({ ini: m.index, fin: m.index + m[0].length, claves: ['K' + ORD[m[1]]], etiqueta: 'Carrera ' + ORD[m[1]] });
    return r.sort((a, b) => a.ini - b.ini);
  }

  // ---------- indice de cruces ----------
  /* cruces.json: { v: ["K72|@boyaca", ...], n: {slug: etiqueta}, i: [filas] }
     fila = via (2 car.) y luego por cruce 6 car.: otra via, x, z; base 91, x = n/200-20, z = n/200-22 */
  let ALF = ''; for (let c = 35; c < 127; c++) if (c !== 92) ALF += String.fromCharCode(c);
  function Mapa(cr) {
    const porClave = new Map(), nombres = new Set(Object.keys(cr.n || {}));
    for (const s in cr.n || {}) if (!ETIQ[s]) ETIQ[s] = cr.n[s];
    const V = cr.v.map(s => s.split('|'));
    const pon = (a, b, p) => { let m = porClave.get(a); if (!m) porClave.set(a, m = new Map()); let l = m.get(b); if (!l) m.set(b, l = []); l.push(p); };
    const cod = new Map([...ALF].map((c, i) => [c, i])), lee = (f, j) => cod.get(f[j]) * 91 + cod.get(f[j + 1]);
    for (const f of cr.i) for (let j = 2, A = V[lee(f, 0)]; j < f.length; j += 6) {
      const p = [lee(f, j + 2) / 200 - 20, lee(f, j + 4) / 200 - 22];
      for (const a of A) for (const b of V[lee(f, j)]) { if (a === b) continue; pon(a, b, p); pon(b, a, p); }
    }
    return { porClave, nombres, cr };
  }
  function grupos(ps, r) {
    const g = [];
    for (const p of ps) { const q = g.find(c => dist(c.c, p) < r); if (q) { q.n++; q.c = [q.c[0] + (p[0] - q.c[0]) / q.n, q.c[1] + (p[1] - q.c[1]) / q.n]; } else g.push({ c: p.slice(), n: 1 }); }
    return g;
  }
  const ampliar = cl => { const r = cl.slice(); for (const c of cl) for (const d of DE_NUM[c] || []) if (!r.includes(d)) r.push(d); return r; };
  const famClave = k => k[0] === '@' ? (FAM[k.slice(1)] || 'X') : (k[0] === 'D' ? 'C' : k[0] === 'T' ? 'K' : k[0]);
  function valor(k) {
    const m = /^[CDKT](\d+)([A-Z]?)[A-Z]*(~?)([A-Z]?)([se]*)$/.exec(k); if (!m) return null;
    const v = +m[1] + (m[2] ? (m[2].charCodeAt(0) - 64) / 27 : 0) + (m[3] ? 0.015 : 0);
    return m[5] ? -v : v;
  }

  function ubicarCruce(M, A, B) {
    const ca = ampliar(A.claves), cb = ampliar(B.claves);
    // exacto: primero con las claves dichas, luego con equivalencias
    for (const [x, y] of [[A.claves, B.claves], [ca, cb]]) {
      const ps = [];
      for (const a of x) { const m = M.porClave.get(a); if (m) for (const b of y) if (m.has(b)) ps.push(...m.get(b)); }
      if (!ps.length) continue;
      const g = grupos(ps, 0.2).sort((p, q) => q.n - p.n);
      if (g.length === 1) { const c = g[0].c, p = ps.slice().sort((q, w) => dist(q, c) - dist(w, c))[0]; return { p, precision: ps.every(q => dist(q, p) < 0.15) ? 'exacta' : 'aproximada' }; }
      const maxd = Math.max(...g.map(q => dist(q.c, g[0].c)));
      if (maxd < 0.9) return { p: g[0].c, precision: 'aproximada' };
      return null; // hay dos sitios lejanos con la misma direccion: no se adivina
    }
    // interpolar sobre A con la numeracion vecina, o sobre B
    return interpolar(M, ca, cb) || interpolar(M, cb, ca);
  }
  function interpolar(M, via, otra) {
    const k = otra.find(c => c[0] !== '@'); if (!k) return null;
    const v = valor(k), f = famClave(k);
    const pts = [];
    for (const a of via) {
      const fa = famClave(a); if (fa !== 'X' && fa === f) continue;
      const m = M.porClave.get(a); if (!m) continue;
      for (const [b, ps] of m) if (b[0] !== '@' && famClave(b) === f) { const w = valor(b); if (w !== null && Math.abs(w - v) <= 4 && (w < 0) === (v < 0)) for (const p of ps) pts.push([w, p]); }
    }
    if (!pts.length) return null;
    // con mejor evidencia primero: vecino a cada lado
    const lado = s => pts.filter(q => s * (q[0] - v) >= 0).sort((a, b) => Math.abs(a[0] - v) - Math.abs(b[0] - v));
    const L = lado(-1), R = lado(1);
    let mejor = null;
    for (const a of L.slice(0, 12)) for (const b of R.slice(0, 12)) {
      const d = dist(a[1], b[1]), h = b[0] - a[0];
      if (d > 0.35 * h + 0.35 || d > 1.2) continue;
      const c = h + d; if (!mejor || c < mejor.c) mejor = { c, p: h ? [a[1][0] + (b[1][0] - a[1][0]) * (v - a[0]) / h, a[1][1] + (b[1][1] - a[1][1]) * (v - a[0]) / h] : a[1] };
    }
    if (mejor) return { p: mejor.p, precision: 'aproximada' };
    const u = [...L, ...R].filter(q => Math.abs(q[0] - v) <= 1.05).sort((a, b) => Math.abs(a[0] - v) - Math.abs(b[0] - v));
    if (!u.length) return null;
    const g = grupos(u.map(q => q[1]), 0.6);
    return g.length === 1 ? { p: u[0][1], precision: 'aproximada' } : null;
  }

  // referencia de las salidas de la ciudad: extremo urbano del corredor (siempre 'aproximada')
  const SALIDAS = [
    [['C80', '@medellin'], 'K114', 'K120'], [['C13', '@centenario'], 'K116', 'K128'], [['@autopista sur'], 'K72D', 'K75B'],
    [['@autopista norte', 'K45'], 'C200', 'C222'], [['K7'], 'C187', 'C200']];

  const CON = /^[\s,"”»)]*(?:con|por|x|y|&|#|en|sobre|frente a|cerca de|a la altura de|a la altura del|altura de|altura|esquina|-|\/)?\s*(?:la|el|las|los)?\s*$/;
  const ENTRE = /\bentre\s*(?:la|el|las|los)?\s*$/, HASTA = /^\s*(?:y|hasta|a)\s*(?:la|el|las|los)?\s*$/, DESDE = /\bdesde\s*(?:la|el)?\s*$/;

  const mismaVia = (a, b) => { const y = ampliar(b.claves); return ampliar(a.claves).some(k => y.includes(k)); };
  const cruzan = (a, b) => { const fa = famClave(a.claves[0]), fb = famClave(b.claves[0]); return !mismaVia(a, b) && (fa === 'X' || fb === 'X' || fa !== fb || a.claves[0][0] !== b.claves[0][0]); };

  /* ubicar(texto, contexto?) -> {x, z, hasta?, precision, etiqueta, via, cruce} | null ; via = mencion que manda */
  function ubicarTexto(M, texto, ctx) {
    const ms = menciones(texto, M.nombres), t = bajo(texto);
    const arma = (A, B, r, C, r2) => {
      const o = { x: red(r.p[0]), z: red(r.p[1]), precision: r.precision, via: A, cruce: B, etiqueta: A.etiqueta + (C ? ' entre ' + B.etiqueta + ' y ' + C.etiqueta : ' con ' + B.etiqueta), clave: null };
      if (r2) { o.hasta = [red(r2.p[0]), red(r2.p[1])]; if (r2.precision !== 'exacta') o.precision = 'aproximada'; }
      return o;
    };
    let fallo = null;
    for (let i = 0; i < ms.length - 1; i++) {
      const A = ms[i], B = ms[i + 1], h = t.slice(A.fin, B.ini);
      const C = ms[i + 2];
      if (C && ENTRE.test(h) && h.length < 40 && (HASTA.test(t.slice(B.fin, C.ini)) || C.dePlural)) {
        const r = ubicarCruce(M, A, B), s = ubicarCruce(M, A, C);
        if (r && s) return arma(A, B, r, C, s);
        if (r || s) { const q = arma(A, r ? B : C, r || s); q.precision = 'aproximada'; return q; }
        fallo = fallo || { via: A, etiqueta: A.etiqueta + ' entre ' + B.etiqueta + ' y ' + C.etiqueta }; continue;
      }
      if (C && DESDE.test(h) && h.length < 40 && /^\s*hasta\s*(?:la|el)?\s*$/.test(t.slice(B.fin, C.ini))) {
        const r = ubicarCruce(M, A, B), s = ubicarCruce(M, A, C); if (r && s) return arma(A, B, r, C, s);
      }
      const altura = /\ba la altura de\s*(?:la|el)?\s*$/.test(h) && h.length < 60 && !/[.;]/.test(h);
      if ((CON.test(h) || altura) && cruzan(A, B)) {
        const r = ubicarCruce(M, A, B);
        const hh = C && /^\s*(?:hasta|y)\s*(?:la|el)?\s*$/.test(t.slice(B.fin, C.ini)) && !cruzan(B, C) && !mismaVia(B, C) ? C : null; // "X con Y y Z"
        if (r && hh) { const s = ubicarCruce(M, A, hh); if (s && dist(r.p, s.p) < 3) return arma(A, B, r, hh, s); }
        if (r) return arma(A, B, r);
        fallo = fallo || { via: A, cruce: B, etiqueta: A.etiqueta + ' con ' + B.etiqueta };
      }
    }
    if (fallo) return fallo;
    // placa "Calle 170 No 67 - 51"
    if (ms.length) {
      const A = ms[0], q = /^\s*(?:n[o°º]?\.?|#)\s*(\d{1,3})\s*([a-z]?)\s*(bis)?\s*(?:sur|este)?\s*-\s*\d/i.exec(t.slice(A.fin));
      const f = famClave(A.claves[0]);
      if (q && f !== 'X') { const B = { claves: [(f === 'C' ? 'K' : 'C') + q[1] + q[2].toUpperCase() + (q[3] ? '~' : '') + (f === 'K' && /sur/.test(t.slice(A.fin, A.fin + 25)) ? 's' : '')] }; B.etiqueta = etiquetaClave(B.claves[0]); const r = ubicarCruce(M, A, B); if (r) return Object.assign(arma(A, B, r), { precision: 'aproximada' }); }
    }
    // el parrafo ya decia la via: "Camion varado en la carrera 120"
    if (ctx && ms.length && ms.length < 3) {
      const B = ms[0];
      if (cruzan(ctx, B)) { const r = ubicarCruce(M, ctx, B); if (r) return arma(ctx, B, r); return { via: ctx, cruce: B, etiqueta: ctx.etiqueta + ' con ' + B.etiqueta }; }
    }
    return null;
  }
  function ubicarSalida(M, via) {
    for (const [cl, a, b] of SALIDAS) if (via.claves.some(c => cl.includes(c))) {
      const v = { claves: cl, etiqueta: via.etiqueta }, r = ubicarCruce(M, v, { claves: [a] }), s = ubicarCruce(M, v, { claves: [b] });
      if (r && s) return { x: red(r.p[0]), z: red(r.p[1]), hasta: [red(s.p[0]), red(s.p[1])], precision: 'aproximada', via, salida: true, etiqueta: via.etiqueta };
      if (r || s) { const p = (r || s).p; return { x: red(p[0]), z: red(p[1]), precision: 'aproximada', via, salida: true, etiqueta: via.etiqueta }; }
    }
    return null;
  }

  // ---------- fechas (Bogota = UTC-5 todo el ano) ----------
  const MES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, set: 9, oct: 10, nov: 11, dic: 12, january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
  const NMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const diaBog = d => new Date(d.getTime() - 5 * HORA).toISOString().slice(0, 10);
  const iso = (dia, min) => new Date(Date.parse(dia + 'T00:00:00-05:00') + min * 60000);
  const isoBog = d => new Date(d.getTime() - 5 * HORA).toISOString().slice(0, 19) + '-05:00';
  const ymd = (y, m, d) => { const r = y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'); const q = new Date(r + 'T00:00:00Z'); return isNaN(q) || q.toISOString().slice(0, 10) !== r ? null : r; };
  const masDias = (dia, n) => new Date(Date.parse(dia + 'T00:00:00Z') + n * DIA).toISOString().slice(0, 10);
  // todas las fechas escritas en un texto; sin ano se toma la mas cercana a hoy
  function fechas(txt, hoy) {
    const t = bajo(txt), r = []; let m; const Y = +hoy.slice(0, 4);
    const cerca = (mm, d) => { const c = [Y - 1, Y, Y + 1].map(y => ymd(y, mm, d)).filter(Boolean); return c.sort((a, b) => Math.abs(Date.parse(a) - Date.parse(hoy)) - Math.abs(Date.parse(b) - Date.parse(hoy)))[0] || null; };
    const a = /\b(\d{1,2})\s*(?:de\s+|[•·.\-\/]\s*|\s)(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)[a-z]*\.?(?:\s*(?:del?|,|[•·.\-\/])?\s*(20\d\d))?/g;
    while ((m = a.exec(t))) { const f = m[3] ? ymd(+m[3], MES[m[2]], +m[1]) : cerca(MES[m[2]], +m[1]); if (f) r.push({ f, ini: m.index, fin: m.index + m[0].length }); }
    const b = /\b(january|february|march|april|may|june|july|august|september|october|november|december) (\d{1,2}), (20\d\d)/g;
    while ((m = b.exec(t))) { const f = ymd(+m[3], MES[m[1]], +m[2]); if (f) r.push({ f, ini: m.index, fin: m.index + m[0].length }); }
    const c = /\b(\d{1,2})[.\/](\d{1,2})[.\/](20\d\d)\b/g;
    while ((m = c.exec(t))) { const f = ymd(+m[3], +m[2], +m[1]); if (f) r.push({ f, ini: m.index, fin: m.index + m[0].length }); }
    const e = /\b(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]* (\d{1,2}) del? (20\d\d)/g;
    while ((m = e.exec(t))) { const f = ymd(+m[3], MES[m[1]], +m[2]); if (f) r.push({ f, ini: m.index, fin: m.index + m[0].length }); }
    return r.sort((x, y) => x.ini - y.ini);
  }
  // hora en minutos del dia
  function hora(txt) {
    const t = bajo(txt), m = /(?<![\d.:])(\d{1,2}):(\d{2})\s*(a|p)?\.?\s?(m)?\b/.exec(t);
    if (!m || +m[1] > 23 || +m[2] > 59) return null;
    let h = +m[1]; if (m[3] && m[4]) { if (m[3] === 'p' && h < 12) h += 12; if (m[3] === 'a' && h === 12) h = 0; }
    return h * 60 + +m[2];
  }
  const horaTxt = min => { const h = Math.floor(min / 60) % 24, m = String(Math.floor(min % 60)).padStart(2, '0'); return (h % 12 || 12) + ':' + m + (h < 12 ? ' a. m.' : ' p. m.'); };
  // rango de vigencia escrito ("a partir del 23 de diciembre por un periodo aproximado de un (1) mes")
  const NUM = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, quince: 15 };
  function vigencia(txt, hoy) {
    const t = bajo(txt), fs = fechas(txt, hoy); let ini = null, fin = null;
    for (const f of fs) {
      const antes = t.slice(Math.max(0, f.ini - 45), f.ini);
      if (!ini && /(a partir del?|desde el|desde|inicia(?:ra)? el)\s*(?:dia\s*)?(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s*)?$/.test(antes)) ini = f.f;
      if (/hasta el\s*(?:dia\s*)?(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s*)?$/.test(antes)) fin = f.f;
    }
    let m = /\bdel (\d{1,2}) al (\d{1,2}) de ([a-z]{3})/.exec(t);
    if (m && MES[m[3]]) { const f = fechas(m[2] + ' de ' + m[3], hoy)[0]; if (f) { fin = f.f; ini = ymd(+f.f.slice(0, 4), +f.f.slice(5, 7), +m[1]); } }
    m = /(?:periodo|plazo|duracion|durante|por)\s*(?:de\s+|aproximad[oa]s?\s*(?:de\s+)?)*(\d+|un|una|dos|tres|cuatro|cinco|seis|siete|ocho|quince)\s*(?:\(\d+\)\s*)?(dia|semana|mes)/.exec(t);
    if (ini && !fin && m) { const n = +m[1] || NUM[m[1]]; fin = masDias(ini, n * (m[2] === 'dia' ? 1 : m[2] === 'semana' ? 7 : 31)); }
    if (!ini || !fin) return null;
    return { ini, fin };
  }
  function franja(txt) {
    const t = bajo(txt), m = /(?:de|entre|desde)?\s*las (\d{1,2}):(\d{2})\s*(?:([ap])\.?\s?m\.?)?\s*(?:a|y|hasta)\s*las (\d{1,2}):(\d{2})\s*(?:([ap])\.?\s?m\.?)?/.exec(t);
    if (m) { const h = (a, b, c) => ((+a % 12) + (c ? (c === 'p' ? 12 : 0) : (+a >= 12 ? 12 : 0))) * 60 + +b; return { de: h(m[1], m[2], m[3]), a: h(m[4], m[5], m[6]) }; }
    return /nocturn/.test(t) ? { noche: true, de: 22 * 60, a: 5 * 60 } : null;
  }

  // ---------- noticias ----------
  const CL = [
    ['accidente', /siniestr|accidente|\bchoque|\bchoco|atropell|volcamiento|volcad[oa]|colision/],
    ['manifestacion', /manifestacion|manifestantes|\bmarcha\b|planton|protesta|movilizacion|caravana|rodada|velaton/],
    ['cierre', /\bcierres?\b|cerrad[ao]|bloque(?:o|ad)|paso restringido|via (?:totalmente )?obstruid/],
    ['obra', /\bobras?\b|dano en el pavimento|reparacion|mantenimiento|fresado|hundimiento/],
    ['varado', /\bvarad[oa]|falla mecanica|quedo atravesad/],
    ['desvio', /\bdesvios?\b|desviad[ao]/],
    ['trancon', /congestion|trancon|alto flujo|aumenta (?:el )?trafico|trafico (?:vehicular )?lento|transito (?:vehicular )?lento|represamiento|alto volumen|semaforica|semaforos? (?:apagad|danad)|movilidad reducida/]];
  const FIN = /via (?:ya )?habilitada|habilitad[ao]s? (?:la via|el paso|los|ambos)|habilitando (?:la via|el paso|los|ambos)|se restablece|restablecid[ao]|(?:es|fue|fueron|ha sido|ya) (?:retirad|removid|superad|levantad|despejad|atendid)[ao]s?|finaliz(?:a|an|o|ado|ada)\b|fluye con normalidad|se normaliza|normalizad[ao]|mejoran las condiciones|recuperan las condiciones|reapertura|paso restablecido|levantan? (?:el|la) (?:bloqueo|cierre|manifestacion|protesta)/;
  const NOFIN = /\b(?:aun no|todavia no|no) (?:se )?(?:ha |han |esta )?(?:sido )?(?:restablec|habilit|retirad|superad|finaliz)/;
  const SIGUE = /(?:continua|sigue|persiste|se mantiene|permanece)/;
  const RUIDO = /reversible|vias? alternas?|ruta alterna|busca(?:r)? vias|pico y placa|recomendacion|se recomienda|fotomulta/;
  const CIUDAD = /bogota|ciudad|capital/, SALE = /\b(?:ingreso|ingresos|salida|salidas|entrada)\b/;
  const PIC = /(?=\p{Extended_Pictographic})/u;

  function frases(linea) {
    const s = [];
    for (let p of linea.split(PIC)) {
      p = p.replace(/^[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D♂♀]+/u, '').trim(); if (!p) continue;
      // punto final solo si no es abreviatura
      let ini = 0; const r = /[.!?]\s+(?=[A-ZÁÉÍÓÚ¿¡“"])|[.!?]\s*$/g; let m;
      while ((m = r.exec(p))) { const a = llano(p.slice(ini, m.index)); if (/(?:^|[\s(])(?:av|cra|cr|kr|cl|cll|dg|tv|no|a|p|m|a\. ?m|p\. ?m|autop|sr|dr)$/i.test(a) && m.index + m[0].length < p.length) continue; s.push(p.slice(ini, m.index + 1).trim()); ini = m.index + m[0].length; }
      if (ini < p.length) s.push(p.slice(ini).trim());
    }
    return s.filter(Boolean);
  }

  function entradas(r, hoy, ahora) {
    // corta la pagina en novedades con su propia fecha y hora
    const pub = r.published_at ? (/T00:00:00(\.0+)?Z$/.test(r.published_at) ? r.published_at.slice(0, 10) : isNaN(Date.parse(r.published_at)) ? null : diaBog(new Date(r.published_at))) : null;
    const pubMin = pub && !/T00:00:00(\.0+)?Z$/.test(r.published_at) ? new Date(Date.parse(r.published_at) - 5 * HORA) : null;
    const titulo = limpio(r.title, 300), ft = fechas(titulo, hoy).map(f => f.f);
    const pag = pub || (ft.length === 1 ? ft[0] : null);
    const E = [];
    let cur = null, seccion = null, tuits = false;
    const nueva = (o) => { cur = Object.assign({ fecha: seccion || pag, min: null, lineas: [], plan: !!seccion }, o); E.push(cur); return cur; };
    if (titulo && !/^(noticias|ultimas noticias|movilidad: ultimas|movilidad en bogota: noticias)/.test(bajo(titulo))) { nueva({ min: pubMin ? pubMin.getUTCHours() * 60 + pubMin.getUTCMinutes() : null, minPub: true, titular: true }); if (ft.length) cur.fecha = ft[ft.length - 1]; cur.lineas.push(titulo); }
    for (const h of Array.isArray(r.highlights) ? r.highlights : []) {
      nueva({}); if (seccion) { seccion = null; cur.fecha = pag; cur.plan = false; }
      for (let l of String(h).split(/\n+/)) {
        const enc = /^\s*#{1,6}\s*(.*)$/.exec(l); const cita = /^\s*>/.test(l);
        l = limpio(l.replace(/https?:\/\/\S+/g, ' ').replace(/^\s*(?:#{1,6}|>|[-*]\s)\s*/, '').replace(/[*_]{2,}/g, '')); if (!l) continue;
        const b = bajo(l);
        if (l === '...') continue; // recorte del buscador
        let m;
        if ((m = /^@\w+ (?:(\d+) ?(m|min|h|hs|d)\b|(\w{3} \d{1,2}))/.exec(l))) { tuits = true; nueva({ tuit: true, hace: m[1] ? +m[1] * (m[2][0] === 'h' ? 60 : m[2] === 'd' ? 1440 : 1) : 1e6, enHoras: m[2] && m[2][0] !== 'm', fecha: null }); continue; }
        if (tuits && !cur.tuit) continue;
        if (/^publicado el/.test(b)) { const f = fechas(l, hoy)[0]; if (f) { cur.fecha = f.f; cur.min = null; cur.publicado = true; } continue; }
        const fl = fechas(l, hoy);
        if (fl.length && /^(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo),? )\d{1,2} de [a-z]+(?: de \d{4})?:?$/.test(b)) { seccion = fl[0].f; nueva({}); continue; }
        if (enc) { nueva({ encabezado: true }); if (fl.length === 1) cur.fecha = fl[0].f; cur.lineas.push(l); cur.via = null; continue; }
        if (/^(?:plant[oó]n|marcha|caravana|rodada|evento|concentraci[oó]n|movilizaci[oó]n)[^:]{0,60}:/.test(b) && seccion) { nueva({}); }
        if (/^corte\b/.test(b)) { const v = cur; nueva({ min: hora(l), corte: true }); cur.previa = v.lineas[0]; if (v.fecha) cur.fecha = v.fecha; continue; }
        if (/^(?:actualizacion clave|mi |lu |ma |ju |vi |sa |do )/.test(b) && fl.length && l.length < 90) { nueva({ fecha: fl[0].f, min: hora(l) }); continue; }
        if (/actualizado:|^creado|^publicado por|^foto\b|^por /.test(b) && l.length < 160 && !/calle|carrera|avenida|av\./.test(b)) { continue; }
        if (cita && !/^—|^\s*$/.test(l) && !cur.cita) nueva({ cita: true });
        if (/^—/.test(l)) { if (fl.length) { cur.fecha = fl[0].f; } nueva({}); continue; }
        cur.lineas.push(l);
      }
    }
    return { E: E.filter(e => e.lineas.length), pag, pub };
  }

  const RE_PORT = /\b(portal|estacion(?: de transmilenio)?)\s+((?:[A-ZÁÉÍÓÚÑ0-9][\wáéíóúñ.]*)(?:\s+(?:de|del|la|el|las|los|[A-ZÁÉÍÓÚÑ0-9][\wáéíóúñ.]*)){0,4})/i;

  function leerEntrada(e, M, op) {
    // junta frases que terminan en ':' o listas de corredores
    let fr = []; for (const l of e.lineas) fr.push(...frases(l));
    const u = [];
    for (const f of fr) {
      const solo = menciones(f, M.nombres), pelada = solo.length === 1 && f.length - (solo[0].fin - solo[0].ini) <= 3;
      if (u.length && /:$/.test(u[u.length - 1])) { u[u.length - 1] += ' ' + f; if (pelada) u.lista = true; continue; }
      if (u.length && pelada && u.lista) { u[u.length - 1] += ' ; ' + f; continue; }
      u.lista = false; u.push(f);
    }
    const todo = e.lineas.join(' \n '), bt = bajo(todo);
    if (/reversible/.test(bt)) return [];
    const saleE = SALE.test(bt) && CIUDAD.test(bt);
    let ctx = e.ctxVia || null, ultima = null, primera = null; const hechos = [];
    for (const f of u) {
      const b = bajo(f);
      if (RUIDO.test(b) && !/siniestr|varad/.test(b)) continue;
      const util = f.replace(/v[ií]as? alternas?.*$/i, '');
      const ms = menciones(util, M.nombres), clases = CL.filter(c => c[1].test(b)).map(c => c[0]);
      const fin = FIN.test(b) && !NOFIN.test(b);
      let locs = [];
      const L = ubicarTexto(M, util, ctx && ms.length && !ms.some(m => mismaVia(m, ctx)) ? ctx : null);
      if (L) { locs = [L]; ctx = L.via; }
      else if (ms.length) {
        const dif = ms.filter((m, i) => ms.findIndex(q => mismaVia(q, m)) === i);
        locs = dif.map(m => (saleE && ubicarSalida(M, m)) || { via: m, etiqueta: m.etiqueta }); ctx = dif.length === 1 ? dif[0] : ctx;
      } else {
        const p = op.sitio(util); if (p) locs = [p];
      }
      if (locs.length) { ultima = locs; if (!primera || (primera.x === undefined && locs[0].x !== undefined)) primera = locs[0]; }
      if (!clases.length && !fin) continue;
      let ap = locs; if (!ap.length) ap = ultima || (ctx ? [(saleE && ubicarSalida(M, ctx)) || { via: ctx, etiqueta: ctx.etiqueta }] : []);
      if (!ap.length) { hechos.push({ clases, fin, loc: null, b, f }); continue; }
      // "ya fue retirado, pero el trancon sigue": termina lo varado, sigue el trancon
      const sigue = fin && clases.includes('trancon') && SIGUE.test(b);
      for (const loc of ap) hechos.push({ clases: sigue ? ['trancon'] : clases, fin: fin && !sigue, finVarado: sigue, loc, b, f });
    }
    // lo que se dijo antes de tener ubicacion hereda la primera
    if (primera) for (const h of hechos) if (!h.loc) h.loc = primera;
    return hechos.filter(h => h.loc);
  }

  const mismoSitio = (a, b) => {
    if (a.x !== undefined && b.x !== undefined && !a.salida && !b.salida) return dist([a.x, a.z], [b.x, b.z]) < 0.25;
    if (!a.via || !b.via) return a.etiqueta === b.etiqueta;
    if ((a.cruce && a.x === undefined) || (b.cruce && b.x === undefined)) return a.etiqueta === b.etiqueta;
    return mismaVia(a.via, b.via) && !a.cruce && !b.cruce && !(a.hasta && !a.salida) && !(b.hasta && !b.salida);
  };
  const PRI = ['accidente', 'manifestacion', 'cierre', 'obra', 'varado', 'desvio', 'trancon'];
  const VIGOR = { accidente: 6, varado: 4, trancon: 4, desvio: 12, cierre: 24, obra: 24, manifestacion: 8 }; // horas

  function noticias(res, M, op, fecha) {
    const hoy = diaBog(fecha), ahoraMin = Math.round((fecha.getTime() - iso(hoy, 0).getTime()) / 60000);
    const H = [];
    const paginas = []; const vistos = new Set();
    for (const r of res) { if (!r || typeof r !== 'object') continue; const url = urlSegura(r.url); if (!url || Date.parse(r.published_at) > fecha.getTime() + 10 * 60000) continue; const k = url + '|' + (r.highlights || []).join('|'); if (vistos.has(k)) continue; vistos.add(k); paginas.push({ r, url, ...entradas(r, hoy, fecha) }); }
    const procesa = (p, e, extra) => {
      const texto = e.lineas.join('\n'), vig = vigencia(texto, hoy);
      let vale = e.fecha === hoy, plan = null;
      if (vig) vale = vig.ini <= hoy && hoy <= vig.fin;
      if (e.plan) plan = hora(texto);
      if (!vale) return;
      if (/\bayer\b|\banoche\b/.test(bajo(texto)) && !/\bhoy\b/.test(bajo(texto))) return;
      let min = e.min;
      if (min == null && !vig && !e.plan) { const t = hora(texto); if (t != null && !/pico y placa/.test(bajo(texto))) min = t; }
      if (min == null && !vig && !e.plan && p.pub === hoy) { const d = new Date(Date.parse(p.r.published_at) - 5 * HORA); min = d.getUTCHours() * 60 + d.getUTCMinutes(); e.minPub = true; }
      if (min != null && min > ahoraMin + 5 && !e.plan) min = min - 720 >= 0 && min - 720 <= ahoraMin ? min - 720 : ahoraMin; // "Corte 7:47 p. m." a las 10 a. m. = errata
      for (const h of leerEntrada(e, M, op)) H.push(Object.assign(h, { min, plan, esPlan: e.plan, vig, franja: vig || /cierre/.test(h.b) ? franja(texto) : null, url: p.url, fuente: op.medio(p.url), texto: bajo(texto), minPub: e.minPub }, extra));
    };
    // contexto entre cortes seguidos de una misma nota
    for (const p of paginas) for (const e of p.E) if (!e.tuit) procesa(p, e);
    // espejos de X: sin fecha propia. Solo sirven si una de sus notas coincide con algo ya confirmado hoy
    for (const p of paginas) {
      const T = p.E.filter(e => e.tuit); if (!T.length) continue;
      let base = null;
      for (const e of T) {
        if (e.enHoras) continue; const m = hora(e.lineas.join(' ')); if (m == null || m > ahoraMin) continue;
        if (leerEntrada(e, M, op).some(h => !h.fin && h.loc.cruce && H.some(q => !q.fin && q.loc.cruce && mismoSitio(q.loc, h.loc) && q.clases[0] === h.clases[0] && q.min != null && Math.abs(q.min - m) < 180))) { base = m + e.hace; break; }
      }
      if (base == null) continue;
      for (const e of T) { const est = base - e.hace; if (est < 0) continue; e.fecha = hoy; const m = hora(e.lineas.join(' ')); e.min = m != null && Math.abs(m - est) < 90 ? m : est; procesa(p, e); }
    }
    // juntar
    const items = [], fines = H.filter(h => h.fin || h.finVarado);
    for (const h of H) {
      if (h.fin || !h.clases.length) continue;
      const c = PRI.find(q => h.clases.includes(q));
      // "congestion por camion varado": manda la causa; con obras/cierre queda como cierre
      const t = h.esPlan && /manifestacion/.test(h.clases.join()) ? 'manifestacion' : c;
      const g = items.find(i => mismoSitio(i.loc, h.loc) && (i.clase === t || (i.loc.x !== undefined && !i.loc.salida)));
      if (g) { g.h.push(h); if (PRI.indexOf(t) < PRI.indexOf(g.clase)) g.clase = t; if (g.loc.x === undefined && h.loc.x !== undefined) g.loc = h.loc; }
      else items.push({ clase: t, loc: h.loc, h: [h] });
    }
    const vivos = items.filter(i => {
      const dur = i.h.filter(h => !h.vig && !h.esPlan);
      const ult = Math.max(...i.h.map(h => h.min == null ? -1 : h.min));
      const acabo = fines.some(f => {
        if (f.min != null && ult >= 0 && f.min < ult) return false;
        if (f.finVarado || (f.clases.includes('varado') && !f.loc.cruce)) return i.clase === 'varado' && i.loc.via && f.loc.via && mismaVia(i.loc.via, f.loc.via);
        if (!mismoSitio(f.loc, i.loc)) return false;
        return !f.clases.length || f.clases.some(c => i.h.some(h => h.clases.includes(c))) || !!f.loc.cruce;
      });
      if (acabo) return false;
      if (dur.length === i.h.length && ult >= 0 && ahoraMin - ult > VIGOR[i.clase] * 60) return false;
      if (i.h.every(h => h.esPlan) && i.h[0].plan != null && ahoraMin - i.h[0].plan > 6 * 60) return false;
      return true;
    });
    // un trancon de corredor sobra si ya hay otro del mismo corredor
    return vivos.map(i => itemNoticia(i, hoy, ahoraMin));
  }

  const cierra = d => d.length ? d.join('. ').replace(/\.\. /g, '. ').replace(/\.?$/, '.') : '';
  const plural = (n, a, b) => n === 1 ? a : b;
  function itemNoticia(i, hoy, ahoraMin) {
    const t = i.h.map(h => h.b).join(' '), et = i.loc.etiqueta, ub = i.loc.x !== undefined;
    const vig = i.h.map(h => h.vig).find(Boolean), fr = i.h.map(h => h.franja).find(Boolean), plan = i.h.find(h => h.esPlan);
    const det = []; let tit, tipo = i.clase;
    const m = /\b(un|1|dos|2|tres|3) carril(?:es)?/.exec(t), car = m && !/exclusivo/.test(t) ? { un: 1, dos: 2, tres: 3 }[m[1]] || +m[1] : 0;
    const sufijo = car ? ': ' + (car === 1 ? 'un carril afectado' : car + ' carriles afectados') : '';
    if (tipo === 'accidente') tit = 'Accidente en ' + et + sufijo;
    else if (tipo === 'varado') { const v = /\b(camion|bus|tractocamion|volqueta|taxi|carro|buseta)\b/.exec(t); tit = (v ? mayus(v[1] === 'camion' ? 'camión' : v[1] === 'tractocamion' ? 'tractocamión' : v[1]) : 'Vehículo') + ' varad' + (v && /volqueta|buseta/.test(v[1]) ? 'a' : 'o') + ' en ' + et + sufijo; tipo = 'trancon'; }
    else if (tipo === 'trancon') tit = /semaf/.test(t) ? 'Falla de semáforos en ' + et : 'Trancón en ' + (i.loc.salida ? 'la salida por ' : '') + et;
    else if (tipo === 'cierre') tit = (/cierre total/.test(t) ? 'Cierre total' : /bloqueo/.test(t) && !/cierre/.test(t) ? 'Bloqueo' : 'Cierre') + (fr && (fr.noche || fr.de >= 20 * 60) ? ' nocturno' : '') + ' en ' + et;
    else if (tipo === 'obra') tit = (/pavimento|hundimiento/.test(t) ? 'Daño en la vía en ' : 'Obras en ') + et + sufijo;
    else if (tipo === 'desvio') tit = 'Desvío en ' + et;
    else { const q = /\b(planton|marcha|caravana|rodada|velaton)\b/.exec(plan ? plan.texto : t); tit = (q ? { planton: 'Plantón', marcha: 'Marcha', caravana: 'Caravana', rodada: 'Rodada', velaton: 'Velatón' }[q[1]] : 'Manifestación') + ' en ' + et; }
    if (tipo !== 'manifestacion' && i.h.some(h => h.clases.includes('trancon')) && i.clase !== 'trancon') det.push('Hay congestión en el sector');
    const s = /sentido (norte|sur|oriente|occidente)\s*(?:[-–—→]|a|hacia el)\s*(norte|sur|oriente|occidente)/.exec(t);
    if (/ambos sentidos/.test(t)) det.push('Afecta los dos sentidos'); else if (s) det.push('Sentido ' + s[1] + '–' + s[2]);
    if (i.clase === 'accidente') { const q = [['motociclist|motociclet|\\bmoto\\b', 'moto'], ['automovil|camioneta|carro', 'carro'], ['\\bbus\\b', 'bus'], ['camion\\b|tractocamion', 'camión'], ['taxi', 'taxi'], ['cicl(?:ista|as)|bicicleta', 'bicicleta'], ['peaton', 'peatón']].filter(z => new RegExp(z[0]).test(t)).map(z => z[1]); if (q.length) det.push('Involucra: ' + q.join(', ')); if (/fallecid|muert/.test(t)) det.push('Reportan una víctima fatal'); }
    if (/metro/.test(i.h.map(h => h.texto).join(' ')) && /cierre|obra/.test(i.clase)) det.push('Por obras del Metro');
    if (vig) det.push('Vigente del ' + diaTxt(vig.ini) + ' al ' + diaTxt(vig.fin) + ' (aprox.)');
    let activo = true;
    if (fr) { activo = fr.de <= fr.a ? ahoraMin >= fr.de && ahoraMin < fr.a : ahoraMin >= fr.de || ahoraMin < fr.a; det.push(fr.noche ? 'Solo en horario nocturno' : 'De ' + horaTxt(fr.de) + ' a ' + horaTxt(fr.a)); }
    if (plan && plan.plan != null) { det.push('Programada para las ' + horaTxt(plan.plan)); activo = ahoraMin >= plan.plan; }
    const con = i.h.filter(h => h.min != null), mins = (con.some(h => !h.minPub) ? con.filter(h => !h.minPub) : con).map(h => h.min), min = mins.length ? Math.max(...mins) : plan && plan.plan != null ? plan.plan : null;
    if (mins.length) det.push('Reportado a las ' + horaTxt(min));
    if (ub && i.loc.precision === 'aproximada') det.push('Ubicación aproximada');
    // fuente: primero la oficial
    const f = i.h.slice().sort((a, b) => op_of(b.url) - op_of(a.url))[0], ot = new Set(i.h.map(h => h.fuente)); ot.delete(f.fuente);
    if (ot.size) det.push('También: ' + [...ot].slice(0, 3).join(', '));
    const o = { tipo: ub ? tipo : 'aviso', clase: tipo, titulo: tit, detalle: cierra(det), precision: ub ? i.loc.precision : null, hora: min != null ? isoBog(iso(hoy, min)) : null, activo, fuente: { nombre: f.fuente, url: f.url } };
    if (ub) { o.x = i.loc.x; o.z = i.loc.z; if (i.loc.hasta) o.hasta = i.loc.hasta; }
    return o;
  }
  const op_of = u => /bogota\.gov\.co|movilidadbogota|gobiernobogota|transmilenio/.test(u) ? 2 : /teapaw|nitter|lado\.mx/.test(u) ? 0 : 1;
  const diaTxt = f => +f.slice(8) + ' de ' + NMES[+f.slice(5, 7) - 1];
  const MEDIOS = [[/movilidadbogota\.gov/, 'Secretaría de Movilidad'], [/gobiernobogota\.gov/, 'Secretaría de Gobierno'], [/bogota\.gov\.co/, 'Portal Bogotá'], [/eltiempo/, 'El Tiempo'], [/infobae/, 'Infobae'], [/elespectador/, 'El Espectador'], [/noticiascaracol/, 'Noticias Caracol'], [/caracol\.com/, 'Caracol Radio'], [/bluradio/, 'Blu Radio'], [/minuto60/, 'Minuto60'], [/minuto30/, 'Minuto30'], [/citytv/, 'Citytv'], [/semana\.com/, 'Semana'], [/rcnradio/, 'RCN Radio'], [/noticiasrcn/, 'Noticias RCN'], [/wradio/, 'W Radio'], [/teapaw|nitter|twitter|\/\/x\.com/, 'Bogotá Tránsito en X']];
  const medio = u => { for (const [r, n] of MEDIOS) if (r.test(u)) return n; try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return 'web'; } };

  // ---------- TransMilenio ----------
  function codigos(r) { // "K542 Est. Modelia || G542 Metrovivienda" -> K542, G542
    const c = limpio(r.route_code, 12), n = String(r.route_name || '').match(/\b[A-Z]{1,2}\d{1,3}[A-Z]?\b/g);
    return n && n.length && c.length > 4 && n.every(k => c.endsWith(k.replace(/^\D+/, ''))) ? [...new Set(n)] : [c];
  }
  function alertas(d, M, op, fecha) {
    const L = []; const corte = d.as_of && !isNaN(Date.parse(d.as_of)) ? new Date(d.as_of) : fecha;
    for (const a of d.alerts || []) {
      const per = (a.active_periods || [])[0] || {}, ini = Date.parse(per.start), fin = Date.parse(per.end);
      if (ini > fecha.getTime() + HORA) continue;                       // aun no empieza
      if (fin && fecha.getTime() - fin > 12 * HORA) continue;            // rezago viejo
      const cab = limpio(a.header, 120), b = bajo(cab), ps = [], noms = [];
      const desc = String(a.description || '').split('\\');
      (a.stops || []).forEach((s, i) => {
        let n = limpio(s.name, 80);
        if (/^\d+-\d+$/.test(n)) { const q = desc.find(z => z.includes(n)); if (q) n = limpio(q.split('_')[0]); }
        noms.push(n); ps.push(op.paradas(n));
      });
      let A = ps[0] || [], B = ps[1] || [], p = null, q = null;
      for (const u of A) for (const v of B) if (!p || dist(u, v) < dist(p, q)) { p = u; q = v; }
      if (!p) { const s = A.length ? A : B; if (s.length === 1) p = s[0]; }
      let dud = !q; if (p && q && dist(p, q) > 3.5) { p = q = null; } // homonimos: no se adivina
      const tipo = /cierre/.test(b) ? 'cierre' : /obra/.test(b) ? 'obra' : /manifest|marcha|bloqueo/.test(b) ? 'manifestacion' : /accident|siniest|choque/.test(b) ? 'accidente' : 'desvio';
      const vias = menciones(cab.replace(/(\d)([A-Za-z]{3,})/g, '$1 $2').replace(/([A-Za-z]{3,})(\d)/g, '$1 $2').replace(/\b(?:1\s*)?(?:era|primera|1ra) de mayo/i, 'Av. Primero de Mayo'), M.nombres);
      const nom = noms.filter((n, i) => noms.indexOf(n) === i);
      L.push({ tipo, p, q: q && dist(p, q) > 0.03 ? q : null, dud, nom, via: vias[0] ? vias[0].etiqueta : null, patio: /patio|salida de la y\b/.test(b), rutas: a.routes || [], ini, url: urlSegura(a.url) || 'https://www.transmilenio.gov.co/', fin });
    }
    // agrupar: misma via nombrada cerca, mismo par de paraderos o tramos pegados
    const G = [];
    const medioDe = l => l.q ? [(l.p[0] + l.q[0]) / 2, (l.p[1] + l.q[1]) / 2] : l.p;
    const junto = (a, b) => (a.nom.slice().sort().join() === b.nom.slice().sort().join()) || (a.p && b.p && ((a.via === b.via && dist(medioDe(a), medioDe(b)) < 0.6) || (a.via && a.via === b.via && dist(medioDe(a), medioDe(b)) < 3) || (a.nom.some(n => b.nom.includes(n)) && dist(medioDe(a), medioDe(b)) < 1.5)));
    for (const l of L) { const g = G.filter(x => x.some(y => junto(y, l))); if (!g.length) G.push([l]); else { g[0].push(l); for (const x of g.slice(1)) { g[0].push(...x); G.splice(G.indexOf(x), 1); } } }
    return G.map(g => {
      const orden = ['accidente', 'manifestacion', 'cierre', 'obra', 'desvio'], tipo = orden.find(t => g.some(l => l.tipo === t));
      const base = g.filter(l => l.p).sort((a, b) => (b.tipo === tipo) - (a.tipo === tipo) || (b.q ? 1 : 0) - (a.q ? 1 : 0) || b.ini - a.ini)[0] || g[0];
      const raw = [...new Set(g.flatMap(l => l.rutas.map(r => limpio(r.route_code, 12))).filter(Boolean))], vis = [...new Set(g.flatMap(l => l.rutas.flatMap(codigos)).filter(Boolean))];
      const bn = n => limpio(n.replace(/^Br\.\s*/, 'barrio ').replace(/^Pq\.\s*/, 'parque ').replace(/^AV\.?\s/, 'Av. ').replace(/\bRes\b\.?/, 'residencial'), 45);
      const tramo = base.nom.length > 1 ? 'entre ' + bn(base.nom[0]) + ' y ' + bn(base.nom[1]) : 'cerca de ' + bn(base.nom[0] || 'la vía');
      const via = g.map(l => l.via).find(Boolean), N = { cierre: 'Cierre', obra: 'Desvío por obras', desvio: 'Desvío', manifestacion: 'Desvío por manifestación', accidente: 'Desvío por accidente' }[tipo];
      const h = Math.max(...g.map(l => l.ini || 0)), det = [plural(vis.length, 'Ruta ', 'Rutas ') + vis.join(', ')];
      if (via) det.push('Cambia el recorrido ' + tramo);
      if (g.every(l => l.patio)) det.push('Movimiento de entrada o salida de patio');
      if (g.length > 1) det.push(g.length + ' reportes del mismo sector');
      if (h) det.push('Registrado ' + (diaBog(new Date(h)) === diaBog(fecha) ? 'a las ' + horaTxt((h - iso(diaBog(new Date(h)), 0)) / 60000) : 'el ' + diaTxt(diaBog(new Date(h)))) + '; TransMilenio lo mantiene publicado');
      if (base.p && base.dud) det.push('Ubicación aproximada');
      const o = { tipo: base.p ? tipo : 'aviso', clase: tipo, titulo: N + (via ? ' en ' + via + ': ' : ' ' + tramo + ': ') + plural(vis.length, 'ruta ', 'rutas ') + vis.slice(0, 4).join(', ') + (vis.length > 4 ? '…' : ''), detalle: cierra(det), precision: base.p ? (base.dud ? 'aproximada' : 'exacta') : null, hora: h ? isoBog(new Date(h)) : null, activo: true, fuente: { nombre: 'TransMilenio', url: base.url }, rutas: raw };
      if (base.p) { o.x = red(base.p[0]); o.z = red(base.p[1]); if (base.q) o.hasta = [red(base.q[0]), red(base.q[1])]; }
      return o;
    });
  }

  // ---------- lluvia ----------
  const titular = s => s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(])([a-záéíóúñ])/g, (m, a, b) => a + b.toUpperCase()) : s.replace(/[A-ZÁÉÍÓÚÑ]{3,}/g, w => w[0] + w.slice(1).toLowerCase());
  function lluvia(d, fecha) {
    const f = { nombre: 'IDIGER, red de lluvia', url: 'https://www.idiger.gov.co/' };
    const S = (d.stations || []).filter(s => { const t = Date.parse(s.updated_at); return !t || Math.abs(fecha.getTime() - t) < 3 * HORA; });
    const ll = S.filter(s => s.raining === true && Number.isFinite(+s.latitude) && Number.isFinite(+s.longitude) && s.latitude);
    const u = Math.max(0, ...S.map(s => Date.parse(s.updated_at) || 0)), h = u ? isoBog(new Date(u)) : null;
    if (!S.length) return [];
    if (!ll.length) return [{ tipo: 'aviso', clase: 'lluvia', titulo: 'No llueve en Bogotá en este momento', detalle: 'Ninguna de las ' + S.length + ' estaciones al día reporta lluvia.', precision: null, hora: h, activo: true, fuente: f }];
    return ll.map(s => { const [x, z] = aXZ(+s.longitude, +s.latitude), mm = +s.rain_mm || 0; return { tipo: 'lluvia', clase: 'lluvia', titulo: 'Llueve en ' + titular(limpio(s.station, 50)), detalle: (mm ? mm + ' mm en la última medición. ' : '') + 'Acumulado de hoy: ' + (+s.accumulated_today_mm || 0) + ' mm.', x, z, mm, precision: 'exacta', hora: s.updated_at && !isNaN(Date.parse(s.updated_at)) ? isoBog(new Date(s.updated_at)) : null, activo: true, fuente: f }; });
  }

  // ---------- eventos ----------
  const SEDE = /(?:Centro Felicidad|Parque|Plaza|Plazoleta|Teatro|Biblioteca(?: P[uú]blica)?|Museo|Planetario|Cinemateca|Auditorio|Movistar Arena|Coliseo|Estadio|Jard[ií]n Bot[aá]nico|Galer[ií]a|Maloka|Corferias|Monserrate|Casa)(?:\s+(?:de|del|la|el|las|los|[A-ZÁÉÍÓÚÑ][\wáéíóúñ]*)){0,6}/g;
  function eventos(d, M, op, fecha) {
    const hoy = diaBog(fecha), ahoraMin = (fecha.getTime() - iso(hoy, 0).getTime()) / 60000, r = [], ya = new Set();
    for (const e of d.results || []) {
      if (!e || !e.start_date || e.start_date > hoy || (e.end_date || e.start_date) < hoy) continue;
      const nombre = limpio(e.title, 140); if (!nombre || ya.has(bajo(nombre))) continue; ya.add(bajo(nombre));
      const hm = s => { const m = /^(\d{1,2}):(\d{2})/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
      const a = hm(e.start_time), b = hm(e.end_time); if (b != null && a != null && b > a && ahoraMin > b) continue;
      let p = null, sede = limpio(e.venue, 80), prec = 'exacta';
      if (sede) p = op.lugar(sede);
      if (!p && e.address) { const q = ubicarTexto(M, limpio(e.address, 160)); if (q && q.x !== undefined) { p = { x: q.x, z: q.z }; prec = q.precision; } else p = op.lugar(limpio(e.address, 160)); }
      if (!p && !sede) {
        const c = (nombre.match(SEDE) || []).map(s => s.replace(/\s+(?:de|del|la|el|las|los)$/i, '')).filter(s => s.includes(' ') || /maloka|corferias|monserrate|planetario|cinemateca/i.test(s));
        for (const s of c) { p = op.lugar(s); if (p) { sede = s; prec = 'aproximada'; break; } }
        const m = !p && /\b(?:El|La) (Tunal|Sim[oó]n Bol[ií]var|Campin|Camp[ií]n)\b/.exec(nombre); if (m) { p = op.lugar('Parque El ' + m[1]) || op.lugar('Parque ' + m[1]) || op.lugar(m[0]); if (p) { sede = 'sector ' + m[1]; prec = 'aproximada'; } }
      }
      const det = [];
      if (sede) det.push('Lugar: ' + sede); else if (!p) det.push('La agenda no indica el lugar');
      if (a != null) det.push('Desde las ' + horaTxt(a));
      det.push((e.end_date || e.start_date) === e.start_date ? 'Solo hoy' : 'Hasta el ' + diaTxt(e.end_date));
      if (e.free === true) det.push('Entrada gratis');
      if (p && prec === 'aproximada') det.push('Ubicación aproximada');
      const o = { tipo: p ? 'evento' : 'aviso', clase: 'evento', titulo: palabras(nombre, 14), detalle: cierra(det), precision: p ? prec : null, hora: a != null ? isoBog(iso(hoy, a)) : null, activo: a == null || ahoraMin >= a, fuente: { nombre: 'Agenda de Bogotá', url: urlSegura(e.official_url) || 'https://bogota.gov.co/que-hacer' } };
      if (p) { o.x = red(p.x); o.z = red(p.z); }
      r.push(o);
    }
    return r;
  }

  // ---------- modulo ----------
  function crear(cfg) {
    cfg = cfg || {};
    const M = Mapa(cfg.cruces || { v: [], n: {}, i: [] });
    const num = v => typeof v === 'number' && isFinite(v);
    const op = {
      medio,
      // acepta [x,z] o, si hay homonimos, una lista [[x,z],...] (asi se elige la pareja mas cercana)
      paradas(n) { let r = null; for (const q of [n, n.replace(/^(?:Br|Pq)\.\s*/, '')]) { try { r = cfg.paradas ? cfg.paradas(q) : null; } catch (e) { r = null; } if (r && r.length) break; } if (!r || !r.length) return []; return Array.isArray(r[0]) ? r.filter(p => num(p[0]) && num(p[1])) : num(r[0]) && num(r[1]) ? [r] : []; },
      lugar(t) { let r = null; try { r = cfg.lugares ? cfg.lugares(t) : null; } catch (e) { r = null; } return r && num(r.x) && num(r.z) ? { x: r.x, z: r.z } : null; },
      sitio(f) {
        let m = RE_PORT.exec(f);
        if (m) { const n = limpio(m[2], 50).replace(/\s+(?:de|del|la|el|las|los)$/i, ''); const nm = (/^portal/i.test(m[1]) ? 'Portal ' : '') + n, p = op.paradas(nm); if (p.length === 1) return { x: red(p[0][0]), z: red(p[0][1]), precision: 'aproximada', etiqueta: nm }; }
        for (const s of (f.match(SEDE) || [])) { const n = s.replace(/\s+(?:de|del|la|el|las|los)$/i, ''); if (!n.includes(' ') && !/maloka|corferias|monserrate/i.test(n)) continue; const p = op.lugar(n); if (p) return { x: red(p.x), z: red(p.z), precision: 'aproximada', etiqueta: n }; }
        return null;
      }
    };
    function ubicar(texto, contexto) {
      const c = contexto ? menciones(contexto, M.nombres)[0] : null, r = ubicarTexto(M, limpio(texto, 500), c);
      if (!r || r.x === undefined) return null;
      const o = { x: r.x, z: r.z, precision: r.precision, etiqueta: r.etiqueta }; if (r.hasta) o.hasta = r.hasta; return o;
    }
    async function leer(llamar, fecha) {
      fecha = fecha instanceof Date && !isNaN(fecha) ? fecha : new Date();
      const hoy = diaBog(fecha), dt = +hoy.slice(8) + ' de ' + NMES[+hoy.slice(5, 7) - 1] + ' de ' + hoy.slice(0, 4), errores = [];
      const pide = async (n, a, que, campo) => { try { const r = await llamar(n, a); if (r && Array.isArray(r[campo])) return r; } catch (e) { /* sigue abajo */ } errores.push('No se pudo leer: ' + que); return null; };
      const [al, ll, ag, n1, n2, n3] = await Promise.all([
        pide('transmilenio_alerts', {}, 'alertas de TransMilenio', 'alerts'),
        pide('idiger_sab_rainfall', {}, 'lluvia', 'stations'),
        pide('bogota_agenda_events_search', { per_page: 100, from_date: hoy, to_date: hoy }, 'agenda de eventos', 'results'),
        pide('web_search', { query: 'Bogotá movilidad hoy ' + dt + ' cierre vial bloqueo accidente trancón TransMilenio', limit: 15 }, 'noticias de movilidad', 'results'),
        pide('web_search', { query: 'novedades viales Bogotá en vivo ' + dt + ' siniestro vial vehículo varado carril', limit: 15 }, 'novedades viales', 'results'),
        pide('web_search', { query: 'manifestaciones cierres viales Bogotá ' + dt, limit: 10 }, 'cierres y manifestaciones', 'results')]);
      const items = [], corre = (que, f) => { try { items.push(...f()); } catch (e) { errores.push('No se pudo interpretar: ' + que); } };
      if (n1 || n2 || n3) corre('noticias', () => noticias([n1, n2, n3].flatMap(n => n ? n.results : []), M, op, fecha));
      if (al) corre('alertas de TransMilenio', () => alertas(al, M, op, fecha));
      if (ll) corre('lluvia', () => lluvia(ll, fecha));
      if (ag) corre('agenda', () => eventos(ag, M, op, fecha));
      return { cuando: isoBog(fecha), items, errores };
    }
    return { leer, ubicar };
  }
  return { crear, _: { ALF, menciones, slug, SINON, ETIQ, aXZ, dist, valor } };
});
