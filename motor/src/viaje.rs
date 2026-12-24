//! Compañero de viaje: con el plan elegido y el GPS decide si vas a pie, esperando, a bordo o si ya toca bajarse.
use crate::datos::{Red, PIE};
use serde_json::{json, Value};
use std::collections::VecDeque;

#[derive(Clone, Copy, PartialEq, Debug)]
pub enum Fase { Camina, Espera, Abordo, Final, Llego }
struct Pierna { p: usize, i: usize, de: usize, a: usize, x: Vec<f64>, z: Vec<f64>, s: Vec<f64>, u: Vec<f64>, par: Vec<f64> }
#[derive(Clone, Copy)]
pub struct Punto { pub x: f64, pub z: f64, pub prec: f64, pub vel: f64 }
pub struct Viaje {
    piernas: Vec<Pierna>, destino: (f64, f64), nombre: String, plan_fin: f64, avisar: usize,
    n: usize, pub fase: Fase, s: f64, ult: Option<(f64, Punto)>, hist: VecDeque<(f64, f64)>, cuenta: usize, quieto: usize, fuera: f64, avisado: u8, t_sube: f64, inicio: f64,
    vivo: Option<(f64, Vec<f64>)>, viene: (f64, u8, f64),
}

impl Pierna {
    fn nueva(red: &Red, p: usize, i: usize, de: usize, a: usize) -> Pierna {
        let pt = &red.pats[p]; let fin = (a + 1).min(pt.s.len() - 1); let k = pt.v[red.dia].k.get(i).copied().unwrap_or(1.0);
        let mut q = Pierna { p, i, de, a, x: vec![], z: vec![], s: vec![], u: vec![], par: vec![0.0] }; let mut l = 0.0;
        for j in de..fin {
            let e = pt.e[j]; let (b0, b1) = (red.e0[e], red.e0[e + 1]); let (u0, du) = ((pt.a[j] - pt.a[de]) * k, (pt.a[j + 1] - pt.a[j]) * k);
            for g in b0..b1 { if g > b0 || q.x.is_empty() { let d = red.ec[g] / red.el[e]; q.x.push(red.ex[g]); q.z.push(red.ez[g]); q.s.push(l + red.ec[g]); q.u.push(u0 + du * d); } }
            l += red.ec[b1 - 1]; q.par.push(l);
        }
        q
    }
    /// Punto más cercano del recorrido: (km recorridos, km de separación). Busca cerca de donde ibas.
    fn proyecta(&self, x: f64, z: f64, s0: f64, atras: f64, adel: f64) -> (f64, f64) {
        let mut m = (s0, 1e9);
        for i in 1..self.x.len() {
            if self.s[i] < s0 - atras || self.s[i - 1] > s0 + adel { continue; }
            let (dx, dz) = (self.x[i] - self.x[i - 1], self.z[i] - self.z[i - 1]); let l2 = dx * dx + dz * dz; let f = if l2 > 0.0 { (((x - self.x[i - 1]) * dx + (z - self.z[i - 1]) * dz) / l2).clamp(0.0, 1.0) } else { 0.0 };
            let d = (self.x[i - 1] + dx * f - x).hypot(self.z[i - 1] + dz * f - z); if d < m.1 - 1e-6 { m = (self.s[i - 1] + (self.s[i] - self.s[i - 1]) * f, d); }
        } m
    }
    fn u_en(&self, s: f64) -> f64 { let i = self.s.partition_point(|&v| v < s).clamp(1, self.s.len() - 1); let d = self.s[i] - self.s[i - 1]; self.u[i - 1] + (self.u[i] - self.u[i - 1]) * if d > 0.0 { ((s - self.s[i - 1]) / d).clamp(0.0, 1.0) } else { 0.0 } }
    fn s_en(&self, u: f64) -> f64 { let i = self.u.partition_point(|&v| v < u).clamp(1, self.u.len() - 1); let d = self.u[i] - self.u[i - 1]; self.s[i - 1] + (self.s[i] - self.s[i - 1]) * if d > 0.0 { ((u - self.u[i - 1]) / d).clamp(0.0, 1.0) } else { 1.0 } }
    fn fin(&self) -> f64 { self.par[self.a - self.de] }
}

impl Viaje {
    /// plan: {"tramos":[{"p","i","de","a"}...],"destino":{"n","x","z"},"fin":segundos,"avisar":paradas}
    pub fn nuevo(red: &Red, plan: &Value, ahora: f64) -> Result<Viaje, String> {
        let u = |v: &Value, k: &str| v[k].as_u64().map(|x| x as usize).ok_or_else(|| format!("falta {k}")); let mut piernas = vec![];
        for t in plan["tramos"].as_array().ok_or("sin tramos")? { let (p, i, de, a) = (u(t, "p")?, u(t, "i")?, u(t, "de")?, u(t, "a")?); if p >= red.pats.len() || a >= red.pats[p].s.len() || de >= a { return Err("tramo que no existe".into()); } piernas.push(Pierna::nueva(red, p, i, de, a)); }
        let d = &plan["destino"]; let destino = (d["x"].as_f64().ok_or("sin destino")?, d["z"].as_f64().ok_or("sin destino")?);
        let fase = if piernas.is_empty() { Fase::Final } else { Fase::Camina };
        Ok(Viaje { piernas, destino, nombre: d["n"].as_str().unwrap_or("tu destino").to_string(), plan_fin: plan["fin"].as_f64().unwrap_or(0.0), avisar: plan["avisar"].as_u64().unwrap_or(2) as usize, n: 0, fase, s: 0.0, ult: None, hist: VecDeque::new(), cuenta: 0, quieto: 0, fuera: 0.0, avisado: 0, t_sube: 0.0, inicio: ahora, vivo: None, viene: (-1e9, 0, -1e9) })
    }
    #[doc(hidden)] pub fn mira(&self, x: f64, z: f64) -> (Fase, usize, f64, (f64, f64), f64) { (self.fase, self.cuenta, self.s, self.piernas[self.n].proyecta(x, z, 0.0, 0.1, 2.5), self.piernas[self.n].fin()) }
    pub fn avisar(&mut self, n: usize) { self.avisar = n.max(1); }
    fn sube(&mut self, t: f64, s: f64) { self.fase = Fase::Abordo; self.s = s; self.t_sube = t; self.hist.clear(); self.hist.push_back((t, s)); self.avisado = 0; self.fuera = 0.0; self.quieto = 0; }
    fn baja(&mut self) { self.n += 1; self.vivo = None; self.viene = (-1e9, 0, -1e9); self.cuenta = 0; self.hist.clear(); self.avisado = 0; self.s = 0.0; self.fase = if self.n < self.piernas.len() { Fase::Camina } else { Fase::Final }; }
    /// Botones de la burbuja: "subi", "baje", "nosubi", "llegue".
    pub fn manual(&mut self, que: &str, t: f64) { match (que, self.fase) {
        ("subi", Fase::Camina | Fase::Espera) => { let q = &self.piernas[self.n]; let s = self.ult.map(|(_, g)| q.proyecta(g.x, g.z, 0.0, 1.0, 1.0)).filter(|m| m.1 < 0.12).map_or(0.0, |m| m.0); self.sube(t, s); }
        ("baje", Fase::Abordo) => self.baja(), ("nosubi", Fase::Abordo) => { self.fase = Fase::Espera; self.cuenta = 0; self.hist.clear(); } ("llegue", _) => self.fase = Fase::Llego, _ => {} } }
    /// Siguiente bus del horario en la parada donde se sube.
    fn pasa(&self, red: &Red, n: usize, desde: f64) -> Option<(f64, f64)> { let q = &self.piernas[n]; let pt = &red.pats[q.p]; let v = &pt.v[red.dia]; let i = (0..v.s.len()).filter(|&i| v.hora(i, pt.a[q.de]) >= desde).min_by(|&x, &y| v.hora(x, pt.a[q.de]).total_cmp(&v.hora(y, pt.a[q.de])))?; Some((v.hora(i, pt.a[q.de]), v.hora(i, pt.a[q.a]))) }
    /// Horas leídas en vivo para la parada donde esperas. Valen 7 minutos; después vuelve el horario.
    /// `activa` dice si la ruta tiene buses reportando: entonces un bus del horario que ya debía haber salido y no aparece, no existe.
    pub fn en_vivo(&mut self, t: f64, mut horas: Vec<f64>, activa: bool) { horas.retain(|h| h.is_finite() && *h > t - 60.0 && *h < t + 7200.0); horas.sort_by(f64::total_cmp); self.vivo = if horas.is_empty() && !activa { None } else { Some((t, horas)) }; }
    /// Lo que se necesita para buscar tu bus en vivo: patrón, subida y bajada, solo mientras no has subido.
    pub fn busca(&self) -> Option<(usize, usize, usize)> { matches!(self.fase, Fase::Camina | Fase::Espera).then(|| self.piernas.get(self.n).map(|q| (q.p, q.de, q.a))).flatten() }
    /// Próximo bus: (pasa, te deja, los que siguen, si es en vivo).
    fn proximo(&self, red: &Red, t: f64, desde: f64) -> Option<(f64, f64, Vec<f64>, bool)> {
        let q = &self.piernas[self.n]; let a = &red.pats[q.p].a;
        if let Some((r, v)) = &self.vivo { if t - r < 420.0 {
            let k = v.partition_point(|&h| h < desde); let reales = &v[k..]; let u = reales.last().map_or(desde, |h| h + 240.0); let dur = self.pasa(red, self.n, desde).map_or(a[q.a] - a[q.de], |(x, y)| y - x);
            let vj = &red.pats[q.p].v[red.dia]; let mut faltan: Vec<f64> = (0..vj.s.len()).filter(|&i| vj.s[i] > t - 60.0).map(|i| vj.hora(i, a[q.de])).filter(|&h| h >= u).collect(); faltan.sort_by(f64::total_cmp); faltan.truncate(3);
            let mut s = reales.to_vec(); s.extend(faltan); if let Some(&h) = s.first() { let l = s[1..].iter().copied().take(3).collect(); return Some((h, h + dur, l, !reales.is_empty())); } } }
        let luego = |h: f64| (0..3).scan(h, |x, _| { let y = self.pasa(red, self.n, *x + 1.0)?; *x = y.0; Some(y.0) }).collect::<Vec<_>>();
        self.pasa(red, self.n, desde).map(|(h, l)| (h, l, luego(h), false))
    }
    fn parada(&self, red: &Red, j: usize) -> (f64, f64) { let q = &self.piernas[self.n]; let s = red.pats[q.p].s[j]; (red.sx[s], red.sz[s]) }

    pub fn paso(&mut self, red: &Red, t: f64, gps: Option<Punto>) -> Value {
        let mut ev: Option<&str> = None; let nueva = gps.filter(|g| g.prec < 0.2);
        // velocidad: la del GPS, o la que sale de los dos últimos puntos
        let vel = match (nueva, self.ult) { (Some(g), Some((t0, a))) if g.vel < 0.0 && t > t0 => (g.x - a.x).hypot(g.z - a.z) * 1000.0 / (t - t0), (Some(g), _) => g.vel.max(0.0), _ => 0.0 };
        if let Some(g) = nueva { self.ult = Some((t, g)); }
        let viejo = self.ult.map_or(1e9, |u| t - u.0); let sin = viejo > 45.0; let pos = self.ult.map(|u| u.1);
        if let (Some(g), Fase::Camina | Fase::Espera) = (nueva, self.fase) {
            let q = &self.piernas[self.n]; let (px, pz) = self.parada(red, q.de); let d = (g.x - px).hypot(g.z - pz); let (s, lat) = self.piernas[self.n].proyecta(g.x, g.z, 0.0, 0.1, 2.5);
            if self.fase == Fase::Camina && d < 0.05 + g.prec.min(0.04) { self.fase = Fase::Espera; ev = Some("espera"); }
            // a bordo: ya pasó la parada, va pegado al recorrido y más rápido que una persona
            if lat < 0.045 + g.prec.min(0.04) && s > 0.10 && (vel > 3.4 || (self.cuenta > 0 && s > self.s + 0.02 && vel > 2.2)) { self.cuenta += 1; self.s = s; if self.cuenta >= 3 { self.sube(t, s); ev = Some("abordo"); } } else if vel < 1.8 || lat > 0.12 { self.cuenta = 0; self.s = s; }
        } else if self.fase == Fase::Abordo {
            let (fin, s_new, lat) = { let q = &self.piernas[self.n]; let m = nueva.map(|g| q.proyecta(g.x, g.z, self.s, 0.15, 0.25 + (viejo.min(600.0) + 20.0) * 0.022)); (q.fin(), m.map(|m| m.0), m.map(|m| m.1)) };
            match (s_new, lat) {
                (Some(s), Some(l)) if l < 0.09 + nueva.map_or(0.0, |g| g.prec.min(0.06)) => { self.s = self.s.max(s - 0.03); self.fuera = 0.0; }
                (Some(_), _) => { if self.fuera == 0.0 { self.fuera = t; } }
                _ if sin => { let q = &self.piernas[self.n]; if let Some(&(t0, s0)) = self.hist.back() { self.s = self.s.max(q.s_en(q.u_en(s0) + (t - t0)).min(fin - 0.05)); } }
                _ => {}
            }
            if !sin && nueva.is_some() { self.hist.push_back((t, self.s)); while self.hist.front().is_some_and(|h| t - h.0 > 330.0) { self.hist.pop_front(); } }
            let falt = self.faltan(); let dist = fin - self.s;
            if self.avisado < 1 && falt <= self.avisar && falt > 0 { self.avisado = 1; ev = Some("preparate"); }
            if self.avisado < 2 && (dist < 0.32 || falt == 0) { self.avisado = 2; ev = Some("bajate"); }
            if self.avisado < 3 && self.s > fin + 0.14 { self.avisado = 3; ev = Some("pasaste"); }
            if let Some(g) = nueva { let q = &self.piernas[self.n]; let (px, pz) = self.parada(red, q.a); let d = (g.x - px).hypot(g.z - pz); if d < 0.13 && vel < 2.0 && dist < 0.10 { self.quieto += 1; } else if vel > 4.0 { self.quieto = 0; }
                // se bajó: anda a paso de persona junto a la parada, o se aleja a pie del recorrido
                if self.quieto >= 9 || (self.quieto >= 3 && lat.is_some_and(|l| l > 0.03)) || (self.avisado >= 2 && self.fuera > 0.0 && vel < 2.2 && t - self.fuera > 15.0) { self.baja(); ev = Some(if self.fase == Fase::Camina { "transbordo" } else { "final" }); } }
        }
        if let (Fase::Final, Some(g)) = (self.fase, nueva) { if (g.x - self.destino.0).hypot(g.z - self.destino.1) < 0.045 + g.prec.min(0.03) { self.fase = Fase::Llego; ev = Some("llegaste"); } }
        let mut o = self.estado(red, t, ev, sin, vel, pos);
        // aviso de que ya viene: a 3 minutos, y otra vez cuando está por llegar si ya estás en la parada
        if let (Fase::Camina | Fase::Espera, Some(h)) = (self.fase, o["bus"].as_f64()) {
            if (h - self.viene.0).abs() > 90.0 { self.viene.1 = 0; }
            self.viene.0 = h; let d = h - t;
            if ev.is_none() && self.cuenta == 0 {
                if self.fase == Fase::Espera && d <= 40.0 && self.viene.1 < 2 { self.viene.1 = 2; self.viene.2 = t; o["evento"] = json!("llega"); }
                else if d <= 180.0 && d > 50.0 && self.viene.1 < 1 && t - self.viene.2 > 240.0 { self.viene.1 = 1; self.viene.2 = t; o["evento"] = json!("viene"); }
            }
        }
        o
    }
    fn faltan(&self) -> usize { let q = &self.piernas[self.n]; (1..=q.a - q.de).filter(|&j| q.par[j] > self.s + 0.025).count() }
    /// Cuánto más lento (o rápido) va el bus que su horario en los últimos minutos.
    fn ritmo(&self) -> (f64, Option<f64>) { let (Some(a), Some(b)) = (self.hist.front(), self.hist.back()) else { return (1.0, None) }; let q = &self.piernas[self.n]; let dt = b.0 - a.0; if dt < 40.0 { return (1.0, None); } let du = (q.u_en(b.1) - q.u_en(a.1)).max(0.0); (((dt + 240.0) / (du + 240.0)).clamp(0.6, 2.6), Some((b.1 - a.1) / dt * 3600.0)) }
    fn estado(&self, red: &Red, t: f64, ev: Option<&str>, sin: bool, vel: f64, pos: Option<Punto>) -> Value {
        let mut o = json!({ "evento": ev, "sin_gps": sin, "vel": (vel * 3.6).round(), "pierna": self.n, "piernas": self.piernas.len(), "destino": self.nombre, "lento": false, "desviado": false });
        let nom = |s: usize| red.par[s].clone(); let mut eta = t; let mut desde = self.n;
        match self.fase {
            Fase::Camina | Fase::Espera => { let q = &self.piernas[self.n]; let pt = &red.pats[q.p]; let (px, pz) = self.parada(red, q.de); let d = pos.map(|g| (g.x - px).hypot(g.z - pz)); let w = if self.fase == Fase::Espera { 0.0 } else { d.unwrap_or(0.0) * PIE };
                o["fase"] = json!(if self.fase == Fase::Camina { "camina" } else { "espera" }); o["metros"] = json!(d.map(|d| (d * 1250.0).round())); o["sube"] = json!(nom(pt.s[q.de])); o["baja"] = json!(nom(pt.s[q.a])); o["paradas"] = json!(q.a - q.de); o["pregunta"] = json!(self.cuenta > 0);
                o["sube_x"] = json!(px); o["sube_z"] = json!(pz);
                match self.proximo(red, t, t + w - 20.0) { Some((h, l, k, vivo)) => { o["bus"] = json!(h); o["luego"] = json!(k); o["vivo"] = json!(vivo); eta = l; } None => { o["bus"] = Value::Null; eta = f64::NAN; } } desde += 1; }
            Fase::Abordo => { let q = &self.piernas[self.n]; let pt = &red.pats[q.p]; let f = self.faltan(); let (r, kmh) = self.ritmo(); let resto = (q.u[q.s.partition_point(|&v| v < q.fin()).min(q.u.len() - 1)] - q.u_en(self.s)).max(0.0); eta = t + resto * r;
                let prog = (q.u_en(q.fin()) / 3600.0).max(1e-3); let vh = q.fin() / prog;
                o["fase"] = json!("abordo"); o["faltan"] = json!(f); o["paradas"] = json!(q.a - q.de); o["baja"] = json!(nom(pt.s[q.a])); o["prox"] = json!(nom(pt.s[(q.a + 1 - f.max(1)).min(q.a)])); o["metros"] = json!(((q.fin() - self.s).max(0.0) * 1000.0).round()); o["eta_baja"] = json!(eta.round()); o["ritmo"] = json!((r * 100.0).round() / 100.0); o["kmh"] = json!(kmh.map(|v| v.round())); o["kmh_horario"] = json!(vh.round());
                o["lento"] = json!(self.hist.front().is_some_and(|h| t - h.0 > 170.0) && kmh.is_some_and(|v| v < 8.0 && v < vh * 0.5)); o["desviado"] = json!(self.fuera > 0.0 && t - self.fuera > 40.0); o["pasado"] = json!(self.avisado >= 3); o["hecho"] = json!((self.s / q.fin()).clamp(0.0, 1.0)); o["trayecto"] = json!((t - self.t_sube).round()); desde += 1; }
            Fase::Final => { o["fase"] = json!("final"); let d = pos.map(|g| (g.x - self.destino.0).hypot(g.z - self.destino.1)); o["metros"] = json!(d.map(|d| (d * 1250.0).round())); eta = t + d.unwrap_or(0.0) * PIE; }
            Fase::Llego => { o["fase"] = json!("llego"); o["total"] = json!((t - self.inicio).round()); return o; }
        }
        // lo que falta después: caminar, esperar el siguiente bus del horario y llegar
        if self.fase != Fase::Final && eta.is_finite() {
            for n in desde..self.piernas.len() { let (a, b) = (&self.piernas[n - 1], &self.piernas[n]); let (x, y) = (red.pats[a.p].s[a.a], red.pats[b.p].s[b.de]); let w = (red.sx[x] - red.sx[y]).hypot(red.sz[x] - red.sz[y]) * PIE; if n == desde { o["transbordo"] = json!({ "sube": red.par[y], "ruta": red.codigo(b.p) }); } match self.pasa(red, n, eta + w + 60.0) { Some((_, l)) => eta = l, None => { eta = f64::NAN; break; } } }
            if let Some(q) = self.piernas.last() { let s = red.pats[q.p].s[q.a]; eta += (red.sx[s] - self.destino.0).hypot(red.sz[s] - self.destino.1) * PIE; }
        }
        if eta.is_finite() { o["llegada"] = json!(eta.round()); if self.plan_fin > 0.0 { o["tarde"] = json!(((eta - self.plan_fin) / 60.0).round()); } }
        if let Some(q) = self.piernas.get(self.n) { o["ruta"] = json!(red.codigo(q.p)); o["viaje"] = json!(q.i); }
        o
    }
}
