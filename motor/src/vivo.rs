//! Buses de verdad: lee las posiciones abiertas de TransMilenio (GTFS Realtime) y monta cada bus en el recorrido de su ruta.
use crate::datos::{a_xz, Red};
use serde_json::{json, Value};
use std::collections::HashMap;

/// Un vehículo tal como llega en la fuente.
#[derive(Default, Clone, Debug)]
pub struct Reporte { pub id: String, pub ruta: String, pub viaje: String, pub sale: String, pub lat: f64, pub lon: f64, pub ts: f64, pub orden: Option<usize> }
/// Un bus ya montado: patrón, tramo, fracción del tramo, segundos de recorrido y segundos que le faltan para salir.
#[derive(Clone, Debug)]
pub struct Bus { pub id: String, pub viaje: String, pub p: usize, pub j: usize, pub g: f64, pub u: f64, pub ts: f64, pub espera: f64 }

struct Pb<'a>(&'a [u8]);
enum Dato<'a> { N(u64), F(f32), B(&'a [u8]), Otro }
impl<'a> Pb<'a> {
    fn num(&mut self) -> Option<u64> { let mut r = 0u64; for i in 0..10 { let (&b, q) = self.0.split_first()?; self.0 = q; r |= ((b & 127) as u64) << (7 * i); if b < 128 { return Some(r); } } None }
    fn corta(&mut self, n: usize) -> Option<&'a [u8]> { if n > self.0.len() { return None; } let (a, b) = self.0.split_at(n); self.0 = b; Some(a) }
    fn campo(&mut self) -> Option<(u64, Dato<'a>)> {
        if self.0.is_empty() { return None; }
        let k = self.num()?;
        Some((k >> 3, match k & 7 { 0 => Dato::N(self.num()?), 1 => { self.corta(8)?; Dato::Otro } 2 => { let n = self.num()? as usize; Dato::B(self.corta(n)?) } 5 => { let b = self.corta(4)?; Dato::F(f32::from_le_bytes([b[0], b[1], b[2], b[3]])) } _ => return None }))
    }
}
fn txt(b: &[u8]) -> String { String::from_utf8_lossy(b).into_owned() }

/// Hora de la fuente y sus vehículos con ruta y posición.
pub fn lee(b: &[u8]) -> Result<(f64, Vec<Reporte>), String> {
    let (mut hora, mut l) = (0.0, vec![]); let mut f = Pb(b);
    while let Some((n, d)) = f.campo() { match (n, d) {
        (1, Dato::B(h)) => { let mut h = Pb(h); while let Some((n, d)) = h.campo() { if let (3, Dato::N(t)) = (n, d) { hora = t as f64; } } }
        (2, Dato::B(e)) => { let mut e = Pb(e); let mut r = Reporte::default(); let mut hay = false;
            while let Some((n, d)) = e.campo() { match (n, d) {
                (1, Dato::B(i)) => if r.id.is_empty() { r.id = txt(i) },
                (4, Dato::B(v)) => { let mut v = Pb(v); while let Some((n, d)) = v.campo() { match (n, d) {
                    (1, Dato::B(q)) => { let mut q = Pb(q); while let Some((n, d)) = q.campo() { if let Dato::B(s) = d { match n { 1 => r.viaje = txt(s), 2 => r.sale = txt(s), 5 => r.ruta = txt(s), _ => {} } } } }
                    (2, Dato::B(q)) => { let mut q = Pb(q); while let Some((n, d)) = q.campo() { if let Dato::F(x) = d { match n { 1 => { r.lat = x as f64; hay = true } 2 => r.lon = x as f64, _ => {} } } } }
                    (3, Dato::N(x)) => r.orden = Some(x as usize),
                    (5, Dato::N(x)) => r.ts = x as f64,
                    (8, Dato::B(q)) => { let mut q = Pb(q); while let Some((n, d)) = q.campo() { if let (1, Dato::B(s)) = (n, d) { r.id = txt(s); } } }
                    _ => {} } } }
                _ => {} } }
            if hay && !r.ruta.is_empty() { l.push(r); } }
        _ => {} } }
    if hora == 0.0 && l.is_empty() { return Err("la fuente no trae buses".into()); }
    for r in &mut l { if r.ts == 0.0 { r.ts = hora; } }
    Ok((hora, l))
}

fn llano(s: &str) -> String { s.to_lowercase().chars().filter_map(|c| Some(match c { 'á' => 'a', 'é' => 'e', 'í' => 'i', 'ó' => 'o', 'ú' | 'ü' => 'u', 'ñ' => 'n', c if c.is_ascii_alphanumeric() => c, _ => return None })).collect() }
/// Código oficial de ruta → rutas de la red guardada.
pub fn tabla(red: &Red) -> HashMap<String, Vec<usize>> {
    let v: Value = serde_json::from_str(include_str!("rutas-id.json")).unwrap_or(Value::Null); let mut m = HashMap::new();
    if let Some(o) = v.as_object() { for (id, q) in o { let (c, n) = (q[0].as_str().unwrap_or(""), llano(q[1].as_str().unwrap_or("")));
        let todas: Vec<usize> = (0..red.rutas.len()).filter(|&i| red.rutas[i].codigo == c).collect(); let mismas: Vec<usize> = todas.iter().copied().filter(|&i| llano(&red.rutas[i].nombre) == n).collect();
        let r = if mismas.is_empty() { todas } else { mismas }; if !r.is_empty() { m.insert(id.clone(), r); } } }
    m
}

fn reloj(s: &str) -> Option<f64> { let mut q = s.split(':').map(|x| x.trim().parse::<f64>()); Some(q.next()?.ok()? * 3600.0 + q.next()?.ok()? * 60.0 + q.next()?.ok()?) }

/// Monta un reporte en su ruta. `antes` es dónde iba ese mismo bus en la lectura anterior.
pub fn monta(red: &Red, rutas: &[usize], r: &Reporte, antes: Option<&Bus>, seg: f64) -> Option<Bus> {
    let (x, z) = a_xz(r.lat, r.lon); let antes = antes.filter(|b| b.viaje == r.viaje); let mut m: Option<(usize, usize, f64, f64)> = None; let mut mejor = 0.35;
    for &ru in rutas { for &p in &red.rutas[ru].pats { let pt = &red.pats[p]; let n = pt.v[red.dia].s.len() as f64; let base = if n > 0.0 { 0.02 / (1.0 + n / 20.0) } else { 0.05 };
        for (j, &e) in pt.e.iter().enumerate() {
            let ord = r.orden.map_or(0.0, |o| { let d = (o as f64 - (j as f64 + 1.5)).abs() - 1.0; (d.max(0.0) * 0.012).min(0.1) });
            if base + ord >= mejor { continue; }
            let (a, b) = (red.e0[e], red.e0[e + 1]); let largo = red.ec[b - 1];
            for k in a + 1..b {
                let (x0, z0) = (red.ex[k - 1], red.ez[k - 1]); let (dx, dz) = (red.ex[k] - x0, red.ez[k] - z0); let l = dx * dx + dz * dz;
                let f = if l > 0.0 { (((x - x0) * dx + (z - z0) * dz) / l).clamp(0.0, 1.0) } else { 0.0 }; let d = (x0 + dx * f - x).hypot(z0 + dz * f - z);
                if d + base + ord >= mejor || d > 0.15 { continue; }
                let g = if largo > 0.0 { ((red.ec[k - 1] + (red.ec[k] - red.ec[k - 1]) * f) / largo).min(1.0) } else { 0.0 };
                // un recorrido que pasa dos veces por la misma calle se resuelve con lo que llevaba andado
                let hist = antes.map_or(0.0, |q| if q.p == p { let du = pt.a[j] + g * (pt.a[j + 1] - pt.a[j]) - q.u; if (-60.0..900.0).contains(&du) { 0.0 } else { 0.08 } } else { 0.04 });
                let c = d + base + ord + hist; if c < mejor { mejor = c; m = Some((p, j, g, d)); }
            }
        } } }
    let (p, j, g, _) = m?; let pt = &red.pats[p]; let u = pt.a[j] + g * (pt.a[j + 1] - pt.a[j]);
    let espera = if u < 45.0 { reloj(&r.sale).map_or(0.0, |s| (s - seg).clamp(0.0, 1800.0)) } else { 0.0 };
    Some(Bus { id: r.id.clone(), viaje: r.viaje.clone(), p, j, g, u, ts: r.ts, espera })
}

pub fn ritmo(red: &Red, p: usize, seg: f64) -> f64 { let v = &red.pats[p].v[red.dia]; if v.s.is_empty() { return 1.0; } v.k[v.s.partition_point(|&s| s < seg).min(v.s.len() - 1)] }
/// A qué horas pasan por la parada `de` los buses que también te llevan hasta `a`, y si la ruta tiene buses reportando.
pub fn horas(red: &Red, buses: &[Bus], p: usize, de: usize, a: usize, seg: f64, ya: f64) -> (Vec<f64>, bool) {
    let (ru, s, f) = (red.pats[p].ruta, red.pats[p].s[de], red.pats[p].s[a]); let (mut h, mut hay) = (vec![], false);
    for b in buses { let pt = &red.pats[b.p]; if pt.ruta != ru { continue; } hay = true;
        let Some(j) = pt.s.iter().enumerate().position(|(j, &x)| x == s && pt.a[j] >= b.u - 20.0) else { continue }; if !pt.s[j + 1..].contains(&f) { continue; }
        h.push(seg - (ya - b.ts).clamp(0.0, 100.0) + b.espera + (pt.a[j] - b.u) * ritmo(red, b.p, seg)); }
    h.sort_by(f64::total_cmp); (h, hay)
}
pub fn texto(ts: f64, total: usize, l: &[Bus]) -> String { json!({ "ts": ts, "n": total, "b": l.iter().map(|b| json!([b.id, b.viaje, b.p, b.j, (b.g * 1000.0).round() as i64, b.ts as i64, b.espera.round() as i64])).collect::<Vec<_>>() }).to_string() }
