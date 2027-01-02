/* Sangre: el cerebro en Blood (cerebro.wasm) con la misma forma que el JavaScript.
   Va después de los originales, que siguen de respaldo: mientras el wasm no esté, o si una llamada falla,
   responde el original y nadie lo nota. */
(function (raiz) {
  'use strict';
  const LLENO = 0xffffffff, enc = new TextEncoder();
  let X = null, muerta = false, red = null;   // red = {c, meta, buf, asa}
  const falla = e => { muerta = true; console.warn('sangre: sigo en JavaScript', e); };

  /* ---------- la memoria del wasm ----------
     Las entradas de cada llamada se apilan en bloques que se reutilizan. Ninguna vista se guarda entre llamadas:
     cuando la memoria crece (memory.grow) las viejas quedan vacías. */
  let bloques = [], actual = 0, usado = 0, salida = 0, cabe = 1 << 14;
  const aparta = n => { const p = X.blood_alloc(n, 16) >>> 0; if (!p) throw Error('sin memoria'); return p; };
  function sitio(n) {
    while (actual < bloques.length && usado + n > bloques[actual].n) { actual++; usado = 0; }
    if (actual === bloques.length) { const t = Math.max(1 << 16, n); bloques.push({ p: aparta(t), n: t }); usado = 0; }
    const p = bloques[actual].p + usado; usado += n + 15 & ~15; return p;
  }
  const limpia = () => { actual = 0; usado = 0; };
  const mete = (T, a) => { const p = sitio(a.length * T.BYTES_PER_ELEMENT); new T(X.memory.buffer, p, a.length).set(a); return [p, a.length]; };
  const f64 = a => mete(Float64Array, a), u8 = a => mete(Uint8Array, a);
  // textos seguidos; sus largos en bytes quedan en `largos`
  function textos(l, largos) {
    const p = sitio(l.reduce((n, s) => n + 3 * s.length, 0)), v = new Uint8Array(X.memory.buffer); let at = p;
    for (const s of l) { const n = enc.encodeInto(s, v.subarray(at, at + 3 * s.length)).written; largos.push(n); at += n; }
    return [p, at - p];
  }
  // llama algo que escribe sus resultados en (puntero, cuántos) y devuelve cuántos escribió
  function lee(f) {
    for (;;) {
      if (!salida) salida = aparta(8 * cabe);
      const n = f(salida, cabe) >>> 0;
      if (n !== LLENO) return new Float64Array(X.memory.buffer, salida, n);
      X.blood_free(salida, 8 * cabe); salida = 0; cabe *= 4;
    }
  }

  /* ---------- la red: se pasa al wasm una sola vez ---------- */
  function carga() {
    if (muerta || !X || !red) return false;
    if (red.asa) return true;
    try {
      limpia(); const m = enc.encode(JSON.stringify(red.meta)), b = new Uint8Array(red.buf);
      const pm = aparta(m.length), pb = aparta(b.length);
      new Uint8Array(X.memory.buffer, pm, m.length).set(m); new Uint8Array(X.memory.buffer, pb, b.length).set(b);
      red.asa = X.w_red(pm, m.length, pb, b.length); X.blood_free(pm, m.length); X.blood_free(pb, b.length);
      if (!red.asa) throw Error('la red no se pudo leer');
      red.sg = undefined; red.dia = undefined; return true;
    } catch (e) { falla(e); return false; }
  }
  const cargada = c => !muerta && X !== null && red !== null && red.c === c && !!red.asa;
  // pasar la red bloquea unas décimas de segundo: solo lo pagan las funciones pesadas, la primera vez que se usan
  const lista = c => !muerta && X !== null && red !== null && red.c === c && carga();
  // el día y los trancones de `c`, solo cuando cambian
  function alDia(c) {
    const T = c.sg || null; if (red.dia === c.dia && red.sg === T) return;
    const v = []; for (const t of T || []) v.push(t.x, t.z, t.f || 2.6, t.dx || 0, t.dz || 0);
    limpia(); X.w_estado(red.asa, c.dia, ...f64(v)); red.dia = c.dia; red.sg = T;
  }

  /* ---------- rutas ---------- */
  function opcion(v, k) {
    const o = { tramos: [], buses: v[k], p10: v[k + 1], p50: v[k + 2], p90: v[k + 3], pena: v[k + 4] };
    ['rapida', 'segura', 'directa', 'comoda'].forEach((n, i) => { if (v[k + 5 + i]) o[n] = 1; });
    let n = v[k + 9]; k += 10;
    while (n--) {
      if (v[k]) { o.tramos.push({ t: 'bus', p: v[k + 1], i: v[k + 2], de: v[k + 3], a: v[k + 4], sale: v[k + 5], llega: v[k + 6] }); k += 7; }
      else { o.tramos.push({ t: 'pie', seg: v[k + 1], de: v[k + 2], a: v[k + 3] }); k += 4; }
    }
    return [o, k];
  }
  function opciones(c, A, B, seg, n = 5) {
    alDia(c); const v = lee((p, m) => X.w_opciones(red.asa, A.x, A.z, B.x, B.z, seg, n, p, m));
    const L = []; for (let i = 0, k = 1; i < v[0]; i++) { const [o, sig] = opcion(v, k); L.push(o); k = sig; }
    return L;
  }
  function con(c, A, B, seg, es) {
    const marcas = c.rutas.map(r => es(r) ? 1 : 0);
    alDia(c); limpia(); const m = u8(marcas);
    const v = lee((p, n) => X.w_con(red.asa, A.x, A.z, B.x, B.z, seg, ...m, p, n));
    return v[0] ? opcion(v, 1)[0] : null;
  }
  function encuentro(c, gente, seg, lugares) {
    alDia(c); limpia(); const g = f64(gente.flatMap(q => [q.x, q.z])), l = f64(lugares.flatMap(q => [q.x, q.z]));
    const v = lee((p, n) => X.w_encuentro(red.asa, ...g, seg, ...l, p, n)), r = [], N = gente.length;
    for (let i = 0, k = 1; i < v[0]; i++, k += 3 + N) r.push({ l: lugares[v[k]], t: Array.from(v.subarray(k + 3, k + 3 + N)), max: v[k + 1], sum: v[k + 2] });
    return r;
  }

  /* ---------- buses ---------- */
  function activos(c, seg, f) {
    alDia(c); const v = Float64Array.from(lee((p, n) => X.w_activos(red.asa, seg, p, n)));   // copia: `f` puede volver a llamar
    for (let k = 0; k < v.length; k += 4) f(c.pats[v[k]], v[k + 1], v[k + 2], v[k + 3]);
  }
  function encarrila(c, v, antes) {
    alDia(c); limpia(); const l = [];
    const b = textos([typeof v.cod === 'string' ? v.cod : '', String(v.nom || ''), String(v.sig || '')], l);
    const r = lee((p, n) => X.w_encarrila(red.asa, v.x, v.z, ...b, l[0], l[1], antes && antes.P ? antes.P.id : -1, p, n));
    return r.length ? { P: c.pats[r[0]], j: r[1], g: r[2], d: r[3] } : null;
  }
  function conVivo(c, L, fotos) {
    const v = [], cods = new Set();
    for (const o of L) {
      v.push(o.buses, o.p10, o.p50, o.p90, o.vivo === undefined ? NaN : o.vivo, o.tramos.length);
      for (const q of o.tramos) {
        if (q.t === 'bus') { v.push(1, 0, q.p, q.i, q.de, q.a); cods.add(c.pats[q.p].r.codigo); }
        else v.push(0, q.seg, 0, 0, 0, 0);
      }
    }
    const t = []; for (const k of cods) { const f = fotos.get(k); if (f) t.push(k, f[0] ? JSON.stringify({ vehicles: f[0] }) : '', f[1] ? JSON.stringify({ vehicles: f[1] }) : ''); }
    alDia(c); limpia(); const a = f64(v), largos = [], b = textos(t, largos), l = f64(largos);
    const r = lee((p, n) => X.w_convivo(red.asa, ...a, ...l, ...b, p, n)), nuevo = [];
    for (let k = 0; nuevo.length < L.length;) {
      const o = L[r[k]], reales = [];
      const d = { p10: r[k + 1], p50: r[k + 2], p90: r[k + 3], pena: r[k + 4], vivo: r[k + 5], medidas: r[k + 6] };
      const marcas = ['rapida', 'segura', 'directa', 'comoda'].filter((_, i) => r[k + 7 + i]);
      k += 11;
      for (const q of o.tramos) if (q.t === 'bus') { reales.push([q, r[k] ? { min: r[k + 1], antes: r[k + 2], buses: r[k + 3], n: r[k + 4] } : null]); k += 5; }
      nuevo.push([o, d, marcas, reales]);
    }
    // todo leído: ahora sí se toca la lista
    nuevo.forEach(([o, d, marcas, reales], i) => {
      delete o.rapida; delete o.segura; delete o.directa; delete o.comoda;
      Object.assign(o, d); for (const m of marcas) o[m] = 1; for (const [q, x] of reales) q.real = x; L[i] = o;
    });
    return L;
  }

  /* ---------- el Ojo ----------
     Guarda historia, así que cada ojo se queda con un solo cerebro: se escoge en la primera lectura.
     Si el wasm falla a mitad de camino, sigue un ojo nuevo en JavaScript y vuelve a juntar medidas. */
  const HACIA = ['el oriente', 'el suroriente', 'el sur', 'el suroccidente', 'el occidente', 'el noroccidente', 'el norte', 'el nororiente'];
  function ojoWasm(c) {
    if (!lista(c)) return null;
    const asa = X.w_ojo(red.asa); if (!asa) return null;
    const eV = new Float32Array(c.nE), eR = new Float32Array(c.nE); let res = null, primera = 0;
    return {
      wasm: true, eV, eR, get res() { return res; }, get lecturas() { return primera; },
      lee(L, ahora, k) {
        const v = [], t = []; for (const q of L) t.push(String(q.id), String(q.viaje));
        limpia(); const largos = [], b = textos(t, largos);
        L.forEach((q, i) => v.push(q.P.id, q.j, q.g, q.ts, q.esp ? 1 : 0, k ? k(q.P) || 1 : 1, largos[2 * i], largos[2 * i + 1]));
        const a = f64(v), n = X.w_ojo_lee(asa, ...a, ...b, ahora) >>> 0;
        if (!primera) primera = ahora; return n;
      },
      evalua() {
        limpia(); const pv = sitio(4 * c.nE), pr = sitio(4 * c.nE);
        const v = lee((p, n) => X.w_ojo_evalua(asa, pv, c.nE, pr, c.nE, p, n));
        eV.set(new Float32Array(X.memory.buffer, pv, c.nE)); eR.set(new Float32Array(X.memory.buffer, pr, c.nE));
        const trancones = [];
        for (let i = 0, j = 7; i < v[6]; i++, j += 9) trancones.push({ x: v[j], z: v[j + 1], km: v[j + 2], v: v[j + 3], vr: v[j + 4], min: v[j + 5], buses: v[j + 6], o: v[j + 7], hacia: HACIA[v[j + 7]], tr: v[j + 8] });
        return res = { t: v[0], km: v[1], ritmo: v[2], lento: v[3], buses: v[4], trancones, desde: v[5] };
      },
      en(x, z, m) {
        const v = lee((p, n) => X.w_ojo_en(asa, x, z, m, p, n));
        return v.length ? { x: v[0], z: v[1], v: v[2], vr: v[3], buses: v[4], hace: v[5], o: v[6], hacia: HACIA[v[6]], tr: v[7] } : null;
      },
      para: () => (res?.trancones || []).filter(q => !q.tr).slice(0, 10).map(q => { const a = q.o * Math.PI / 4; return { x: q.x, z: q.z, f: Math.min(5, q.min / 60 * q.vr / 1.25), dx: Math.cos(a), dz: Math.sin(a), medido: 1 }; }),
      olvida() { X.w_ojo_olvida(asa); eV.fill(0); primera = 0; res = null; },
    };
  }
  function creaOjo(c, js) {
    let m = null;
    const haz = (nombre, args) => {
      if (m?.wasm && muerta) m = js(c);
      m ||= ojoWasm(c) || js(c);
      try { return m[nombre](...args); }
      catch (e) { if (!m.wasm) throw e; falla(e); m = js(c); return m[nombre](...args); }
    };
    const vacio = new Float32Array(c.nE);
    return {
      lee: (...a) => haz('lee', a), evalua: (...a) => haz('evalua', a), olvida: (...a) => haz('olvida', a),
      en: (...a) => m ? haz('en', a) : null, para: () => m ? haz('para', []) : [],
      get eV() { return m ? m.eV : vacio; }, get eR() { return m ? m.eR : vacio; },
      get res() { return m ? m.res : null; }, get lecturas() { return m ? m.lecturas : 0; },
    };
  }

  /* ---------- semáforos ---------- */
  function semaforos(x, Vi, J) {
    let asa = 0n; const cB = new Map(), cC = new Map(), pl = new Map();
    const poda = (m, n) => { if (m.size > n) m.delete(m.keys().next().value); };
    const arma = () => {
      if (muerta || !X) return false; if (asa) return true;
      try { limpia(); asa = X.w_sem(...f64(x.sem.m), ...f64(x.sem.r)); if (!asa) throw Error('semáforos dañados'); return true; }
      catch (e) { falla(e); return false; }
    };
    const senales = v => { const L = []; for (let i = 0; i < v.length; i += 2) L.push({ p: v[i], r: J.R[v[i + 1]] }); return L; };
    function deBus(P, j) {
      const k = P.id * 1024 + j; let L = cB.get(k); if (L) return L;
      const r = Vi.carril(P, j); limpia(); const a = f64(r.X), b = f64(r.Z), c = f64(r.C);
      L = senales(lee((p, n) => X.w_sem_bus(asa, P.id, j, ...a, ...b, ...c, p, n))); cB.set(k, L); poda(cB, 1200); return L;
    }
    function deCarro(e) {
      let L = cC.get(e); if (L) return L;
      const m = Vi.muestra(e); limpia(); const a = mete(Float32Array, m);
      L = senales(lee((p, n) => X.w_sem_carro(asa, e, ...a, p, n))); cC.set(e, L); poda(cC, 1500); return L;
    }
    function plan(P, j, t0, T, id) {
      const k = id + '_' + j + '_' + Math.round(T); let q = pl.get(k); if (q) return q;
      const r = Vi.carril(P, j); limpia(); const a = f64(r.X), b = f64(r.Z), c = f64(r.C);
      // `id` es "patrón.viaje": el patrón ya va aparte
      const viaje = +String(id).split('.')[1] || 0;
      const v = lee((p, n) => X.w_sem_plan(asa, P.id, viaje, j, P.r.sistema === 'troncal', t0, T, ...a, ...b, ...c, p, n));
      q = []; for (let i = 1; i < v.length; i += 6) q.push(v[i + 5] < 0 ? [v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4]] : [v[i], v[i + 1], v[i + 2], v[i + 3], v[i + 4], J.R[v[i + 5]]]);
      if (v[0]) q.libre = 1; pl.set(k, q); poda(pl, 1500); return q;
    }
    return { arma, deBus, deCarro, plan };
  }

  /* ---------- direcciones ---------- */
  function leeDir(t) {
    limpia(); const l = [], b = textos([String(t)], l);
    const v = lee((p, n) => X.w_dir_lee(...b, p, n));
    if (!v.length) return null;
    const via = v[1] ? 'K' : 'C';
    return v[0] === 2 ? { via, v: v[2], t } : { via, C: v[2], K: v[3], m: v[4] < 0 ? null : v[4], sur: !!v[5], este: !!v[6] };
  }
  function creaDir(D, js) {
    let asa = 0n, J = null; const respaldo = () => J || (J = js.crea(D));
    const ubica = q => {
      if (!q || q.C === undefined) return null;
      if (!muerta && X) {
        try {
          if (!asa) { limpia(); asa = X.w_dir(...f64(D)); }
          const v = lee((p, n) => X.w_dir_ubica(asa, (q.via === 'K' ? 1 : 0) | (q.sur ? 2 : 0) | (q.este ? 4 : 0), q.C, q.K, q.m == null ? -1 : q.m, p, n));
          return v.length ? { x: v[0], z: v[1], p: v[2] ? 'cruce exacto' : 'aproximada', d: v[3] } : null;
        } catch (e) { falla(e); }
      }
      return respaldo().ubica(q);
    };
    return { lee: S.lee, ubica, n: D.length / 4, D, busca: t => ubica(S.lee(t)) };
  }

  /* ---------- qué pasa ahora ---------- */
  const NMES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  let lugaresJson = null;   // lugares.json se pide una sola vez
  const pideLugares = () => lugaresJson || (lugaresJson = (S.lugares || (() => raiz.fetch((raiz.GEO ? raiz.GEO.base : '') + 'lugares.json').then(r => { if (!r.ok) { if (raiz.GEO && !raiz.GEO.bog) return '{"l":{},"metro":[],"cic":[],"obra":[],"sem":{"m":[],"r":[]}}'; throw Error('sin lugares.json'); } return r.text(); })))().catch(e => { lugaresJson = null; throw e; }));
  async function lector(cfg) {
    const lugares = await pideLugares(); limpia();
    const l = [], b = textos([JSON.stringify(cfg.cruces), JSON.stringify(red.meta), lugares], l);
    return X.w_ahora(b[0], l[0], b[0] + l[0], l[1], b[0] + l[0] + l[1], l[2]);
  }
  // `r` son las seis respuestas en texto
  function leeAhora(asa, r, cuando) {
    for (let n = 1 << 18; ; n *= 4) {
      limpia(); const l = [], b = textos(r, l), largos = f64(l), p = aparta(n);
      const k = X.w_ahora_lee(asa, ...b, ...largos, cuando, p, n) >>> 0;
      const t = k === LLENO ? null : new TextDecoder().decode(new Uint8Array(X.memory.buffer, p, k));
      X.blood_free(p, n);
      if (t !== null) return JSON.parse(t);
    }
  }
  function creaAhora(cfg, A) {
    const js = A.crear(cfg); let asa = null;
    async function leer(llamar, fecha) {
      if (muerta || !X || !red) return js.leer(llamar, fecha);
      try { asa = asa || await lector(cfg); if (!asa) throw Error('el lector no se pudo armar'); }
      catch (e) { console.warn('sangre: ahora en JavaScript', e); return js.leer(llamar, fecha); }
      fecha = fecha instanceof Date && !isNaN(fecha) ? fecha : new Date();
      const hoy = new Date(fecha.getTime() - 5 * 36e5).toISOString().slice(0, 10), dt = +hoy.slice(8) + ' de ' + NMES[+hoy.slice(5, 7) - 1] + ' de ' + hoy.slice(0, 4);
      // cada llamada cuesta: se guardan para que el original, si hay que volver a él, no las repita
      const hechas = new Map(), una = (n, a) => { const k = n + JSON.stringify(a); if (!hechas.has(k)) hechas.set(k, new Promise(ok => ok(llamar(n, a)))); return hechas.get(k); };
      const errores = [];
      const pide = async (n, a, que, campo) => { try { const r = await una(n, a); if (r && Array.isArray(r[campo])) return JSON.stringify(r); } catch (e) { /* sigue abajo */ } errores.push('No se pudo leer: ' + que); return ''; };
      const r = await Promise.all([
        pide('transmilenio_alerts', {}, 'alertas de TransMilenio', 'alerts'),
        pide('idiger_sab_rainfall', {}, 'lluvia', 'stations'),
        pide('bogota_agenda_events_search', { per_page: 100, from_date: hoy, to_date: hoy }, 'agenda de eventos', 'results'),
        pide('web_search', { query: 'Bogotá movilidad hoy ' + dt + ' cierre vial bloqueo accidente trancón TransMilenio', limit: 15 }, 'noticias de movilidad', 'results'),
        pide('web_search', { query: 'novedades viales Bogotá en vivo ' + dt + ' siniestro vial vehículo varado carril', limit: 15 }, 'novedades viales', 'results'),
        pide('web_search', { query: 'manifestaciones cierres viales Bogotá ' + dt, limit: 10 }, 'cierres y manifestaciones', 'results')]);
      try {
        if (muerta) throw Error('el wasm ya había fallado');
        const a = leeAhora(asa, r, fecha.getTime());
        // los errores de lectura van en el orden en que contestaron las llamadas
        return { cuando: a.cuando, items: a.items, errores: errores.concat(a.errores.filter(e => !e.startsWith('No se pudo leer: '))) };
      } catch (e) { falla(e); return js.leer(una, fecha); }
    }
    return { leer, ubicar: js.ubicar };
  }

  /* ---------- conectar ---------- */
  // con el wasm listo se usa; si no, o si falla, el original
  const respalda = (nuevo, viejo, sirve) => function (c, ...a) {
    if (sirve(c)) try { return nuevo(c, ...a); } catch (e) { falla(e); }
    return viejo.call(this, c, ...a);
  };

  const S = {
    get activa() { return !muerta && X !== null; },
    w: { opciones, con, encuentro, activos, encarrila, conVivo, ojo: ojoWasm, semaforos, leeDir, creaDir, ahora: creaAhora },
    lugares: null,   // para pruebas: función que devuelve el texto de lugares.json
    carga, lista,
    /** `bytes` de cerebro.wasm. Devuelve una promesa que nunca se rechaza. */
    arranca(bytes) {
      return WebAssembly.instantiate(bytes, {}).then(({ instance }) => {
        const e = instance.exports; e.__wasm_call_ctors?.(); X = e; muerta = false; bloques = []; salida = 0; limpia();
        if (red) red.asa = 0n;
      }).catch(falla);
    },
    /** Pone los reemplazos sobre los originales que ya estén cargados. `cuales` dice cuáles. */
    conecta(cuales) {
      const N = raiz.Nucleo, usa = new Set(cuales);
      if (N) {
        const preparar = N.preparar, trancar = N.trancar;
        N.preparar = (meta, buf) => { const c = preparar(meta, buf); red = { c, meta, buf, asa: 0n }; return c; };
        N.trancar = (c, T) => { trancar(c, T); c.sg = T.map(t => ({ ...t })); };
        for (const [n, f] of Object.entries({ opciones, con, encuentro, activos, encarrila, conVivo })) if (usa.has(n)) N[n] = respalda(f, N[n], n === 'encarrila' ? cargada : lista);
      }
      if (usa.has('ojo') && raiz.OjoMide) { const js = raiz.OjoMide.crea; raiz.OjoMide.crea = c => creaOjo(c, js); }
      if (raiz.Semaforos && (usa.has('plan') || usa.has('deBus') || usa.has('deCarro'))) {
        const js = raiz.Semaforos;
        raiz.Semaforos = (x, Vi) => {
          const J = js(x, Vi), W = semaforos(x, Vi, J), o = { ...J };
          for (const n of ['deBus', 'deCarro', 'plan']) if (usa.has(n)) o[n] = (...a) => { if (W.arma()) try { return W[n](...a); } catch (e) { falla(e); } return J[n](...a); };
          return o;
        };
      }
      const A = raiz.Ahora;
      if (usa.has('ahora') && A) raiz.Ahora = { ...A, crear: cfg => creaAhora(cfg, A) };
      const D = raiz.Direcciones;
      if (D) {
        S.lee = D.lee;
        if (usa.has('leeDir')) S.lee = t => { if (!muerta && X) try { return leeDir(t); } catch (e) { falla(e); } return D.lee(t); };
        if (usa.has('leeDir') || usa.has('ubica')) raiz.Direcciones = { ...D, lee: S.lee, crea: d => usa.has('ubica') ? creaDir(d, D) : { ...D.crea(d), lee: S.lee } };
      }
    },
    // lo que medido en node le gana al original, incluido el cruce (oro/web/rutas.js, cada.js y ahora.js)
    ganan: ['opciones', 'con', 'encuentro', 'encarrila', 'ojo', 'plan', 'deBus', 'deCarro', 'leeDir', 'ubica', 'ahora'],
  };
  raiz.Sangre = S;
  if (typeof module === 'object' && module.exports) module.exports = S;
  else {
    S.conecta(S.ganan);
    if (raiz.fetch && raiz.WebAssembly) fetch('cerebro.wasm').then(r => { if (!r.ok) throw Error('sin cerebro.wasm'); return r.arrayBuffer(); }).then(S.arranca).catch(falla);
  }
})(typeof window !== 'undefined' ? window : globalThis);
