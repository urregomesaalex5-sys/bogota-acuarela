//! Buscador de rutas (RAPTOR) sobre los viajes del horario, más 300 viajes simulados por opción.
use crate::datos::{Red, PIE};
use std::collections::{HashMap, HashSet};

#[derive(Clone, Debug, PartialEq)]
pub enum Tramo { Pie { seg: f64, de: i64, a: i64 }, Bus { p: usize, i: usize, de: usize, a: usize, sale: f64, llega: f64 } }
#[derive(Clone, Debug, Default)]
pub struct Opcion { pub tramos: Vec<Tramo>, pub buses: usize, pub p10: f64, pub p50: f64, pub p90: f64, pub pena: f64, pub rapida: bool, pub segura: bool, pub directa: bool, pub comoda: bool }

const INF: f64 = 1e9;
#[derive(Clone, Copy)]
enum Paso { Pie { min: f64, de: i64 }, Bus { p: usize, i: usize, de: usize, a: usize } }

/// Primer viaje que pasa por la parada `j` a partir de `l`.
fn primero(red: &Red, p: usize, j: usize, l: f64) -> Option<usize> {
    let pt = &red.pats[p]; let v = &pt.v[red.dia]; let x = l - pt.a[j] * v.km;
    let mut lo = v.s.partition_point(|&s| s < x); while lo < v.s.len() && v.hora(lo, pt.a[j]) < l { lo += 1; }
    (lo < v.s.len()).then_some(lo)
}

pub fn buscar(red: &Red, de: &[(usize, f64)], seg: f64, a: &[(usize, f64)], rondas: usize, veto: &HashSet<usize>) -> Vec<Vec<Tramo>> {
    let n = red.sx.len(); let mut mejor = vec![INF; n]; let mut tau = vec![vec![INF; n]]; let mut pad: Vec<Vec<Option<Paso>>> = vec![vec![None; n]]; let mut qj = vec![usize::MAX; red.pats.len()];
    let mut marca: Vec<usize> = vec![]; let mut est = vec![false; n];
    for &(s, w) in de { if seg + w < mejor[s] { mejor[s] = seg + w; tau[0][s] = seg + w; pad[0][s] = Some(Paso::Pie { min: w, de: -1 }); if !est[s] { est[s] = true; marca.push(s); } } }
    let mut fin = INF; let mut fr = (0usize, 0usize); let mut res = vec![];
    let mut llega = |t: &[f64], k: usize, fin: &mut f64| { let antes = *fin; for &(s, w) in a { let v = t[s] + w; if v < *fin - 1.0 { *fin = v; fr = (k, s); } } if *fin < antes { Some(fr) } else { None } };
    llega(&tau[0], 0, &mut fin);
    for k in 1..=rondas {
        if marca.is_empty() { break; }
        let mut t = tau[k - 1].clone(); let mut pa: Vec<Option<Paso>> = vec![None; n];
        let mut orden: Vec<usize> = vec![];
        for &s in &marca { est[s] = false; for &(p, j) in &red.pasa[s] { if !veto.contains(&red.pats[p].ruta) { if qj[p] == usize::MAX { orden.push(p); } if j < qj[p] { qj[p] = j; } } } }
        let mut nueva: Vec<usize> = vec![]; let prev = &tau[k - 1]; let mg = if k > 1 { 60.0 } else { 20.0 };
        for p in orden { let j0 = std::mem::replace(&mut qj[p], usize::MAX);
            let pt = &red.pats[p]; let v = &pt.v[red.dia]; if v.s.is_empty() { continue; }
            let mut vi: Option<(usize, usize)> = None;
            for j in j0..pt.s.len() {
                let s = pt.s[j];
                if let Some((i, sube)) = vi { let h = v.hora(i, pt.a[j]); if h < mejor[s].min(fin) { t[s] = h; mejor[s] = h; pa[s] = Some(Paso::Bus { p, i, de: sube, a: j }); if !est[s] { est[s] = true; nueva.push(s); } } }
                let l = prev[s] + mg;
                if l < INF && vi.map_or(true, |(i, _)| l <= v.hora(i, pt.a[j])) { if let Some(x) = primero(red, p, j, l) { if vi.map_or(true, |(i, _)| v.hora(x, pt.a[j]) < v.hora(i, pt.a[j])) { vi = Some((x, j)); } } }
            }
        }
        for z in 0..nueva.len() { let s = nueva[z]; for &(w, d) in &red.pie[s] { let h = t[s] + d * PIE; if matches!(pa[s], Some(Paso::Bus { .. })) && h < mejor[w].min(fin) { t[w] = h; mejor[w] = h; pa[w] = Some(Paso::Pie { min: d * PIE, de: s as i64 }); if !est[w] { est[w] = true; nueva.push(w); } } } }
        marca = nueva; if let Some(x) = llega(&t, k, &mut fin) { res.push(x); } tau.push(t); pad.push(pa);
    }
    let w: HashMap<usize, f64> = a.iter().copied().collect();
    res.into_iter().map(|(k, s)| {
        let mut o = vec![]; if w[&s] > 1.0 { o.push(Tramo::Pie { seg: w[&s], de: s as i64, a: -2 }); } let (mut r, mut x) = (k, s);
        for _ in 0..30 { while r > 0 && pad[r][x].is_none() { r -= 1; } match pad[r][x] { None => break,
            Some(Paso::Pie { min, de }) => { if min > 1.0 { o.push(Tramo::Pie { seg: min, de, a: x as i64 }); } if de < 0 { break; } x = de as usize; }
            Some(Paso::Bus { p, i, de, a }) => { let pt = &red.pats[p]; let v = &pt.v[red.dia]; o.push(Tramo::Bus { p, i, de, a, sale: v.hora(i, pt.a[de]), llega: v.hora(i, pt.a[a]) }); x = pt.s[de]; if r == 0 { break; } r -= 1; } } }
        o.reverse(); o }).collect()
}

pub fn accesos(red: &Red, x: f64, z: f64, r0: f64) -> Vec<(usize, f64)> { let mut q = red.cerca(x, z, r0); let mut r = r0; while q.is_empty() && r < 4.0 { q = red.cerca(x, z, r * 1.7); r *= 1.7; } q.into_iter().map(|(s, d)| (s, d * PIE)).collect() }

struct Azar(i32);
impl Azar {
    fn sig(&mut self) -> f64 { self.0 = self.0.wrapping_add(0x6D2B79F5); let a = self.0; let sh = |v: i32, n: u32| ((v as u32) >> n) as i32; let mut t = (a ^ sh(a, 15)).wrapping_mul(1 | a); t = t.wrapping_add((t ^ sh(t, 7)).wrapping_mul(61 | t)) ^ t; ((t ^ sh(t, 14)) as u32) as f64 / 4294967296.0 }
    fn nor(&mut self) -> f64 { let a = (-2.0 * (1.0 - self.sig()).ln()).sqrt(); a * (6.28318 * self.sig()).cos() }
}
/// 300 viajes con retrasos supuestos: devuelve los minutos en que terminan 1, 5 y 9 de cada 10.
pub fn predecir(red: &Red, tr: &[Tramo], seg: f64) -> (f64, f64, f64) {
    let mut r = Azar(11); let mut t_: Vec<f64> = Vec::with_capacity(300);
    for _ in 0..300 {
        let mut t = seg; let dia = r.nor() * 0.5;
        for q in tr { match *q {
            Tramo::Pie { seg, .. } => t += seg * (0.88 + 0.24 * r.sig()),
            Tramo::Bus { p, i, de, a, .. } => {
                let pt = &red.pats[p]; let v = &pt.v[red.dia]; let ex: f64 = pt.e[de..a].iter().map(|&e| red.extra[e]).sum::<f64>() / (a - de).max(1) as f64; let duro = red.rutas[pt.ruta].sens > 0.9;
                let des = 60.0 + 130.0 * ex.min(1.5) + if duro { 100.0 } else { 20.0 }; let sal = |i: usize| v.hora(i, pt.a[de]);
                let mut i2 = i; let mut ok = false; while i2 > 0 && sal(i2 - 1) > t - 60.0 { i2 -= 1; }
                while i2 < v.s.len() && i2 < i + 12 { let s = sal(i2) + 25.0 + dia * des + r.nor() * des; if s >= t { t = s; ok = true; break; } i2 += 1; }
                if !ok { t += 900.0; }
                t += (pt.a[a] - pt.a[de]) * v.k[i2.min(v.k.len() - 1)] * ((0.045 + 0.09 * ex.min(1.5) + if duro { 0.05 } else { 0.0 }) * (dia + r.nor() * 0.85)).exp();
            } } }
        t_.push(t - seg);
    }
    t_.sort_by(f64::total_cmp); (t_[30], t_[150], t_[270])
}

fn directas(red: &Red, a: (f64, f64), b: (f64, f64), seg: f64) -> Vec<Vec<Tramo>> {
    let lo = red.cerca(a.0, a.1, 1.6); let de: HashMap<usize, f64> = lo.iter().map(|q| (q.0, q.1 * PIE)).collect(); let ha: HashMap<usize, f64> = red.cerca(b.0, b.1, 1.2).into_iter().map(|q| (q.0, q.1 * PIE)).collect();
    let mut v = HashSet::new(); let mut r: Vec<(String, f64, Vec<Tramo>)> = vec![];
    for (s, _) in lo { for &(p, _) in &red.pasa[s] { if !v.insert(p) { continue; } let pt = &red.pats[p]; let vi = &pt.v[red.dia]; if vi.s.is_empty() { continue; } let mut sub: Vec<usize> = vec![];
        for j in 0..pt.s.len() { let s2 = pt.s[j];
            if let Some(&w2) = ha.get(&s2) { for &i in &sub { let w = de[&pt.s[i]]; let x = seg + w + 20.0; for q in vi.s.partition_point(|&h| h < x - pt.a[i] * vi.km)..vi.s.len() { let t = vi.hora(q, pt.a[i]); if t < x { continue; } let ll = vi.hora(q, pt.a[j]); let val = ll + w2 + (w + w2) * 0.5; let c = red.codigo(p); let k = r.iter().position(|o| o.0 == c);
                if t - x < 3600.0 && k.map_or(true, |k| val < r[k].1) { let mut tr = vec![]; if w > 1.0 { tr.push(Tramo::Pie { seg: w, de: -1, a: pt.s[i] as i64 }); } tr.push(Tramo::Bus { p, i: q, de: i, a: j, sale: t, llega: ll }); if w2 > 1.0 { tr.push(Tramo::Pie { seg: w2, de: s2 as i64, a: -2 }); } match k { Some(k) => r[k] = (c.to_string(), val, tr), None => r.push((c.to_string(), val, tr)) } } break; } } }
            if de.contains_key(&s2) { sub.push(j); if sub.len() > 6 { sub.sort_by(|x, y| de[&pt.s[*x]].total_cmp(&de[&pt.s[*y]])); sub.truncate(6); } } } } }
    r.sort_by(|x, y| x.1.total_cmp(&y.1)); r.truncate(4); r.into_iter().map(|q| q.2).collect()
}

fn a_pie(o: &[Tramo]) -> f64 { o.iter().map(|q| if let Tramo::Pie { seg, .. } = q { *seg } else { 0.0 }).sum() }
fn pena(o: &Opcion) -> f64 { o.p50 + (o.buses.max(1) - 1) as f64 * 300.0 + a_pie(&o.tramos) * 0.5 }
fn min_por(l: &[Opcion], f: impl Fn(&Opcion) -> f64) -> usize { let mut m = 0; for i in 1..l.len() { if f(&l[i]) < f(&l[m]) { m = i; } } m }
fn marcar(l: &mut [Opcion]) {
    if l.is_empty() { return; } let r = min_por(l, |o| o.p50); l[r].rapida = true; let s = min_por(l, |o| o.p90); l[s].segura = true;
    let d = min_por(l, |o| o.buses as f64 * 1e6 + o.p50); let b = l[d].buses; if l.iter().any(|x| x.buses > b) { l[d].directa = true; } l[0].comoda = true;
}

pub fn opciones(red: &Red, a: (f64, f64), b: (f64, f64), seg: f64, n: usize) -> Vec<Opcion> {
    let recto = (a.0 - b.0).hypot(a.1 - b.1); let r = 1.3f64.min(0.75f64.max(recto * 0.4)); let (de, ha) = (accesos(red, a.0, a.1, r), accesos(red, b.0, b.1, r.min(1.0)));
    let mut sal: Vec<Opcion> = vec![]; let mut vis: HashSet<String> = HashSet::new();
    let largo = |t: &[Tramo]| { let mut m = (f64::MIN, usize::MAX); for q in t { if let Tramo::Bus { p, sale, llega, .. } = q { if llega - sale > m.0 { m = (llega - sale, red.pats[*p].ruta); } } } m.1 };
    let mut mete = |l: Vec<Vec<Tramo>>| { let mut u = None; for t in l { let k = t.iter().filter_map(|q| if let Tramo::Bus { p, .. } = q { Some(red.codigo(*p)) } else { None }).collect::<Vec<_>>(); if k.is_empty() { continue; } let buses = k.len(); let k = k.join(">"); u = Some(largo(&t)); if !vis.insert(k) { continue; } sal.push(Opcion { tramos: t, buses, ..Default::default() }); } u };
    mete(directas(red, a, b, seg)); let mut veto = HashSet::new(); let mut u = mete(buscar(red, &de, seg, &ha, 4, &veto));
    for _ in 0..5 { let Some(x) = u else { break }; veto.insert(x); u = mete(buscar(red, &de, seg, &ha, 4, &veto)); }
    mete(buscar(red, &de, seg, &ha, 2, &HashSet::new()));
    std::thread::scope(|h| { let n = sal.len().div_ceil(4).max(1); for g in sal.chunks_mut(n) { h.spawn(move || for o in g { (o.p10, o.p50, o.p90) = predecir(red, &o.tramos, seg); o.pena = pena(o); }); } });
    if recto < 2.2 { let w = recto * PIE; let mut o = Opcion { tramos: vec![Tramo::Pie { seg: w, de: -1, a: -2 }], p10: w * 0.9, p50: w, p90: w * 1.12, ..Default::default() }; o.pena = pena(&o); sal.push(o); }
    if sal.is_empty() { return sal; } sal.sort_by(|x, y| x.pena.total_cmp(&y.pena));
    let mejor = sal.iter().map(|o| o.p50).fold(INF, f64::min); let mut l: Vec<Opcion> = vec![];
    for o in &sal { if o.p50 > mejor * 1.6 + 420.0 { continue; } if o.buses > 0 && l.iter().any(|q| q.buses > 0 && largo(&q.tramos) == largo(&o.tramos) && q.p50 <= o.p50 + 240.0) { continue; } if l.len() < n { l.push(o.clone()); } }
    let rap = sal[min_por(&sal, |o| o.p50)].clone();
    if !l.iter().any(|o| o.tramos == rap.tramos) { let i = l.iter().position(|q| q.buses > 0 && rap.buses > 0 && largo(&q.tramos) == largo(&rap.tramos)); match i { Some(i) => l[i] = rap, None => { let k = l.len() - 1; l[k] = rap; } } l.sort_by(|x, y| x.pena.total_cmp(&y.pena)); }
    marcar(&mut l); l
}
