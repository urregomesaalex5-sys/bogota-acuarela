//! Red de buses: paradas, trazados y horarios. Distancias en km, tiempos en segundos desde medianoche.
use serde_json::Value;
use std::collections::HashMap;
use std::io::Read;

pub const PIE: f64 = 1000.0 / 1.15 * 1.25;
pub const KX: f64 = 110.953_610_6; // km por grado de longitud a 4,65° N
pub const KZ: f64 = 110.57;

pub struct Ruta { pub codigo: String, pub nombre: String, pub sistema: String, pub pats: Vec<usize>, pub sens: f64 }
/// Un sentido de una ruta con sus viajes de cada tipo de día.
pub struct Patron { pub ruta: usize, pub s: Vec<usize>, pub o: Vec<f64>, pub a: Vec<f64>, pub e: Vec<usize>, pub v: [Viajes; 3] }
#[derive(Default)]
pub struct Viajes { pub s: Vec<f64>, pub k: Vec<f64>, pub km: f64 }
impl Viajes { pub fn hora(&self, i: usize, a: f64) -> f64 { self.s[i] + a * self.k[i] } }

pub struct Red {
    pub sx: Vec<f64>, pub sz: Vec<f64>, pub par: Vec<String>, pub barrio: Vec<String>,
    pub e0: Vec<usize>, pub ex: Vec<f64>, pub ez: Vec<f64>, pub ec: Vec<f64>, pub el: Vec<f64>, pub er: Vec<usize>, pub extra: Vec<f64>,
    pub rutas: Vec<Ruta>, pub pats: Vec<Patron>, pub pie: Vec<Vec<(usize, f64)>>, pub pasa: Vec<Vec<(usize, usize)>>,
    malla: HashMap<(i32, i32), Vec<usize>>, pub dia: usize,
}

pub fn a_xz(lat: f64, lon: f64) -> (f64, f64) { ((lon + 74.10) * 111.32 * 4.65f64.to_radians().cos(), -(lat - 4.65) * KZ) }

struct Lector<'a> { raw: &'a [u8], idx: HashMap<String, (usize, usize, usize)> }
impl Lector<'_> {
    fn u(&self, n: &str) -> Result<Vec<f64>, String> {
        let &(o, s, l) = self.idx.get(n).ok_or_else(|| format!("falta {n}"))?;
        let b = self.raw.get(o..o + s * l).ok_or("archivo cortado")?;
        Ok(match (n, s) {
            ("ei", 4) => b.chunks_exact(4).map(|c| i32::from_le_bytes([c[0], c[1], c[2], c[3]]) as f64).collect(),
            ("ep", 2) => b.chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f64).collect(),
            (_, 1) => b.iter().map(|&c| c as f64).collect(),
            (_, 2) => b.chunks_exact(2).map(|c| u16::from_le_bytes([c[0], c[1]]) as f64).collect(),
            _ => return Err(format!("tipo raro en {n}")),
        })
    }
}

impl Red {
    pub fn lee(meta: &[u8], bin: &[u8]) -> Result<Red, String> {
        let m: Value = serde_json::from_slice(meta).map_err(|e| e.to_string())?;
        let mut raw = Vec::new();
        if bin.starts_with(&[0x1f, 0x8b]) { flate2::read::GzDecoder::new(bin).read_to_end(&mut raw).map_err(|e| e.to_string())?; } else { raw = bin.to_vec(); }
        let mut idx = HashMap::new(); let mut o = 0;
        for q in m["arr"].as_array().ok_or("sin arr")? {
            let (n, s, l) = (q[0].as_str().unwrap_or(""), q[1].as_u64().unwrap_or(1) as usize, q[2].as_u64().unwrap_or(0) as usize);
            idx.insert(n.to_string(), (o, s, l)); o += (s * l).div_ceil(4) * 4;
        }
        let r = Lector { raw: &raw, idx };
        let caja: Vec<f64> = m["caja"].as_array().ok_or("sin caja")?.iter().filter_map(|v| v.as_f64()).collect();
        let txt = |v: &Value| v.as_str().unwrap_or("").to_string();
        let par: Vec<String> = m["par"].as_array().ok_or("sin par")?.iter().map(txt).collect();
        let p = r.u("par")?; let ns = par.len();
        let sx: Vec<f64> = (0..ns).map(|i| caja[0] + p[2 * i] / 65535.0 * (caja[1] - caja[0])).collect();
        let sz: Vec<f64> = (0..ns).map(|i| caja[2] + p[2 * i + 1] / 65535.0 * (caja[3] - caja[2])).collect();
        let bn: Vec<String> = m["barN"].as_array().map(|a| a.iter().map(|v| txt(v).split('|').next().unwrap_or("").to_string()).collect()).unwrap_or_default();
        let barrio = (0..ns).map(|i| m["barI"][i].as_i64().filter(|&k| k >= 0).and_then(|k| bn.get(k as usize).cloned()).unwrap_or_default()).collect();
        let (en, ei, ep) = (r.u("en")?, r.u("ei")?, r.u("ep")?); let ne = en.len();
        let mut e0 = vec![0usize; ne + 1]; for i in 0..ne { e0[i + 1] = e0[i] + en[i] as usize; }
        let t = e0[ne]; let (mut ex, mut ez, mut ec, mut el) = (vec![0.0; t], vec![0.0; t], vec![0.0; t], vec![0.0; ne]);
        for i in 0..ne {
            let (mut x, mut z, mut l) = (ei[2 * i], ei[2 * i + 1], 0.0);
            for k in e0[i]..e0[i + 1] { x += ep[2 * k]; z += ep[2 * k + 1]; ex[k] = x / 20000.0; ez[k] = z / 20000.0; if k > e0[i] { l += (ex[k] - ex[k - 1]).hypot(ez[k] - ez[k - 1]); } ec[k] = l; }
            el[i] = l.max(1e-4);
        }
        let mut rutas: Vec<Ruta> = m["rutas"].as_array().ok_or("sin rutas")?.iter().map(|q| { let s = txt(&q[2]); Ruta { codigo: txt(&q[0]), nombre: txt(&q[1]), pats: vec![], sens: match s.as_str() { "troncal" => 0.35, "dual" => 0.7, "transmicable" => 0.0, _ => 1.0 }, sistema: s } }).collect();
        let (pr, pn, ps, pe, po) = (r.u("pr")?, r.u("pn")?, r.u("ps")?, r.u("pe")?, r.u("po")?);
        let mut h = Vec::new(); for d in ["we", "sa", "su"] { h.push((r.u(&format!("{d}c"))?, r.u(&format!("{d}s"))?, r.u(&format!("{d}k"))?)); }
        let (mut pats, mut a, mut b, mut c) = (Vec::with_capacity(pr.len()), 0, 0, [0usize; 3]);
        for i in 0..pr.len() {
            let n = pn[i] as usize; let mut v: [Viajes; 3] = Default::default();
            for d in 0..3 { let q = h[d].0[i] as usize; v[d] = Viajes { s: h[d].1[c[d]..c[d] + q].iter().map(|x| x * 2.0).collect(), k: h[d].2[c[d]..c[d] + q].iter().map(|x| x / 100.0).collect(), km: h[d].2[c[d]..c[d] + q].iter().fold(0.0, |a: f64, x| a.max(x / 100.0)) + 1e-9 }; c[d] += q; }
            let u = |x: &[f64]| x.iter().map(|&q| q as usize).collect::<Vec<_>>();
            let o = po[a..a + n].to_vec(); rutas[pr[i] as usize].pats.push(i);
            pats.push(Patron { ruta: pr[i] as usize, s: u(&ps[a..a + n]), a: o.iter().map(|x| x - o[0]).collect(), o, e: u(&pe[b..b + n - 1]), v });
            a += n; b += n - 1;
        }
        let mut malla: HashMap<(i32, i32), Vec<usize>> = HashMap::new();
        for i in 0..ns { malla.entry(cel(sx[i], sz[i])).or_default().push(i); }
        let mut er = vec![0; ne]; let mut pasa = vec![vec![]; ns];
        for (i, p) in pats.iter().enumerate() { for &e in &p.e { er[e] = p.ruta; } for (j, &s) in p.s.iter().enumerate() { pasa[s].push((i, j)); } }
        let mut red = Red { sx, sz, par, barrio, e0, ex, ez, ec, el, er, extra: vec![0.0; ne], rutas, pats, pie: vec![], pasa, malla, dia: 0 };
        red.pie = (0..ns).map(|i| red.cerca(red.sx[i], red.sz[i], 0.38).into_iter().filter(|w| w.0 != i).collect()).collect();
        Ok(red)
    }
    /// Paradas a menos de `r` km, en el mismo orden que recorre la malla.
    pub fn cerca(&self, x: f64, z: f64, r: f64) -> Vec<(usize, f64)> {
        let (a, b) = cel(x, z); let m = (r / 0.4).ceil() as i32; let mut o = vec![];
        for i in -m..=m { for j in -m..=m { if let Some(l) = self.malla.get(&(a + i, b + j)) { for &s in l { let d = (self.sx[s] - x).hypot(self.sz[s] - z); if d <= r { o.push((s, d)); } } } } }
        o
    }
    /// Trancones: (x, z, fuerza, rumbo x, rumbo z). Frenan los tramos cercanos; con rumbo, solo los que van en ese sentido.
    pub fn trancar(&mut self, t: &[(f64, f64, f64, f64, f64)]) {
        for e in 0..self.el.len() {
            self.extra[e] = if t.is_empty() { 0.0 } else { let (a, b) = (self.e0[e], self.e0[e + 1]); let m: f64 = (a..b).map(|k| t.iter().map(|q| {
                let d = (self.ex[k] - q.0).powi(2) + (self.ez[k] - q.1).powi(2); if d > 5.0 { return 0.0; }
                if q.3 != 0.0 || q.4 != 0.0 { let i = k.min(b - 2); let (dx, dz) = (self.ex[i + 1] - self.ex[i], self.ez[i + 1] - self.ez[i]); if dx * q.3 + dz * q.4 < 0.7 * dx.hypot(dz) { return 0.0; } }
                q.2 * (-d / 0.5).exp()
            }).sum::<f64>()).sum(); m / (b - a) as f64 * self.rutas[self.er[e]].sens };
        }
        for p in &mut self.pats { let mut s = 0.0; for j in 1..p.a.len() { s += (p.o[j] - p.o[j - 1]) * (1.0 + self.extra[p.e[j - 1]]); p.a[j] = s; } }
    }
    pub fn codigo(&self, p: usize) -> &str { &self.rutas[self.pats[p].ruta].codigo }
}
fn cel(x: f64, z: f64) -> (i32, i32) { (((x + 40.0) / 0.4).floor() as i32, ((z + 40.0) / 0.4).floor() as i32) }
