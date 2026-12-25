//! Viajes inventados sobre recorridos reales: el GPS lleva ruido y el bus va más lento o más rápido que el horario.
use motor::{datos::Red, rutas::{opciones, Tramo}, viaje::{Punto, Viaje}};
use serde_json::json;
fn red() -> Red { let d = std::env::var("DATOS").unwrap_or("../app/src/main/assets/web".into()); Red::lee(&std::fs::read(format!("{d}/red.json")).unwrap(), &std::fs::read(format!("{d}/red.bin")).unwrap()).unwrap() }
struct Azar(u32);
impl Azar { fn n(&mut self) -> f64 { self.0 ^= self.0 << 13; self.0 ^= self.0 >> 17; self.0 ^= self.0 << 5; self.0 as f64 / u32::MAX as f64 } fn g(&mut self) -> f64 { (-2.0 * self.n().max(1e-9).ln()).sqrt() * (6.2832 * self.n()).cos() } }
fn pos(red: &Red, p: usize, u: f64) -> (f64, f64) { let pt = &red.pats[p]; let j = pt.a.partition_point(|&x| x <= u).clamp(1, pt.a.len() - 1) - 1; let e = pt.e[j]; let f = ((u - pt.a[j]) / (pt.a[j + 1] - pt.a[j]).max(1.0)).clamp(0.0, 1.0) * red.el[e]; let k = (red.e0[e] + red.ec[red.e0[e]..red.e0[e + 1]].partition_point(|&c| c < f)).clamp(red.e0[e] + 1, red.e0[e + 1] - 1); let d = (red.ec[k] - red.ec[k - 1]).max(1e-9); let q = ((f - red.ec[k - 1]) / d).clamp(0.0, 1.0); (red.ex[k - 1] + (red.ex[k] - red.ex[k - 1]) * q, red.ez[k - 1] + (red.ez[k] - red.ez[k - 1]) * q) }

#[test] fn acompana_viajes() {
    let red = red(); let mut r = Azar(77); let (mut hechos, mut subio, mut avisos, mut bajo, mut llego, mut err, mut falsos, mut tarde_sube) = (0, 0, 0, 0, 0, vec![], 0, vec![]);
    while hechos < 60 {
        let n = red.sx.len() as f64; let mut s = || { let i = (r.n() * n) as usize % red.sx.len(); (red.sx[i], red.sz[i]) }; let (a, b) = (s(), s()); let seg = 25000.0 + r.n() * 40000.0; let o = opciones(&red, a, b, seg, 5); let Some(o) = o.iter().find(|o| o.buses == 1 || o.buses == 2) else { continue }; hechos += 1; let lento = 0.7 + r.n() * 1.1;
        let bus: Vec<_> = o.tramos.iter().filter_map(|t| if let Tramo::Bus { p, i, de, a, .. } = *t { Some((p, i, de, a)) } else { None }).collect();
        let plan = json!({ "tramos": bus.iter().map(|q| json!({ "p": q.0, "i": q.1, "de": q.2, "a": q.3 })).collect::<Vec<_>>(), "destino": { "n": "B", "x": b.0, "z": b.1 }, "fin": seg + o.p50, "avisar": 2 });
        let mut v = Viaje::nuevo(&red, &plan, seg).unwrap(); let mut t = seg; let mut yo = a; let mut f = (0, 0, 0, 0);
        let bajas = std::cell::Cell::new(0); let mut paso = |v: &mut Viaje, t: f64, x: (f64, f64), vel: f64, r: &mut Azar| { let e: serde_json::Value = v.paso(&red, t, Some(Punto { x: x.0 + r.g() * 0.009, z: x.1 + r.g() * 0.009, prec: 0.012, vel: (vel + r.g() * 0.4).max(0.0) })); if matches!(e["evento"].as_str(), Some("transbordo" | "final")) { bajas.set(bajas.get() + 1); } e };
        for &(p, _, de, a) in &bus {
            let pt = &red.pats[p]; let ps = (red.sx[pt.s[de]], red.sz[pt.s[de]]);
            loop { let d = (ps.0 - yo.0).hypot(ps.1 - yo.1); if d < 0.004 { break; } let k = (0.0039 / d).min(1.0); yo = (yo.0 + (ps.0 - yo.0) * k, yo.1 + (ps.1 - yo.1) * k); t += 3.0; if paso(&mut v, t, yo, 1.3, &mut r)["fase"] == "abordo" { falsos += 1; v.manual("nosubi", t); } }
            for _ in 0..40 { t += 3.0; if paso(&mut v, t, yo, 0.1, &mut r)["fase"] == "abordo" { falsos += 1; v.manual("nosubi", t); } }
            let (u0, u1) = (pt.a[de], pt.a[a]); let mut real = u0; let mut an = pos(&red, p, u0); let mut va = false; let t0 = t; let mut estim = None;
            // arranca y para: en trancón avanza a tirones, no a paso constante
            let tirones = |w: f64| { let j = pt.a.partition_point(|&x| x <= w).clamp(1, pt.a.len() - 1) - 1; let vm = red.el[pt.e[j]] * 1000.0 / ((pt.a[j + 1] - pt.a[j]).max(1.0) * lento); let phi = (vm / 6.5).clamp(0.05, 1.0); let c = 45.0 / lento; let k = ((w - u0) / c).floor(); u0 + (k + (((w - u0) / c - k) / phi).min(1.0)) * c };
            while real < u1 { real = (real + 3.0 / lento).min(u1); t += 3.0; let u = tirones(real).min(u1); let x = pos(&red, p, u); if std::env::var("DEP").is_ok_and(|c| c == red.codigo(p)) && !va && ((t - t0) as i64) % 30 < 3 { println!("{:.0} {:?}", t - t0, v.mira(x.0, x.1)); } let e = paso(&mut v, t, x, (x.0 - an.0).hypot(x.1 - an.1) * 1000.0 / 3.0, &mut r); an = x; if e["fase"] == "abordo" { if !va { va = true; f.0 += 1; tarde_sube.push(t - t0); } if u - u0 > (u1 - u0) * 0.5 && estim.is_none() { estim = e["eta_baja"].as_f64(); } } if e["evento"] == "bajate" { f.1 += 1; } }
            yo = pos(&red, p, u1); if let Some(q) = estim { err.push(((q - t) / 60.0).abs()); }
            for _ in 0..12 { t += 3.0; paso(&mut v, t, yo, 0.2, &mut r); }
        }
        loop { let d = (b.0 - yo.0).hypot(b.1 - yo.1); t += 3.0; let k = (0.0039 / d.max(1e-9)).min(1.0); yo = (yo.0 + (b.0 - yo.0) * k, yo.1 + (b.1 - yo.1) * k); let e = paso(&mut v, t, yo, 1.3, &mut r); if e["fase"] == "llego" { f.3 = 1; break; } if d < 0.004 { break; } }
        f.2 = bajas.get(); let m = bus.len(); subio += (f.0 == m) as usize; avisos += (f.1 == m) as usize; bajo += (f.2 == m) as usize; llego += f.3; if f.0 != m || f.1 != m || f.2 != m || f.3 != 1 { println!("fallo {f:?} de {m} {:?}", bus.iter().map(|q| (red.codigo(q.0), q.3 - q.2)).collect::<Vec<_>>()); }
    }
    err.sort_by(f64::total_cmp); tarde_sube.sort_by(f64::total_cmp); println!("{hechos} viajes: subió {subio} avisó {avisos} bajó {bajo} llegó {llego} falsos {falsos}; error de llegada a mitad p50 {:.1} p90 {:.1} min; tarda en notar {:.0}/{:.0} s", err[err.len() / 2], err[err.len() * 9 / 10], tarde_sube[tarde_sube.len() / 2], tarde_sube[tarde_sube.len() * 9 / 10]);
    assert!(subio >= 56 && avisos >= 56 && llego >= 56 && falsos <= 1);
}

#[test] fn avisa_que_ya_viene() {
    let red = red(); let mut r = Azar(5); let (mut n, mut bien, mut vivos) = (0, 0, 0);
    while n < 40 {
        let mut s = || { let i = (r.n() * red.sx.len() as f64) as usize % red.sx.len(); (red.sx[i], red.sz[i]) }; let (a, b) = (s(), s()); let seg = 25000.0 + r.n() * 40000.0; let o = opciones(&red, a, b, seg, 5);
        let Some((p, i, de, a_)) = o.first().and_then(|o| o.tramos.iter().find_map(|t| if let Tramo::Bus { p, i, de, a, .. } = *t { Some((p, i, de, a)) } else { None })) else { continue }; n += 1;
        let plan = json!({ "tramos": [{ "p": p, "i": i, "de": de, "a": a_ }], "destino": { "n": "B", "x": b.0, "z": b.1 }, "fin": seg, "avisar": 2 }); let pt = &red.pats[p]; let q = (red.sx[pt.s[de]], red.sz[pt.s[de]]);
        for vivo in [false, true] {
            let mut v = Viaje::nuevo(&red, &plan, seg).unwrap(); let mut t = seg; let real = seg + 700.0; let mut ev = vec![]; let mut bus = 0.0;
            // quieto en la parada hasta que pasa el bus; en vivo llega a otra hora que el horario
            for k in 0..1500 { t += 3.0; if vivo && k % 60 == 0 { v.en_vivo(t, vec![real, real + 900.0], true); } let e: serde_json::Value = v.paso(&red, t, Some(Punto { x: q.0, z: q.1, prec: 0.012, vel: 0.1 })); if let Some(h) = e["bus"].as_f64() { bus = h; } if let Some(x @ ("viene" | "llega")) = e["evento"].as_str() { ev.push((x.to_string(), bus - t, e["vivo"] == true)); if x == "llega" { break; } } }
            let l = ev.last().cloned(); let ok = l.as_ref().is_some_and(|l| l.0 == "llega" && l.1 <= 40.0 && l.1 > 0.0 && l.2 == vivo) && ev.iter().filter(|e| e.0 == "viene").all(|e| e.1 <= 180.0 && e.1 > 50.0) && (!vivo || (ev.len() == 2 && (t - real).abs() < 45.0));
            if ok { if vivo { vivos += 1 } else { bien += 1 } } else { println!("raro vivo={vivo} {ev:?}"); }
        }
    }
    println!("{n} esperas: con horario {bien}, en vivo {vivos}"); assert!(bien >= 36 && vivos == n);
}

#[test] fn monta_buses_reales() {
    // lectura armada a mano en el formato oficial: un bus de verdad, uno sin ruta y basura al final
    fn v(mut n: u64) -> Vec<u8> { let mut o = vec![]; while n > 127 { o.push((n & 127) as u8 | 128); n >>= 7; } o.push(n as u8); o }
    fn b(c: u64, d: &[u8]) -> Vec<u8> { let mut o = v(c << 3 | 2); o.extend(v(d.len() as u64)); o.extend(d); o }
    fn n(c: u64, x: u64) -> Vec<u8> { let mut o = v(c << 3); o.extend(v(x)); o }
    fn f(c: u64, x: f32) -> Vec<u8> { let mut o = v(c << 3 | 5); o.extend(x.to_le_bytes()); o }
    let red = red(); let t = motor::vivo::tabla(&red); assert!(t.len() > 1000); let ru = t["10075"][0]; let p = red.rutas[ru].pats[0]; let s = red.pats[p].s[3]; let (lat, lon) = (4.65 - red.sz[s] / 110.57, red.sx[s] / (111.32 * 4.65f64.to_radians().cos()) - 74.10);
    let veh = |r: &str| [b(1, &[b(1, b"viaje"), b(5, r.as_bytes())].concat()), b(2, &[f(1, lat as f32), f(2, lon as f32)].concat()), n(5, 1000), b(8, &b(1, b"77"))].concat();
    let m = [b(1, &n(3, 1010)), b(2, &[b(1, b"e1"), b(4, &veh("10075"))].concat()), b(2, &[b(1, b"e2"), b(4, &veh(""))].concat())].concat();
    let (h, l) = motor::vivo::lee(&m).unwrap(); assert_eq!((h, l.len()), (1010.0, 1)); assert_eq!(l[0].id, "77"); let bus = motor::vivo::monta(&red, &t["10075"], &l[0], None, 40000.0).unwrap(); assert_eq!(red.pats[bus.p].ruta, ru);
    let (hs, hay) = motor::vivo::horas(&red, &[bus.clone()], bus.p, bus.j + 3, bus.j + 4, 40000.0, 1010.0); assert!(hay && hs.len() == 1 && hs[0] > 40000.0);
    for k in 0..m.len() { let _ = motor::vivo::lee(&m[..k]); } let _ = motor::vivo::lee(&[255; 40]);
}

/// Un trancón medido hacia el oriente no puede frenar a los que van al occidente.
#[test] fn trancon_con_sentido() {
    let mut red = red(); let e = (0..red.el.len()).find(|&e| red.rutas[red.er[e]].sens > 0.9 && red.el[e] > 0.3 && red.e0[e + 1] - red.e0[e] > 3).unwrap();
    let (a, b) = (red.e0[e], red.e0[e + 1]); let m = (a + b) / 2; let (dx, dz) = (red.ex[m] - red.ex[m - 1], red.ez[m] - red.ez[m - 1]); let l = dx.hypot(dz); let (x, z) = (red.ex[m], red.ez[m]);
    red.trancar(&[(x, z, 3.0, dx / l, dz / l)]); let va = red.extra[e]; red.trancar(&[(x, z, 3.0, -dx / l, -dz / l)]); let viene = red.extra[e]; red.trancar(&[(x, z, 3.0, 0.0, 0.0)]); let todo = red.extra[e];
    assert!(va > 0.5 && viene < va * 0.2 && todo >= va, "{va} {viene} {todo}"); red.trancar(&[]); assert_eq!(red.extra[e], 0.0);
}
