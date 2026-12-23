/* Vías: por dónde rueda cada bus (curvas suaves por su carril) y cómo se ve la calle de cerca. */
window.Vias = X => {
  const { THREE, U, c, mat, esc3, chico, estA } = X, M = .001;
  const azar = (x, z, k = 0) => { let h = (Math.round(x * 2000) * 374761393 + Math.round(z * 2000) * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ---------- conducción ---------- */
  const MU = new Map(), JU = new Map(), CA = new Map();
  const N6 = 6; function muestra(e) { // el tramo cada 3 m: x, z, medio ancho, carril exclusivo, altura, un solo sentido
    let m = MU.get(e); if (m) return m; const a = c.e0[e], b = c.e0[e + 1], T = c.ec[b - 1], n = Math.max(2, Math.ceil(T / .003) + 1); m = new Float32Array(n * N6); let k = a;
    for (let i = 0; i < n; i++) { const s = T * i / (n - 1), o = N6 * i; while (k < b - 2 && c.ec[k + 1] < s) k++; const d = c.ec[k + 1] - c.ec[k], q = d > 0 ? Math.min(1, (s - c.ec[k]) / d) : 0, f = A => A[k] + (A[k + 1] - A[k]) * q; m[o] = f(c.ex); m[o + 1] = f(c.ez); m[o + 2] = f(c.eh); m[o + 3] = c.et[k]; m[o + 4] = f(c.ey); m[o + 5] = c.eo[k]; }
    MU.set(e, m); if (MU.size > 1500) MU.delete(MU.keys().next().value); return m;
  }
  // si el dato entra a la parada y se devuelve por la misma calle, se recorta esa punta
  function junta(e, g) { const k = e * 20000 + g; let r = JU.get(k); if (r !== undefined) return r; const a = muestra(e), b = muestra(g), na = a.length / N6, nb = b.length / N6, mx = Math.min(30, na - 2, nb - 2); r = 0; while (r < mx && Math.hypot(a[N6 * (na - 2 - r)] - b[N6 * (r + 1)], a[N6 * (na - 2 - r) + 1] - b[N6 * (r + 1) + 1]) < .006) r++; if (r >= 30 || r < 2) r = 0; JU.set(k, r); return r; }
  const suave = (a, v) => { const n = a.length; for (; v > 0; v--) { let p = a[0]; for (let i = 1; i < n - 1; i++) { const q = a[i]; a[i] = .25 * p + .5 * q + .25 * a[i + 1]; p = q; } } return a; };
  function carril(P, j) {
    const K = P.id * 1024 + j; let r = CA.get(K); if (r) { return r; }
    const x = [], z = [], l = [], y = [], tm = P.r.sistema === 'troncal' || P.r.sistema === 'dual', CT = 40;
    const rango = u => { const m = muestra(P.e[u]), n = m.length / N6; return [m, u > 0 ? junta(P.e[u - 1], P.e[u]) : 0, n - (u < P.e.length - 1 ? junta(P.e[u], P.e[u + 1]) : 0)]; };
    const pon = (m, i) => { x.push(m[N6 * i]); z.push(m[N6 * i + 1]); y.push(m[N6 * i + 4]); l.push(Math.max(0, m[N6 * i + 2] - .0019)); };
    const une = (m, a, b) => { if (b <= a) return; const n = x.length; if (n) { const d = Math.hypot(m[N6 * a] - x[n - 1], m[N6 * a + 1] - z[n - 1]); if (d < .0012) a++; else if (d > .0045) { const g = Math.ceil(d / .003); const x0 = x[n - 1], z0 = z[n - 1], l0 = l[n - 1]; for (let i = 1; i < g; i++) { x.push(x0 + (m[N6 * a] - x0) * i / g); z.push(z0 + (m[N6 * a + 1] - z0) * i / g); l.push(l0); y.push(y[n - 1]); } } } for (; a < b; a++) pon(m, a); };
    let u = j, ct = 0; const an = []; while (u > 0 && ct < CT) { u--; const [m, a, b] = rango(u), s = Math.max(a, b - (CT - ct)); an.unshift([m, s, b]); ct += b - s; } for (const q of an) une(...q);
    const i0 = Math.max(0, x.length - 1); une(...rango(j)); const i1 = Math.max(i0 + 1, x.length - 1); u = j; ct = 0; while (u < P.e.length - 1 && ct < CT) { u++; const [m, a, b] = rango(u), s = Math.min(b, a + CT - ct); une(m, a, s); ct += s - a; }
    if (x.length < 2) { x.push(x[0] + 1e-5); z.push(z[0]); l.push(l[0]); y.push(y[0]); }
    suave(x, 12); suave(z, 12); for (let i = 5; i < x.length - 5; i++) { const ax = x[i] - x[i - 5], az = z[i] - z[i - 5], bx = x[i + 5] - x[i], bz = z[i + 5] - z[i]; if (ax * bx + az * bz < -.35 * Math.hypot(ax, az) * Math.hypot(bx, bz)) for (let k = -6; k <= 6; k++) if (l[i + k] !== undefined) l[i + k] = Math.max(l[i + k], .006); } suave(l, 26); suave(y, 10); const n = x.length, ox = new Array(n), oz = new Array(n);
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let dx = x[b] - x[a], dz = z[b] - z[a]; const m = Math.hypot(dx, dz) || 1; ox[i] = x[i] - dz / m * l[i]; oz[i] = z[i] + dx / m * l[i]; }
    suave(ox, 14); suave(oz, 14); const q = i1 - i0 + 1; r = { X: Float64Array.from(ox.slice(i0, i1 + 1)), Z: Float64Array.from(oz.slice(i0, i1 + 1)), Y: Float64Array.from(y.slice(i0, i1 + 1)), C: new Float64Array(q), L: 0, la: l[i0], lb: l[Math.min(n - 1, i1)] };
    for (let i = 1; i < r.X.length; i++) r.C[i] = r.C[i - 1] + Math.hypot(r.X[i] - r.X[i - 1], r.Z[i] - r.Z[i - 1]); r.L = Math.max(1e-6, r.C[r.X.length - 1]); CA.set(K, r); if (CA.size > 900) CA.delete(CA.keys().next().value); return r;
  }
  function en(P, j, s) { // punto del carril a s km del comienzo del tramo j; puede pasarse a los vecinos
    let p = carril(P, j); while (s < 0 && j > 0) { p = carril(P, --j); s += p.L; } while (s > p.L && j < P.e.length - 1) { s -= p.L; p = carril(P, ++j); }
    const C = p.C, n = C.length; let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; C[m] <= s ? a = m : b = m; } const q = (s - C[a]) / ((C[b] - C[a]) || 1); return [p.X[a] + (p.X[b] - p.X[a]) * q, p.Z[a] + (p.Z[b] - p.Z[a]) * q, p.Y[a] + (p.Y[b] - p.Y[a]) * q];
  }
  const rumbo = (P, j, s) => { const a = en(P, j, s + .0028), b = en(P, j, s - .0032); return Math.atan2(a[1] - b[1], a[0] - b[0]); };
  // cuánto va a girar en los próximos metros, para que la película baje el ritmo en las curvas
  function curva(P, j, s) { let m = 0, a = rumbo(P, j, s - .008); for (let k = 1; k <= 7; k++) { const b = rumbo(P, j, s - .008 + k * .016), d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); m = Math.max(m, d); a = b; } return m; }

  const o = { muestra, N6, junta, carril, en, rumbo, curva, lamp: [], ban: [], centro: [99, 99] };
  // postes y bancas de las calles que están cerca
  o.vias = F => { o.centro = [F.x, F.z]; o.lamp = []; o.ban = []; for (const q of X.zonas.values()) if (q.L && Math.abs((q.z[0] + .5) * X.TS - F.x) < 1.9 && Math.abs((q.z[1] + .5) * X.TS - F.z) < 1.9) for (const l of q.L) { if (l.k > 4 || l.al) continue; const n = l.x.length; let ar = l.a0; for (let i = 1; i < n; i++) { const x = l.x[i - 1], z = l.z[i - 1]; let dx = l.x[i] - x, dz = l.z[i] - z; const L = Math.hypot(dx, dz) || 1e-9, Lm = L * 1000; if (Math.abs(x - F.x) < 1 && Math.abs(z - F.z) < 1) { dx /= L; dz /= L; const paso = l.k < 3 ? 24 : 34, g = Math.atan2(dz, dx); for (let u = Math.ceil((ar - 6) / paso) * paso + 6; u < ar + Lm; u += paso) { if (u < l.c0 + 1 || u > l.T - l.c1 - 1) continue; const s = l.ow || azar(x, z, u | 0) < .5 ? 1 : -1, w = s * (l.hw + .0006), k = (u - ar) * M; o.lamp.push([x + dx * k - dz * w, z + dz * k + dx * w, g + (s < 0 ? Math.PI : 0)]); if (l.k < 3 && azar(x, z, u + 3 | 0) > .8) o.ban.push([x + dx * (k + .004) - dz * (w + .0013), z + dz * (k + .004) + dx * (w + .0013), g, azar(z, x)]); } } ar += Lm; } } };
  return o;
};
