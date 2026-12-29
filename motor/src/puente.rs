//! Puente con Android (clase com.hieloeterno.bogota.Respaldo). Un fallo aquí nunca tumba la app: vuelve como {"error"}.
use crate::api;
use jni::{objects::{JByteArray, JClass, JString}, sys::{jboolean, jdouble, jint, jstring}, JNIEnv};
use std::panic::{catch_unwind, AssertUnwindSafe};
fn seguro<R>(f: impl FnOnce() -> Result<R, String>) -> Result<R, String> { catch_unwind(AssertUnwindSafe(f)).unwrap_or_else(|_| Err("fallo interno".into())) }
fn error(e: String) -> String { serde_json::json!({ "error": e }).to_string() }
fn sale(env: &mut JNIEnv, s: String) -> jstring { env.new_string(s).map(|s| s.into_raw()).unwrap_or(std::ptr::null_mut()) }
fn entra(env: &mut JNIEnv, s: &JString) -> Result<String, String> { env.get_string(s).map(|s| s.into()).map_err(|e| e.to_string()) }

#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_abre<'a>(mut env: JNIEnv<'a>, _: JClass<'a>, m: JByteArray<'a>, b: JByteArray<'a>) -> jstring {
    let r = env.convert_byte_array(&m).and_then(|m| Ok((m, env.convert_byte_array(&b)?))).map_err(|e| e.to_string()).and_then(|(m, b)| seguro(|| api::abre(&m, &b))); let s = r.err().unwrap_or_default(); sale(&mut env, s) }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_lista<'a>(_: JNIEnv<'a>, _: JClass<'a>) -> jboolean { api::lista() as jboolean }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_opciones<'a>(mut env: JNIEnv<'a>, _: JClass<'a>, q: JString<'a>) -> jstring { let s = entra(&mut env, &q).and_then(|q| seguro(|| api::busca(&q))).unwrap_or_else(error); sale(&mut env, s) }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_viajeNuevo<'a>(mut env: JNIEnv<'a>, _: JClass<'a>, p: JString<'a>, seg: jdouble, dia: jint) -> jstring { let s = entra(&mut env, &p).and_then(|p| seguro(|| api::viaje_nuevo(&p, seg, dia.max(0) as usize))).err().unwrap_or_default(); sale(&mut env, s) }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_viajePaso<'a>(mut env: JNIEnv<'a>, _: JClass<'a>, seg: jdouble, hay: jboolean, lat: jdouble, lon: jdouble, prec: jdouble, vel: jdouble) -> jstring { let s = seguro(|| api::viaje_paso(seg, (hay != 0).then_some([lat, lon, prec, vel]))).unwrap_or_else(error); sale(&mut env, s) }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_viajeManual<'a>(mut env: JNIEnv<'a>, _: JClass<'a>, q: JString<'a>, seg: jdouble) { if let Ok(q) = entra(&mut env, &q) { let _ = seguro(|| api::viaje_manual(&q, seg)); } }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_viajeAvisar<'a>(_: JNIEnv<'a>, _: JClass<'a>, n: jint) { let _ = seguro(|| api::viaje_avisar(n.max(1) as usize)); }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_viajeFin<'a>(_: JNIEnv<'a>, _: JClass<'a>) { api::viaje_fin(); }
#[no_mangle] pub extern "system" fn Java_com_hieloeterno_bogota_Respaldo_buses<'a>(env: JNIEnv<'a>, _: JClass<'a>, b: jni::objects::JByteArray<'a>, seg: jdouble, ya: jdouble, dia: jint) -> jni::sys::jstring {
    let r = env.convert_byte_array(&b).map_err(|e| e.to_string()).and_then(|b| seguro(|| api::buses(&b, seg, ya, dia.max(0) as usize))).unwrap_or_else(|e| serde_json::json!({ "error": e }).to_string());
    env.new_string(r).map(|s| s.into_raw()).unwrap_or(std::ptr::null_mut())
}
