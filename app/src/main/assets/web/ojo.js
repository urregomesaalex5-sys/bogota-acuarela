/* El Ojo: a qué velocidad van las calles, medida con buses reales. Compara dónde iba cada bus en una lectura y dónde va en la siguiente.
   Solo guarda velocidad por pedazo de calle. Nada de personas, placas ni recorridos de nadie. */
(function (raiz, f) { const m = f(); if (typeof module === 'object' && module.exports) module.exports = m; else raiz.OjoMide = m; })(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  'use strict';
  const R = .08, PASO = .02, VIDA = 330, RUMBO = ['el oriente', 'el suroriente', 'el sur', 'el suroccidente', 'el occidente', 'el noroccidente', 'el norte', 'el nororiente'];
  function crea(c) {
    const cel = new Map(), antes = new Map(), acum = new Map(), eV = new Float32Array(c.nE), eR = new Float32Array(c.nE); let eI = null, eK, eL, T = 0, primera = 0, res = null, usados = new Set();
    const tron = e => c.rutas[c.eR[e]].sistema === 'troncal' ? 1 : 0;
    // cada pedazo de calle: cuadro de 80 m, hacia dónde va y si es carril de TransMilenio
    const clave = (x, z, o, tr) => ((Math.floor((x + 40) / R) * 1400 + Math.floor((z + 40) / R)) * 8 + o) * 2 + tr;
    const anda = (e, d0, d1, f) => { const a = c.e0[e], b = c.e0[e + 1] - 1, tot = c.ec[b] || 1, k = c.eL[e] / tot; let i = a, d = d0; const tr = tron(e); while (d < d1 - 1e-7) { const h = Math.min(PASO, d1 - d), L = (d + h / 2) / k; while (i < b - 1 && c.ec[i + 1] <= L) i++; const dx = c.ex[i + 1] - c.ex[i], dz = c.ez[i + 1] - c.ez[i], l = c.ec[i + 1] - c.ec[i], q = l > 0 ? (L - c.ec[i]) / l : 0; f(clave(c.ex[i] + dx * q, c.ez[i] + dz * q, Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) & 7, tr), h, c.ex[i] + dx * q, c.ez[i] + dz * q); d += h; } };
    const indice = () => { eI = new Uint32Array(c.nE + 1); const K = [], L = []; for (let e = 0; e < c.nE; e++) { eI[e] = K.length; let u = -1; anda(e, 0, c.eL[e], (k, h) => { if (k === u) L[L.length - 1] += h; else { K.push(k); L.push(h); u = k; } }); } eI[c.nE] = K.length; eK = Uint32Array.from(K); eL = Float32Array.from(L); };
    const largo = P => { let a = acum.get(P.id); if (!a) { a = new Float32Array(P.e.length + 1); for (let j = 0; j < P.e.length; j++) a[j + 1] = a[j] + c.eL[P.e[j]]; acum.set(P.id, a); } return a; };
    const suma = (k, x, z, t, d, id, n) => { let q = cel.get(k); if (!q) cel.set(k, q = { k, x, z, t: 0, d: 0, n: 0, h: T, ids: new Map() }); const g = Math.exp(-(T - q.h) / VIDA); q.t = q.t * g + t; q.d = q.d * g + d; q.n = q.n * g + n; q.h = T; q.ids.set(id, T); };
    // segundos que cuesta pasar por el pedazo: tiempo gastado ahí entre las veces que pasó un bus
    const pasos = q => { let n = 0; for (const h of q.ids.values()) n += Math.exp(-(T - h) / VIDA); return Math.max(q.d / R, n, .05); }, veces = q => q.d > .004 && q.t * R / q.d <= 90 ? q.d / R : q.d > .004 ? Math.min(pasos(q), q.t / 90 < q.d / R ? q.d / R : q.t / 90) : pasos(q), cuesta = q => q.t / veces(q);
    // lo que costaría según el horario de esos mismos buses; si apenas entraron, se completa el pedazo
    const debe = q => { const p = veces(q); return q.d > .004 ? q.n / q.d * R : q.vr ? R / q.vr * 3600 : q.n / p; };
    /** L = [{id, viaje, P, j, g, ts, esp}] con ts en segundos; k(P) = qué tan cargado viene el horario a esta hora. Devuelve cuántos buses sirvieron para medir. */
    function lee(L, ahora, k) {
      T = ahora; if (!eI) indice(); let n = 0; usados = new Set(); const vistos = new Set();
      for (const { id, viaje, P, j, g, ts, esp } of L) { const a = largo(P), s = a[j] + g * c.eL[P.e[j]], v = antes.get(id); vistos.add(id);
        if (!v || v.viaje !== viaje || v.P !== P) { antes.set(id, { viaje, P, s, ts, j, g, q: ts, s0: s }); continue; } const dt = ts - v.ts; if (dt < 20) continue; const ds = s - v.s; if (Math.abs(s - v.s0) > .03) { v.s0 = s; v.q = ts; }
        const quieto = ts - v.q, ini = v.s, sirve = dt <= 210 && ds > -.04 && ds / dt * 3600 < 85 && !esp && ini > .3 && s < a[a.length - 1] - .3 && quieto < 420; const kk = k ? k(P) || 1 : 1, porKm = i => (P.o[i + 1] - P.o[i]) * kk / Math.max(.01, c.eL[P.e[i]]); const j0 = v.j; Object.assign(v, { s, ts, j, g }); if (!sirve) continue; n++; usados.add(id);
        if (ds < .03) { anda(P.e[j], Math.max(0, Math.min(c.eL[P.e[j]], s - a[j]) - 1e-3), Math.min(c.eL[P.e[j]], s - a[j]) || 1e-3, (w, h, x, z) => { const d = Math.max(0, ds); suma(w, x, z, dt, d, id, d * porKm(j)); cel.get(w).vr = Math.min(70, 3600 / porKm(j)); }); continue; }
        for (let i = j0; i <= j; i++) anda(P.e[i], i === j0 ? Math.max(0, ini - a[i]) : 0, i === j ? s - a[i] : c.eL[P.e[i]], (w, h, x, z) => suma(w, x, z, dt * h / ds, h, id, h * porKm(i))); }
      for (const [id, v] of antes) if (!vistos.has(id) && T - v.ts > 600) antes.delete(id); for (const [k, q] of cel) { for (const [i, h] of q.ids) if (T - h > 600) q.ids.delete(i); if (!q.ids.size) cel.delete(k); }
      if (!primera) primera = T; return n;
    }
    /** Junta lo medido por tramo de ruta y busca los trancones. */
    function evalua() {
      eV.fill(0); eR.fill(0); let tr = 0, tm = 0, km = 0, kl = 0; const malos = new Set(), vis = new Set();
      if (eI) for (let e = 0; e < c.nE; e++) { let t = 0, n = 0, L = 0, Lm = 0; for (let i = eI[e]; i < eI[e + 1]; i++) { const q = cel.get(eK[i]), h = eL[i]; L += h; if (q) { t += cuesta(q) * h / R; n += debe(q) * h / R; Lm += h; } } const ex = t - n; if (!Lm || (Lm / L < .4 && ex < 80)) continue;
        const v = Math.min(70, Lm / t * 3600); eV[e] = v; eR[e] = n / t; const lento = v < 14 && t > n * 1.5 && ex > 40; if (lento) for (let i = eI[e]; i < eI[e + 1]; i++) if (cel.has(eK[i])) malos.add(eK[i]); }
      for (const q of cel.values()) { const t = cuesta(q); tm += t; tr += debe(q); km += R; if (R / t * 3600 < 9) kl += R; }
      return res = { t: T, km, ritmo: tm ? tr / tm : 0, lento: km ? kl / km : 0, buses: usados.size, trancones: grupos(malos), desde: primera };
    }
    function grupos(malos) { const vis = new Set(), o = [];
      for (const k0 of malos) { if (vis.has(k0)) continue; vis.add(k0); const pila = [k0], G = []; while (pila.length) { const k = pila.pop(); G.push(cel.get(k)); const tr = k & 1, oc = (k >> 1) & 7, w = Math.floor(k / 16), a = Math.floor(w / 1400), b = w % 1400; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const d of [0, 1, 7]) { const n = (((a + i) * 1400 + b + j) * 8 + ((oc + d) & 7)) * 2 + tr; if (malos.has(n) && !vis.has(n)) { vis.add(n); pila.push(n); } } }
        const ids = new Set(); let x0 = 99, x1 = -99, z0 = 99, z1 = -99, t = 0, n = 0, sx = 0, sz = 0, w = 0; const oc = new Float32Array(8); let peor = G[0], cp = 0; for (const q of G) { const cu = cuesta(q), nr = debe(q); q.ids.forEach((h, i) => ids.add(i)); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z); t += cu; n += nr; const p = Math.max(0, cu - nr) + 1e-3; oc[(q.k >> 1) & 7] += p; w += p; sx += q.x * p; sz += q.z * p; if (cu > cp) { cp = cu; peor = q; } }
        const km = Math.max(R, Math.hypot(x1 - x0, z1 - z0)), v = R * G.length / t * 3600, vr = R * G.length / n * 3600, min = (km / v - km / vr) * 60; let r = 0; oc.forEach((p, i) => { if (p > oc[r]) r = i; }); if (ids.size < 2 || min < .7) continue; let cx = peor, d = 9; for (const q of G) { const h = Math.hypot(q.x - sx / w, q.z - sz / w); if (h < d) { d = h; cx = q; } }
        o.push({ x: cx.x, z: cx.z, km, v, vr, min, buses: ids.size, o: r, hacia: RUMBO[r], tr: peor.k & 1 }); }
      return o.sort((a, b) => b.min * Math.sqrt(b.buses) - a.min * Math.sqrt(a.buses)); }
    /** Lo medido más cerca de un punto. */
    function en(x, z, m) { let b = null, d = m; for (const q of cel.values()) { const h = Math.hypot(q.x - x, q.z - z); if (h < d) { d = h; b = q; } } if (!b) return null; const L = [...cel.values()].filter(q => (q.k & 15) === (b.k & 15) && Math.hypot(q.x - b.x, q.z - b.z) < .2); let t = 0; L.forEach(q => t += cuesta(q)); const ids = new Set(L.flatMap(q => [...q.ids.keys()])); return { x: b.x, z: b.z, v: Math.min(70, R * L.length / t * 3600), vr: Math.min(70, R * L.length / L.reduce((s, q) => s + debe(q), 0) * 3600), buses: ids.size, hace: Math.max(0, T - Math.max(...L.map(q => q.h))), o: (b.k >> 1) & 7, hacia: RUMBO[(b.k >> 1) & 7], tr: b.k & 1 }; }
    // para el planeador: el trancón frena solo ese sentido y suma los minutos que se midieron
    const para = () => (res?.trancones || []).filter(q => !q.tr).slice(0, 10).map(q => { const a = q.o * Math.PI / 4; return { x: q.x, z: q.z, f: Math.min(5, q.min / 60 * q.vr / 1.25), dx: Math.cos(a), dz: Math.sin(a), medido: 1 }; });
    const olvida = () => { cel.clear(); antes.clear(); eV.fill(0); primera = 0; T = 0; res = null; };
    return { lee, evalua, en, para, olvida, eV, eR, get res() { return res; }, get lecturas() { return primera; } };
  }
  /** Tráfico simulado: buses del horario frenados donde diga T = [{x, z, r, f, dx, dz}]. Sirve para probar y para la demostración. */
  function simula(c, N, seg, T, veces = 14, cada = 45, azar = Math.random) {
    const B = [], dd = {}; N.activos(c, seg, (P, u, k, i) => { if (azar() < .8) B.push({ id: P.id + '.' + i, viaje: '' + i, P, u, k, r: azar() * 20 }); }); const o = [];
    const lento = (e, f) => { const a = c.e0[e], b = c.e0[e + 1] - 1, i = Math.min(b - 1, a + Math.floor((b - a) * f)); let m = 1; for (const q of T) { const d = Math.hypot(c.ex[i] - q.x, c.ez[i] - q.z); if (d > q.r) continue; const dx = c.ex[i + 1] - c.ex[i], dz = c.ez[i + 1] - c.ez[i]; if (q.dx === undefined || (dx * q.dx + dz * q.dz) / (Math.hypot(dx, dz) || 1) > .7) m = Math.max(m, q.f * (c.rutas[c.eR[e]].sistema === 'troncal' && !q.tr ? .15 : 1)); } return m; };
    for (let v = 0; v < veces; v++) { const L = []; for (const b of B) { const fin = b.P.a[b.P.a.length - 1]; for (let s = 0; s < cada; s += 9) { if (b.u >= fin) break; N.donde(b.P, b.u, dd); b.u += 9 / b.k / Math.max(1, lento(dd.e, dd.f)); } if (b.u >= fin) continue; N.donde(b.P, b.u, dd); L.push({ id: b.id, viaje: b.viaje, P: b.P, j: dd.j, g: Math.min(1, Math.max(0, dd.f + (azar() - .5) * .02 / Math.max(.1, c.eL[dd.e]))), ts: v * cada + 1, esp: 0 }); } o.push(L); }
    return o;
  }
  return { crea, simula, RUMBO };
});
