/* Semáforos: el sitio, las fases y el tipo son del inventario de la Secretaría de Movilidad; los tiempos son simulados. */
window.Semaforos = (X, Vi) => {
  const S = X.sem, M = .001, nS = S.m.length / 2, R = []; for (let i = 0; i < S.r.length; i += 9) R.push({ i, s: S.r[i], x: S.r[i + 1], z: S.r[i + 2], a: S.r[i + 3], o: S.r[i + 4], w: S.r[i + 5], t: S.r[i + 7], g: S.r[i + 8] });
  const azar = i => { let h = Math.imul(i + 7, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }, C = [], O = [], G = [], tr = new Uint8Array(nS), dos = new Uint8Array(nS); for (const r of R) { if (r.t) tr[r.s] = 1; if (r.g) dos[r.s] = 1; }
  for (let i = 0; i < nS; i++) { const f = S.m[2 * i], c = S.m[2 * i + 1] ? 70 : [0, 0, 75, 90, 110, 120][f]; C.push(c); O.push(azar(i) * c); G.push(Math.round(c * (tr[i] ? .62 : dos[i] ? .5 : .6))); }
  // 2 verde, 1 amarillo, 0 rojo, para el grupo g (0 = vía principal, 1 = la que cruza)
  const fase = (s, t) => { const u = (t + O[s]) % C[s]; return u < 0 ? u + C[s] : u; };
  const color = (s, g, t) => { const u = fase(s, t), a = G[s]; if (!g) return u < a ? 2 : u < a + 3 ? 1 : 0; return u < a + 5 ? 0 : u < C[s] - 5 ? 2 : u < C[s] - 2 ? 1 : 0; };
  const verde = (s, g, t) => { if (color(s, g, t) === 2) return t; const u = fase(s, t), i = g ? G[s] + 5 : 0; return t + ((i - u) % C[s] + C[s]) % C[s] + .1; };   // cuándo vuelve a verde
  const CE = .25, K = (x, z) => Math.floor((x + 40) / CE) * 4096 + Math.floor((z + 40) / CE), cel = new Map(); for (const r of R) { const k = K(r.x, r.z); (cel.get(k) || cel.set(k, []).get(k)).push(r); }
  // semáforos que encuentra un camino X,Z,C: [dónde está el cruce, aproximación]
  function halla(PX, PZ, PC, n, rad) { const v = new Set(), L = []; for (let i = 0; i < n; i += 8) for (const dx of [-.03, .03]) for (const dz of [-.03, .03]) v.add(K(PX[i] + dx, PZ[i] + dz)); v.add(K(PX[n - 1], PZ[n - 1]));
    const M_ = new Map(); for (const k of v) for (const r of cel.get(k) || []) { let d = 1, b = -1; for (let i = 0; i < n; i++) { const q = Math.hypot(PX[i] - r.x, PZ[i] - r.z); if (q < d) { d = q; b = i; } } if (d > rad(r)) continue; const a = Math.max(0, b - 1), e = Math.min(n - 1, b + 1), q = Math.atan2(PZ[e] - PZ[a], PX[e] - PX[a]); if (Math.cos(q - r.a) < .75 || (b === n - 1 && Math.cos(q) * (r.x - PX[b]) + Math.sin(q) * (r.z - PZ[b]) > .003) || (b === 0 && Math.cos(q) * (r.x - PX[0]) + Math.sin(q) * (r.z - PZ[0]) < -.003)) continue; const o = M_.get(r.s); if (!o || d < o[2]) M_.set(r.s, [PC[b], r, d]); }
    for (const q of M_.values()) L.push(q); return L.sort((a, b) => a[0] - b[0]); }
  const cB = new Map(), cC = new Map(), poda = (m, n) => { if (m.size > n) m.delete(m.keys().next().value); };
  function deBus(P, j) { const k = P.id * 1024 + j; let L = cB.get(k); if (L) return L; const r = Vi.carril(P, j); L = halla(r.X, r.Z, r.C, r.X.length, q => q.w * M + .0015).map(q => ({ p: Math.max(.0004, q[0] - 5.6 * M), r: q[1] })); cB.set(k, L); poda(cB, 1200); return L; }
  function deCarro(e) { let L = cC.get(e); if (L) return L; const m = Vi.muestra(e), n = m.length / 6, x = new Float64Array(n), z = new Float64Array(n), d = new Float64Array(n); for (let i = 0; i < n; i++) { x[i] = m[6 * i]; z[i] = m[6 * i + 1]; if (i) d[i] = d[i - 1] + Math.hypot(x[i] - x[i - 1], z[i] - z[i - 1]); } L = halla(x, z, d, n, () => .004).map(q => ({ p: q[0] - 2.6 * M, r: q[1] })); cC.set(e, L); poda(cC, 1500); return L; }

  /* El horario manda: con los semáforos del tramo busca la velocidad con la que el bus para en los rojos y llega a su hora. */
  const pl = new Map(), est = { ok: 0, no: 0 };
  function plan(P, j, t0, T, id) { // sale en t0 y tiene T segundos
    const k = id + '_' + j + '_' + Math.round(T); let r = pl.get(k); if (r) return r; const L = Vi.carril(P, j).L * 1000, se = deBus(P, j), vm = P.r.sistema === 'troncal' ? 17 : 13.5, rec = (d, v) => d >= 6 * v ? d / v + 6 : 2 * Math.sqrt(d * 6 / v);
    const corre = v => { let ts = t0, ss = 0; const A = []; for (const q of se) { const p = q.p * 1000, d = p - ss; if (d < 0 || p > L - 1) continue; const pasa = ts + (d >= 3 * v ? 3 + d / v : Math.sqrt(12 * d / v)); if (color(q.r.s, q.r.g, pasa) === 2 && color(q.r.s, q.r.g, pasa + 14 / v) !== 0) continue; const du = d < .6 ? 0 : rec(d, v), ll = ts + du, sa = verde(q.r.s, q.r.g, Math.max(ll, pasa)) + .8; if (du) A.push([ts, ll, ss, p, v]); A.push([ll, sa, p, p, 0, q.r]); ts = sa; ss = p; } A.push([ts, ts + rec(L - ss, v), ss, L, v]); return A; };
    T = Math.max(1, T); r = null; for (let v = Math.max(1.5, L / T); v <= vm * 1.02; v *= 1.05) { const A = corre(v); if (A[A.length - 1][1] <= t0 + T + .5) { r = A; break; } }
    if (r) est.ok++; else { if (se.length) est.no++; let v = Math.max(1, L / Math.max(1, T - 6)); r = [[t0, t0 + T, 0, L, v]]; r.libre = 1; } pl.set(k, r); poda(pl, 1500); return r;
  }
  function donde(r, t) { let q = r[r.length - 1]; for (const x of r) if (t < x[1]) { q = x; break; } const [a, b, s0, s1, v] = q; if (t >= b) return [s1, null]; if (!v) return [s0, q[5], b - t]; const D = s1 - s0, T = b - a, x = Math.max(0, t - a); let s; if (r.libre) { const y = x / T, k = Math.min(.35, 6 / Math.max(12, T)), w = 1 / (1 - k); s = D * (y < k ? .5 * w * y * y / k : y > 1 - k ? 1 - .5 * w * (1 - y) ** 2 / k : w * (y - k / 2)); } else { const ac = v / 6, tr_ = Math.min(6, T / 2), y = T - x; s = x < tr_ ? .5 * ac * x * x : y < tr_ ? D - .5 * ac * y * y : .5 * ac * tr_ * tr_ + v * (x - tr_); } return [s0 + Math.min(D, Math.max(0, s)), null]; }
  return { R, C, O, G, color, verde, deBus, deCarro, plan, donde, est, cel, K, CE };
};
