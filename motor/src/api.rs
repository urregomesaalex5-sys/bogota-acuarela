//! Lo que ve la app: texto JSON de entrada y de salida, con la red y el viaje guardados aquí.
use crate::{datos::{a_xz, Red}, rutas::{opciones, Opcion, Tramo}, viaje::{Punto, Viaje}};
use serde_json::{json, Value};
use std::sync::Mutex;

#[derive(Default)]
struct Todo { red: Option<Red>, viaje: Option<(Viaje, usize)> }
static T: Mutex<Option<Todo>> = Mutex::new(None);
fn con<R>(f: impl FnOnce(&mut Todo) -> Result<R, String>) -> Result<R, String> { let mut g = T.lock().unwrap_or_else(|e| e.into_inner()); f(g.get_or_insert_with(Todo::default)) }

pub fn abre(meta: &[u8], bin: &[u8]) -> Result<(), String> { let r = Red::lee(meta, bin)?; con(|t| { t.red = Some(r); Ok(()) }) }
pub fn lista() -> bool { con(|t| Ok(t.red.is_some())).unwrap_or(false) }

fn tramo(t: &Tramo) -> Value { match *t { Tramo::Pie { seg, de, a } => json!({ "t": "pie", "seg": seg, "de": de, "a": a }), Tramo::Bus { p, i, de, a, sale, llega } => json!({ "t": "bus", "p": p, "i": i, "de": de, "a": a, "sale": sale, "llega": llega }) } }
fn opcion(o: &Opcion) -> Value { let mut v = json!({ "tramos": o.tramos.iter().map(tramo).collect::<Vec<_>>(), "buses": o.buses, "p10": o.p10, "p50": o.p50, "p90": o.p90, "pena": o.pena }); for (k, b) in [("rapida", o.rapida), ("segura", o.segura), ("directa", o.directa), ("comoda", o.comoda)] { if b { v[k] = json!(1); } } v }
/// {"a":[x,z],"b":[x,z],"seg":s,"dia":0..2,"n":5,"trancones":[[x,z,f]]}
pub fn busca(q: &str) -> Result<String, String> {
    let q: Value = serde_json::from_str(q).map_err(|e| e.to_string())?; let n = |v: &Value| v.as_f64().ok_or("falta un número".to_string());
    let (a, b, seg) = ((n(&q["a"][0])?, n(&q["a"][1])?), (n(&q["b"][0])?, n(&q["b"][1])?), n(&q["seg"])?); let dia = q["dia"].as_u64().unwrap_or(0).min(2) as usize;
    let tr: Vec<_> = q["trancones"].as_array().map(|l| l.iter().filter_map(|t| Some((t[0].as_f64()?, t[1].as_f64()?, t[2].as_f64().unwrap_or(2.6)))).collect()).unwrap_or_default();
    con(|t| { let r = t.red.as_mut().ok_or("sin red")?; r.dia = dia; r.trancar(&tr); let o = opciones(r, a, b, seg, q["n"].as_u64().unwrap_or(5) as usize); if !tr.is_empty() { r.trancar(&[]); } Ok(json!(o.iter().map(opcion).collect::<Vec<_>>()).to_string()) })
}
pub fn viaje_nuevo(plan: &str, seg: f64, dia: usize) -> Result<(), String> { let p: Value = serde_json::from_str(plan).map_err(|e| e.to_string())?; con(|t| { let r = t.red.as_mut().ok_or("sin red")?; r.dia = dia.min(2); t.viaje = Some((Viaje::nuevo(r, &p, seg)?, dia.min(2))); Ok(()) }) }
/// `gps`: latitud, longitud, precisión en metros y velocidad en m/s (negativa si no se sabe).
pub fn viaje_paso(seg: f64, gps: Option<[f64; 4]>) -> Result<String, String> { con(|t| { let r = t.red.as_mut().ok_or("sin red")?; let (v, d) = t.viaje.as_mut().ok_or("sin viaje")?; r.dia = *d; let g = gps.map(|g| { let (x, z) = a_xz(g[0], g[1]); Punto { x, z, prec: g[2] / 1000.0, vel: g[3] } }); Ok(v.paso(r, seg, g).to_string()) }) }
pub fn viaje_manual(que: &str, seg: f64) -> Result<(), String> { con(|t| { t.viaje.as_mut().ok_or("sin viaje")?.0.manual(que, seg); Ok(()) }) }
pub fn viaje_avisar(n: usize) -> Result<(), String> { con(|t| { t.viaje.as_mut().ok_or("sin viaje")?.0.avisar(n); Ok(()) }) }
pub fn viaje_vivo(seg: f64, horas: &str) -> Result<(), String> { let h: Vec<f64> = serde_json::from_str(horas).map_err(|e| e.to_string())?; con(|t| { t.viaje.as_mut().ok_or("sin viaje")?.0.en_vivo(seg, h); Ok(()) }) }
pub fn viaje_fin() { let _ = con(|t| { t.viaje = None; Ok(()) }); }
