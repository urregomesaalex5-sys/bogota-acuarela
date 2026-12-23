//! Compara y mide el motor: motor-cli red.json red.bin < consultas ("x z x z seg dia" por línea)
use motor::{datos::Red, rutas::{opciones, Tramo}};
use std::io::BufRead;
fn main() {
    // con --json lee consultas como las manda la app
    if std::env::args().any(|a| a == "--json") { let a: Vec<String> = std::env::args().collect(); motor::api::abre(&std::fs::read(&a[1]).unwrap(), &std::fs::read(&a[2]).unwrap()).unwrap(); for l in std::io::stdin().lock().lines() { println!("{}", motor::api::busca(&l.unwrap()).unwrap_or_else(|e| e)); } return; }
    let a: Vec<String> = std::env::args().collect(); let t0 = std::time::Instant::now();
    let mut red = Red::lee(&std::fs::read(&a[1]).unwrap(), &std::fs::read(&a[2]).unwrap()).unwrap(); eprintln!("carga {:?}", t0.elapsed());
    let mut n = 0; let t = std::time::Instant::now();
    for l in std::io::stdin().lock().lines() { let v: Vec<f64> = l.unwrap().split_whitespace().map(|x| x.parse().unwrap()).collect(); if v.len() < 6 { continue; } red.dia = v[5] as usize; n += 1;
        let o = opciones(&red, (v[0], v[1]), (v[2], v[3]), v[4], 5);
        println!("{}", o.iter().map(|o| format!("{}:{}", o.tramos.iter().filter_map(|t| if let Tramo::Bus { p, .. } = t { Some(red.codigo(*p).to_string()) } else { None }).collect::<Vec<_>>().join(">"), o.p50.round())).collect::<Vec<_>>().join(" | ")); }
    eprintln!("{} viajes, {:.1} ms c/u", n, t.elapsed().as_secs_f64() * 1000.0 / n.max(1) as f64);
}
