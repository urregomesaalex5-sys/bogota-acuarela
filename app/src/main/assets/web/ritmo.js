/* Ritmo: aprende qué tan rápido va la calle de verdad.
   El reporte de cada bus llega con uno o dos minutos de atraso. Para saber dónde va ahora hay que adelantarlo,
   y el horario solo se queda corto cuando la vía está suelta. Aquí se compara cada reporte con el anterior y
   sale cuántos segundos de horario avanza un bus por cada segundo real: en general, en ese tramo y en ese bus. */
(raiz => {
  const MEDIA = 240, PRIMERO = 90, TOPE = 4;
  raiz.Ritmo = c => {
    let G = { t: [0, 0, 0], z: [0, 0, 0] }, tramo = new Map(), propio = new Map(), antes = new Map(), limpio = 0;
    const clase = P => /^zonal/.test(P.r.sistema) ? 'z' : 't', largo = e => c.ec[c.e0[e + 1] - 1];
    // cada medida pierde la mitad de su peso en cuatro minutos
    const suma = (q, av, dt, t) => { const m = .5 ** (Math.max(0, t - q[2]) / MEDIA); q[0] = q[0] * m + av; q[1] = q[1] * m + dt; q[2] = Math.max(q[2], t); };
    const en = (M, k) => M.get(k) || M.set(k, [0, 0, 0]).get(k), peso = (q, t) => .5 ** (Math.max(0, t - q[2]) / MEDIA);
    const general = (s, t) => { const q = G[s], m = peso(q, t); return (q[0] * m + PRIMERO) / (q[1] * m + PRIMERO); };
    return {
      /** Un reporte montado en su ruta. u: segundos de horario recorridos. ts: cuándo reportó, en segundos. */
      lee(id, viaje, P, j, g, u, ts) {
        const a = antes.get(id); if (a && a.viaje === viaje && a.P === P && ts <= a.ts) return; antes.set(id, { viaje, P, j, g, u, ts });
        if (!a || a.viaje !== viaje || a.P !== P || j < a.j) return; const dt = ts - a.ts; if (dt < 15 || dt > 240) return;
        let km = 0; for (let i = a.j; i <= j; i++) km += largo(P.e[i]) * ((i === j ? g : 1) - (i === a.j ? a.g : 0)); if (km < -.05 || km > dt * .025) return;
        // parado en el portal o a punto de terminar no dice nada de la vía
        if (a.j === 0 && a.g < .15 || j >= P.e.length - 1) return;
        const av = Math.min(TOPE * dt, Math.max(0, u - a.u)), n = j - a.j + 1; suma(G[clase(P)], av, dt, ts); for (let i = a.j; i <= j; i++) suma(en(tramo, P.e[i]), av / n, dt / n, ts); suma(en(propio, id), av, dt, ts);
        if (ts - limpio > 900) { limpio = ts; for (const M of [tramo, propio]) for (const [k, q] of M) if (ts - q[2] > 1500) M.delete(k); for (const [k, q] of antes) if (ts - q.ts > 1500) antes.delete(k); }
      },
      /** Segundos de horario que avanza ese bus por cada segundo real. */
      de(id, P, j, t) {
        let a = general(clase(P), t) * 200, b = 200; for (let i = j; i < Math.min(P.e.length, j + 3); i++) { const q = tramo.get(P.e[i]); if (q) { const m = peso(q, t); a += q[0] * m; b += q[1] * m; } }
        const o = propio.get(id); let r = a / b; if (o) { const m = peso(o, t); r = (r * 200 + o[0] * m) / (200 + o[1] * m); } return Math.min(2.6, Math.max(.3, r));
      },
      general
    };
  };
  /** Sitio más cercano de un recorrido a un punto, entre las paradas de y a. Devuelve {j, g, d} o null si queda a más de `max` km. */
  raiz.EnRuta = (c, P, x, z, de, a, max) => {
    let m = null, mc = max; for (let j = Math.max(0, de); j < Math.min(P.e.length, a); j++) { const e = P.e[j], i0 = c.e0[e], i1 = c.e0[e + 1], L = c.ec[i1 - 1];
      for (let k = i0 + 1; k < i1; k++) { const dx = c.ex[k] - c.ex[k - 1], dz = c.ez[k] - c.ez[k - 1], l = dx * dx + dz * dz, f = l > 0 ? Math.min(1, Math.max(0, ((x - c.ex[k - 1]) * dx + (z - c.ez[k - 1]) * dz) / l)) : 0, d = Math.hypot(c.ex[k - 1] + dx * f - x, c.ez[k - 1] + dz * f - z); if (d < mc) { mc = d; m = { j, g: L > 0 ? (c.ec[k - 1] + (c.ec[k] - c.ec[k - 1]) * f) / L : 0, d }; } } }
    return m; };
})(typeof window === 'undefined' ? globalThis : window);
