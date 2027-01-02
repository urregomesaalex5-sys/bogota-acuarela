/* Núcleo de rutas y tráfico, sin pantalla. Trabaja con el horario publicado: cada viaje, cada parada.
   Distancias en km, tiempos en segundos desde medianoche. */
(function (raiz) {
  const PIE = 1000 / 1.15 * 1.25;            // s por km en línea recta caminando (1,15 m/s y 25 % de rodeo)
  const SENS = { troncal: .35, dual: .7, transmicable: 0 };   // cuánto le pega un trancón a cada sistema (los demás, 1)
  const DIAS = ['we', 'sa', 'su'];
  function azar(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  function preparar(meta, buf) {
    const A = {}; let o = 0;
    for (const [n, s, l] of meta.arr) { A[n] = n === 'ei' || n === 'vi' ? new Int32Array(buf, o, l) : n === 'ep' || n === 'vp' ? new Int16Array(buf, o, l) : s === 1 ? new Uint8Array(buf, o, l) : new Uint16Array(buf, o, l); o += Math.ceil(s * l / 4) * 4; }
    const [X0, X1, Z0, Z1] = meta.caja, ax = v => X0 + v / 65535 * (X1 - X0), az = v => Z0 + v / 65535 * (Z1 - Z0);
    const nS = meta.par.length, sx = new Float32Array(nS), sz = new Float32Array(nS);
    for (let i = 0; i < nS; i++) { sx[i] = ax(A.par[2 * i]); sz[i] = az(A.par[2 * i + 1]); }
    const nE = A.en.length, e0 = new Uint32Array(nE + 1); for (let i = 0; i < nE; i++) e0[i + 1] = e0[i] + A.en[i];
    const ex = new Float32Array(e0[nE]), ez = new Float32Array(e0[nE]), ec = new Float32Array(e0[nE]), eL = new Float32Array(nE);
    for (let i = 0; i < nE; i++) { let L = 0, X = A.ei[2 * i], Z = A.ei[2 * i + 1]; for (let k = e0[i]; k < e0[i + 1]; k++) { X += A.ep[2 * k]; Z += A.ep[2 * k + 1]; ex[k] = X / 20000; ez[k] = Z / 20000; if (k > e0[i]) L += Math.hypot(ex[k] - ex[k - 1], ez[k] - ez[k - 1]); ec[k] = L; } eL[i] = Math.max(L, 1e-4); }
    const rutas = meta.rutas.map(([codigo, nombre, sistema], id) => ({ id, codigo, nombre, sistema, pat: [], sens: SENS[sistema] ?? 1 }));
    const pats = []; let p = 0, q = 0; const t = [0, 0, 0];
    for (let i = 0; i < A.pr.length; i++) {
      const n = A.pn[i], P = { id: i, r: rutas[A.pr[i]], s: A.ps.subarray(p, p + n), o: A.po.subarray(p, p + n), e: A.pe.subarray(q, q + n - 1), v: [] };
      DIAS.forEach((d, j) => { const c = A[d + 'c'][i]; P.v.push({ s: A[d + 's'].subarray(t[j], t[j] + c), k: A[d + 'k'].subarray(t[j], t[j] + c) }); t[j] += c; });
      p += n; q += n - 1; P.r.pat.push(P); pats.push(P);
    }
    // paradas a menos de 380 m a pie
    const G = new Map(), K = (a, b) => a * 4096 + b, cel = i => [Math.floor((sx[i] + 40) / .4), Math.floor((sz[i] + 40) / .4)];
    for (let i = 0; i < nS; i++) { const k = K(...cel(i)); (G.get(k) || G.set(k, []).get(k)).push(i); }
    const cerca = (x, z, R) => { const r = [], a = Math.floor((x + 40) / .4), b = Math.floor((z + 40) / .4), m = Math.ceil(R / .4); for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) for (const s of G.get(K(a + i, b + j)) || []) { const d = Math.hypot(sx[s] - x, sz[s] - z); if (d <= R) r.push([s, d]); } return r; };
    const pie = Array.from({ length: nS }, (_, i) => cerca(sx[i], sz[i], .38).filter(w => w[0] !== i));
    const pasa = Array.from({ length: nS }, () => []); pats.forEach(P => { for (let j = 0; j < P.s.length; j++) pasa[P.s[j]].push([P.id, j]); });
    const c = { meta, nS, sx, sz, e0, ex, ez, ec, eL, ew: Float32Array.from(A.ew, v => v / 1e4), nE, rutas, pats, pie, pasa, cerca, dia: 0, trancones: [], extra: new Float32Array(nE), eR: new Uint16Array(nE) };
    c.eh = Float32Array.from(A.eh, v => (v & 63) / 4000); c.et = Uint8Array.from(A.eh, v => v >> 7); c.eo = Uint8Array.from(A.eh, v => v >> 6 & 1); c.ey = Float32Array.from(A.ey, v => v / 16000);
    pats.forEach(P => P.e.forEach(e => c.eR[e] = P.r.id)); trancar(c, []); return c;
  }
  // cada trancón frena los tramos que pasan a menos de ~1 km
  function trancar(c, T) {
    c.trancones = T; c.extra.fill(0);
    if (T.length) for (let e = 0; e < c.nE; e++) { const a = c.e0[e], b = c.e0[e + 1]; let m = 0; for (let k = a; k < b; k++) { let s = 0; for (const t of T) { const x = c.ex[k] - t.x, z = c.ez[k] - t.z, d = x * x + z * z; if (d > 5) continue; if (t.dx !== undefined) { const i = Math.min(k, b - 2), dx = c.ex[i + 1] - c.ex[i], dz = c.ez[i + 1] - c.ez[i]; if (dx * t.dx + dz * t.dz < .7 * Math.hypot(dx, dz)) continue; } s += (t.f || 2.6) * Math.exp(-d / .5); } m += s; } c.extra[e] = m / (b - a) * c.rutas[c.eR[e]].sens; }
    for (const P of c.pats) { const a = P.a || (P.a = new Float32Array(P.s.length)); let s = 0; a[0] = 0; for (let j = 1; j < a.length; j++) { s += (P.o[j] - P.o[j - 1]) * (1 + c.extra[P.e[j - 1]]); a[j] = s; } }
  }
  // cuánto se alarga cada ruta a esa hora según su propio horario, frente a su hora más suelta
  function pulso(c, P, seg) { const V = P.v[c.dia]; if (!V.s.length) return null; let lo = 0, hi = V.s.length; const x = seg / 2; while (lo < hi) { const m = (lo + hi) >> 1; V.s[m] < x ? lo = m + 1 : hi = m; } return V.k[Math.min(V.s.length - 1, lo)] / 100; }
  function activos(c, seg, f) { for (const P of c.pats) { const V = P.v[c.dia], D = P.a[P.a.length - 1]; for (let i = 0; i < V.s.length; i++) { const s = V.s[i] * 2; if (s > seg) break; const u = (seg - s) / (V.k[i] / 100); if (u < D) f(P, u, V.k[i] / 100, i); } } }
  // tramo y avance dentro del recorrido: u en segundos del patrón
  function donde(P, u, r) { let a = 0, b = P.a.length - 1; while (b - a > 1) { const m = (a + b) >> 1; P.a[m] <= u ? a = m : b = m; } r.j = a; r.e = P.e[a]; r.f = Math.min(1, (u - P.a[a]) / Math.max(1, P.a[a + 1] - P.a[a])); return r; }
  function punto(c, e, f, r) { const L = f * c.ec[c.e0[e + 1] - 1]; let a = c.e0[e], b = c.e0[e + 1] - 1; while (b - a > 1) { const m = (a + b) >> 1; c.ec[m] <= L ? a = m : b = m; } const d = c.ec[b] - c.ec[a], q = d > 0 ? (L - c.ec[a]) / d : 0; r.x = c.ex[a] + (c.ex[b] - c.ex[a]) * q; r.z = c.ez[a] + (c.ez[b] - c.ez[a]) * q; r.dx = c.ex[b] - c.ex[a]; r.dz = c.ez[b] - c.ez[a]; r.h = c.eh[a] + (c.eh[b] - c.eh[a]) * q; r.t = c.et[a]; r.o = c.eo[a]; r.y = c.ey[a] + (c.ey[b] - c.ey[a]) * q; return r; }

  /* RAPTOR: por rondas (una por bus tomado) sobre viajes reales. de/a = [[parada, segundos a pie], ...] */
  function buscar(c, de, seg, a, { rondas = 4, veto = null } = {}) {
    const INF = 1e9, n = c.nS, mejor = new Float32Array(n).fill(INF), tau = [new Float32Array(n).fill(INF)], pad = [new Map()];
    let marca = new Set(); for (const [s, w] of de) if (seg + w < mejor[s]) { mejor[s] = tau[0][s] = seg + w; pad[0].set(s, { t: 'pie', min: w, de: -1, a: s }); marca.add(s); }
    const meta = new Map(a || []); let fin = INF, finR = -1, finS = -1; const llegada = () => { for (const [s, w] of meta) { const k = tau.length - 1, v = tau[k][s] + w; if (v < fin - 1) { fin = v; finR = k; finS = s; } } }; if (a) llegada();
    const res = [];
    for (let k = 1; k <= rondas && marca.size; k++) {
      const T = tau[k - 1].slice(), pa = new Map(), Q = new Map(); tau.push(T); pad.push(pa);
      for (const s of marca) for (const [p, j] of c.pasa[s]) if (!veto || !veto.has(c.pats[p].r.id)) { const x = Q.get(p); if (x === undefined || j < x) Q.set(p, j); }
      const nueva = new Set(), prev = tau[k - 1];
      for (const [p, j0] of Q) {
        const P = c.pats[p], V = P.v[c.dia], m = V.s.length; if (!m) continue; let viaje = -1, sube = -1;
        for (let j = j0; j < P.s.length; j++) {
          const s = P.s[j];
          if (viaje >= 0) { const t = V.s[viaje] * 2 + P.a[j] * V.k[viaje] / 100; if (t < Math.min(mejor[s], fin)) { T[s] = mejor[s] = t; pa.set(s, { t: 'bus', p, i: viaje, de: sube, a: j }); nueva.add(s); } }
          const L = prev[s] + (k > 1 ? 60 : 20); if (L < INF && (viaje < 0 || L <= V.s[viaje] * 2 + P.a[j] * V.k[viaje] / 100)) {
            let lo = 0, hi = m; const x = (L - P.a[j] * 2.6) / 2; while (lo < hi) { const q = (lo + hi) >> 1; V.s[q] < x ? lo = q + 1 : hi = q; }
            while (lo < m && V.s[lo] * 2 + P.a[j] * V.k[lo] / 100 < L) lo++;
            if (lo < m && (viaje < 0 || V.s[lo] * 2 + P.a[j] * V.k[lo] / 100 < V.s[viaje] * 2 + P.a[j] * V.k[viaje] / 100)) { viaje = lo; sube = j; }
          }
        }
      }
      for (const s of [...nueva]) for (const [w, d] of c.pie[s]) { const t = T[s] + d * PIE; if (pa.get(s)?.t === 'bus' && t < Math.min(mejor[w], fin)) { T[w] = mejor[w] = t; pa.set(w, { t: 'pie', min: d * PIE, de: s, a: w }); nueva.add(w); } }
      marca = nueva; if (a) { const antes = fin; llegada(); if (fin < antes) res.push([finR, finS, fin]); }
    }
    if (!a) return mejor;
    return res.map(([k, s, f]) => { const t = []; let r = k, x = s, ult = 0; if (meta.get(s) > 1) t.unshift({ t: 'pie', seg: meta.get(s), de: s, a: -2 });
      for (let g = 0; g < 30 && x >= 0; g++) { while (r > 0 && !pad[r].has(x)) r--; const d = pad[r].get(x); if (!d) break; if (d.t === 'pie') { if (d.min > 1) t.unshift({ t: 'pie', seg: d.min, de: d.de, a: d.a }); if (d.de < 0) break; x = d.de; } else { const P = c.pats[d.p], V = P.v[c.dia]; t.unshift({ t: 'bus', p: d.p, i: d.i, de: d.de, a: d.a, sale: V.s[d.i] * 2 + P.a[d.de] * V.k[d.i] / 100, llega: V.s[d.i] * 2 + P.a[d.a] * V.k[d.i] / 100 }); x = P.s[d.de]; r--; } }
      return { tramos: t, fin: f, buses: t.filter(q => q.t === 'bus').length }; });
  }
  const accesos = (c, x, z, R = .75) => { let q = c.cerca(x, z, R); for (let r = R; !q.length && r < 4; r *= 1.7) q = c.cerca(x, z, r * 1.7); return q.map(([s, d]) => [s, d * PIE]); };

  /* 300 viajes simulados: cada bus sale un poco antes o después de lo programado y corre más o menos rápido.
     Si uno pierde el transbordo, espera el siguiente de esa ruta. La variación crece con la congestión. */
  function predecir(c, o, seg, veces = 300) {
    const rnd = azar(11), nor = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(6.28318 * rnd()), T = [];
    for (let v = 0; v < veces; v++) {
      let t = seg; const dia = nor() * .5;
      for (const q of o.tramos) {
        if (q.t === 'pie') { t += q.seg * (.88 + .24 * rnd()); continue; }
        const P = c.pats[q.p], V = P.v[c.dia]; let ex = 0; for (let j = q.de; j < q.a; j++) ex += c.extra[P.e[j]]; ex /= Math.max(1, q.a - q.de);
        const des = (60 + 130 * Math.min(1.5, ex) + (P.r.sens > .9 ? 100 : 20)), sal = i => V.s[i] * 2 + P.a[q.de] * V.k[i] / 100;
        let i = q.i, ok = false; while (i > 0 && sal(i - 1) > t - 60) i--;
        for (; i < V.s.length && i < q.i + 12; i++) { const s = sal(i) + 25 + dia * des + nor() * des; if (s >= t) { t = s; ok = true; break; } }
        if (!ok) t += 900;
        t += (P.a[q.a] - P.a[q.de]) * V.k[Math.min(i, V.k.length - 1)] / 100 * Math.exp((.045 + .09 * Math.min(1.5, ex) + (P.r.sens > .9 ? .05 : 0)) * (dia + nor() * .85));
      }
      T.push(t - seg);
    }
    T.sort((a, b) => a - b); return { p10: T[veces * .1 | 0], p50: T[veces >> 1], p90: T[veces * .9 | 0] };
  }
  /* Rutas directas: todo bus que pase a menos de 1,6 km a pie de A y de B, sin importar si otra combinación llega antes */
  function directas(c, A, B, seg) {
    const de = new Map(c.cerca(A.x, A.z, 1.6).map(q => [q[0], q[1] * PIE])), a = new Map(c.cerca(B.x, B.z, 1.2).map(q => [q[0], q[1] * PIE])), v = new Set(), R = new Map();
    for (const s of de.keys()) for (const [p] of c.pasa[s]) { if (v.has(p)) continue; v.add(p); const P = c.pats[p], V = P.v[c.dia], n = P.s.length; if (!V.s.length) continue; let sub = [];
      for (let j = 0; j < n; j++) { const s2 = P.s[j]; if (a.has(s2)) for (const i of sub) { const w = de.get(P.s[i]), w2 = a.get(s2), x = seg + w + 20; for (let q = 0; q < V.s.length; q++) { const k = V.k[q] / 100, t = V.s[q] * 2 + P.a[i] * k; if (t < x) continue; const ll = V.s[q] * 2 + P.a[j] * k, fin = ll + w2, val = fin + (w + w2) * .5, o = R.get(P.r.codigo); if (t - x < 3600 && (!o || val < o.val)) R.set(P.r.codigo, { val, fin, buses: 1, tramos: [{ t: 'pie', seg: w, de: -1, a: P.s[i] }, { t: 'bus', p, i: q, de: i, a: j, sale: t, llega: ll }, { t: 'pie', seg: w2, de: s2, a: -2 }].filter(q => q.t === 'bus' || q.seg > 1) }); break; } }
        if (de.has(s2)) { sub.push(j); if (sub.length > 6) sub = sub.sort((x, y) => de.get(P.s[x]) - de.get(P.s[y])).slice(0, 6); } } }
    return [...R.values()].sort((x, y) => x.val - y.val).slice(0, 4);
  }
  const marcar = L => { if (!L.length) return; const m = f => L.reduce((x, y) => f(y) < f(x) ? y : x); m(x => x.p50).rapida = 1; m(x => x.p90).segura = 1; const d = L.reduce((x, y) => y.buses < x.buses || y.buses === x.buses && y.p50 < x.p50 ? y : x); if (L.some(x => x.buses > d.buses)) d.directa = 1; L[0].comoda = 1; };
  // incomodidad en segundos: cada transbordo cuesta 5 min y caminar pesa la mitad más
  const pena = o => { const w = o.tramos.reduce((s, q) => s + (q.t === 'pie' ? q.seg : 0), 0); return o.p50 + Math.max(0, o.buses - 1) * 300 + w * .5; };
  function opciones(c, A, B, seg, n = 5) {
    const recto = Math.hypot(A.x - B.x, A.z - B.z), R = Math.min(1.3, Math.max(.75, recto * .4)), de = accesos(c, A.x, A.z, R), a = accesos(c, B.x, B.z, Math.min(R, 1)), sal = [], vis = new Set();
    const buses = o => o.tramos.filter(t => t.t === 'bus'), clave = o => buses(o).map(t => c.pats[t.p].r.codigo).join('>');
    const mete = l => { let u = null; for (const o of l) { const k = clave(o); if (!k) continue; u = o; if (vis.has(k)) continue; vis.add(k); sal.push(Object.assign(o, predecir(c, o, seg))); } return u; };
    const largo = o => c.pats[buses(o).sort((x, y) => (y.llega - y.sale) - (x.llega - x.sale))[0].p].r.id;
    mete(directas(c, A, B, seg)); let u = mete(buscar(c, de, seg, a)); const veto = new Set(); for (let i = 0; i < 5 && u; i++) { veto.add(largo(u)); u = mete(buscar(c, de, seg, a, { veto })); }
    mete(buscar(c, de, seg, a, { rondas: 2 }));
    if (recto < 2.2) sal.push({ tramos: [{ t: 'pie', seg: recto * PIE, de: -1, a: -2 }], buses: 0, p10: recto * PIE * .9, p50: recto * PIE, p90: recto * PIE * 1.12 });
    if (!sal.length) return []; sal.forEach(o => o.pena = pena(o)); sal.sort((x, y) => x.pena - y.pena);
    // de las que se parecen mucho (misma ruta principal y casi el mismo tiempo) queda la mejor
    const mejor = Math.min(...sal.map(x => x.p50)), L = []; for (const o of sal) { if (o.p50 > mejor * 1.6 + 420) continue; if (o.buses && L.some(q => q.buses && largo(q) === largo(o) && q.p50 <= o.p50 + 240)) continue; if (L.length < n) L.push(o); }
const rap = sal.reduce((x, y) => y.p50 < x.p50 ? y : x); if (!L.includes(rap)) { const i = L.findIndex(q => q.buses && rap.buses && largo(q) === largo(rap)); if (i >= 0) L[i] = rap; else L[L.length - 1] = rap; L.sort((x, y) => x.pena - y.pena); }
    marcar(L); return L;
  }
  /* Con dos fotos de los buses reales mide cuántos minutos de horario avanzan por minuto de reloj, por partes del recorrido */
  function ritmoReal(c, q, F0, F1) {
    const P = c.pats[q.p], k = P.v[c.dia].k[q.i] / 100, pts = [], KX = 111.32 * Math.cos(GEO.lat * Math.PI / 180), R = [], T = x => Date.parse(x) / 60000, nom = [...P.s].map(s => c.meta.par[s]);
    P.e.forEach((e, j) => { const L = c.eL[e]; for (let i = c.e0[e]; i < c.e0[e + 1]; i++) pts.push([c.ex[i], c.ez[i], (P.a[j] + (P.a[j + 1] - P.a[j]) * c.ec[i] / L) * k / 60, j]); });
    const donde_ = v => { const x = (v.longitude - GEO.lon) * KX, z = -(v.latitude - GEO.lat) * 110.57, js = nom.indexOf(v.stop_name); if (js < 0) return null; let d = .15, t = null; for (const p of pts) { if (Math.abs(p[3] + 1 - js) > 1) continue; const g = Math.hypot(p[0] - x, p[1] - z); if (g < d) { d = g; t = p[2]; } } return t; };
    for (const v of F0) { const w = F1.find(w => w.vehicle_id === v.vehicle_id && w.trip_id === v.trip_id); if (!w) continue; const dt = T(w.reported_at) - T(v.reported_at), a = donde_(v), b = donde_(w); if (dt < .7 || a === null || b === null || b < a - 1) continue; R.push([a, b, dt]); }
    const t0 = P.a[q.de] * k / 60, t1 = P.a[q.a] * k / 60; let nuevo = 0, n = 0; const m = Math.max(1, Math.round((t1 - t0) / 12)); for (let i = 0; i < m; i++) { const x0 = t0 + (t1 - t0) * i / m, x1 = t0 + (t1 - t0) * (i + 1) / m; let av = 4, mi = 4; for (const [a, b, dt] of R) { const u = (a + b) / 2; if (u > x0 - 4 && u < x1 + 4) { av += b - a; mi += dt; n++; } } nuevo += (x1 - x0) / Math.min(2, Math.max(.5, av / mi)); }
    return R.length ? { min: nuevo, antes: t1 - t0, buses: R.length, n } : null;
  }
  function conVivo(c, L, fotos) { // fotos: código → [primera, segunda]
    for (const o of L) { let d = 0, n = 0; for (const q of o.tramos) if (q.t === 'bus') { const f = fotos.get(c.pats[q.p].r.codigo); q.real = f && f[0] && f[1] ? ritmoReal(c, q, f[0], f[1]) : null; if (q.real && q.real.n) { d += (q.real.min - q.real.antes) * 60; n++; } } if (o.vivo !== undefined) { o.p10 -= o.vivo; o.p50 -= o.vivo; o.p90 -= o.vivo; } o.vivo = d; o.medidas = n; o.p10 += d; o.p50 += d; o.p90 += d; o.pena = pena(o); delete o.rapida; delete o.segura; delete o.directa; delete o.comoda; }
    L.sort((x, y) => x.pena - y.pena); marcar(L); return L; }
  /* La mejor manera de llegar usando una ruta pedida: hasta el bus con cualquier combinación, y desde él hasta B */
  function con(c, A, B, seg, es) {
    const pie = accesos(c, A.x, A.z, 1.3), a = accesos(c, B.x, B.z, 1), T1 = new Float32Array(c.nS).fill(1e9), sal = []; for (const [x, w] of pie) T1[x] = seg + w;
    for (const [T, previo] of [[T1, 0], [buscar(c, pie, seg, null, { rondas: 1 }), 1]]) {
      const lle = new Map(); for (const r of c.rutas) if (es(r)) for (const P of r.pat) { const V = P.v[c.dia]; let q = -1, i = -1; for (let j = 0; j < P.s.length; j++) { const x = P.s[j]; if (q >= 0) { const t = V.s[q] * 2 + P.a[j] * V.k[q] / 100, o = lle.get(x); if (!o || t < o.t) lle.set(x, { t, P, i, j, q }); } const t0 = T[x] + (previo ? 60 : 20); if (t0 < 1e8) for (let k = 0; k < V.s.length; k++) if (V.s[k] * 2 + P.a[j] * V.k[k] / 100 >= t0) { if (q < 0 || V.s[k] < V.s[q]) { q = k; i = j; } break; } } }
      if (!lle.size) continue; for (const l of buscar(c, [...lle].map(([x, o]) => [x, o.t - seg]), seg, a, { rondas: 2 }).concat(a.filter(([x]) => lle.has(x)).map(([x, w]) => ({ tramos: [{ t: 'pie', seg: lle.get(x).t - seg, de: -1, a: x }, { t: 'pie', seg: w, de: x, a: -2 }] })))) {
        const o = lle.get(l.tramos[0].a); if (!o || l.tramos[0].de !== -1) continue; const { P, i, j, q } = o; if (P.a[j] - P.a[i] < 240) continue; const S = P.s[i], V = P.v[c.dia], k = V.k[q] / 100, w = pie.find(y => y[0] === S); let an = null; if (w && T1[S] <= V.s[q] * 2 + P.a[i] * k) an = [{ t: 'pie', seg: w[1], de: -1, a: S }]; else { const b = buscar(c, pie, seg, [[S, 0]], { rondas: 1 }); if (b.length) an = b[b.length - 1].tramos; } if (!an) continue;
        const x = { tramos: [...an, { t: 'bus', p: P.id, i: q, de: i, a: j, sale: V.s[q] * 2 + P.a[i] * k, llega: o.t }, ...l.tramos.slice(1)].filter(y => y.t === 'bus' || y.seg > 1) }; x.buses = x.tramos.filter(y => y.t === 'bus').length; Object.assign(x, predecir(c, x, seg)); x.pena = pena(x); sal.push(x); } }
    const m = sal.length && sal.reduce((x, y) => y.pena < x.pena ? y : x); return m && m.p50 < 4 * 3600 ? m : null; }
  /* Punto de encuentro: a dónde llegan todos con el menor tiempo para quien más se demora */
  function encuentro(c, gente, seg, lugares) {
    const M = gente.map(g => buscar(c, accesos(c, g.x, g.z), seg, null, { rondas: 3 }));
    return lugares.map(l => { const ac = c.cerca(l.x, l.z, .9), t = gente.map((g, i) => { let m = Math.hypot(g.x - l.x, g.z - l.z) * PIE; for (const [s, d] of ac) m = Math.min(m, M[i][s] - seg + d * PIE); return m; }); return { l, t, max: Math.max(...t), sum: t.reduce((a, b) => a + b, 0) }; }).filter(r => r.max < 3 * 3600).sort((a, b) => (a.max + a.sum / gente.length * .5) - (b.max + b.sum / gente.length * .5));
  }
  /* Monta un bus reportado por GPS en el recorrido de su ruta: v = {x, z, cod, nom, sig}. Devuelve {P, j, g, d}: tramo, fracción de distancia y separación en km */
  const llano = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let porCod = null; function encarrila(c, v, antes) {
    if (!porCod || porCod.c !== c) { porCod = new Map(); porCod.c = c; for (const r of c.rutas) (porCod.get(r.codigo) || porCod.set(r.codigo, []).get(r.codigo)).push(r); c.parL = c.meta.par.map(llano); }
    let m = null, mc = .5; const sig = llano(v.sig), nom = llano(v.nom);
    for (const r of porCod.get(v.cod) || []) { const otra = nom && !llano(r.nombre).includes(nom) ? .06 : 0; for (const P of r.pat) { const n = P.v[c.dia].s.length, base = otra + (n ? .02 / (1 + n / 20) : .05) + (antes && antes.P === P ? -.05 : 0);
      for (let j = 0; j < P.e.length; j++) { const e = P.e[j], a = c.e0[e], b = c.e0[e + 1], pn = sig ? (c.parL[P.s[j + 1]] === sig ? 0 : c.parL[P.s[j]] === sig || (j + 2 < P.s.length && c.parL[P.s[j + 2]] === sig) ? .03 : .12) : 0; if (base + pn >= mc) continue;
        for (let k = a + 1; k < b; k++) { const x = c.ex[k - 1], z = c.ez[k - 1], dx = c.ex[k] - x, dz = c.ez[k] - z, l = dx * dx + dz * dz, f = l > 0 ? Math.min(1, Math.max(0, ((v.x - x) * dx + (v.z - z) * dz) / l)) : 0, d = Math.hypot(x + dx * f - v.x, z + dz * f - v.z), q = d + base + pn; if (q < mc) { mc = q; const L = c.ec[b - 1]; m = { P, j, g: L > 0 ? (c.ec[k - 1] + (c.ec[k] - c.ec[k - 1]) * f) / L : 0, d }; } } } } }
    return m && m.d < .15 ? m : null; }
  const api = { preparar, encarrila, trancar, pulso, activos, donde, punto, buscar, accesos, predecir, directas, con, conVivo, ritmoReal, opciones, encuentro, azar, PIE };
  if (typeof module !== 'undefined') module.exports = api; else raiz.Nucleo = api;
})(this);
