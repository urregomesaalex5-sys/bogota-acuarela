# Bogotá en acuarela

App de Android para moverse por Bogotá en bus: la ciudad en 3D con todas las rutas de TransMilenio, SITP y alimentadores, y una burbuja que acompaña el viaje.

**Descargar:** [Bogota.apk de la última versión](https://github.com/urregomesaalex5-sys/bogota-acuarela/releases/latest/download/Bogota.apk)

No es una app oficial del Distrito ni de TransMilenio. Los tiempos salen del horario publicado y pueden fallar.

## Cómo está hecha

- `blood/`: el motor en [Blood](https://github.com/anomalyco/blood) 0.0.26. Rutas, buses en vivo, viaje, Ojo, semáforos, direcciones y novedades. En Android sale como `libsangre.so` y dentro del mapa como `cerebro.wasm`. `blood/jni` es de Anomaly (MIT).
- `motor/`: el motor de respaldo, en Rust. Busca rutas y decide, con el GPS, si vas a pie, esperando, a bordo o si ya toca bajarse.
- `app/`: la app. La parte de Android está en Java y el mapa vive en `app/src/main/assets/web`.
- `.github/workflows/app.yml`: prueba el motor, compila y saca la versión.

## Sacar una versión

Sube `versionCode` y `versionName` en `app/build.gradle.kts`, escribe qué cambió en `NOVEDADES.md` y súbelo a `main`. GitHub compila y la app avisa sola que hay versión nueva.

La firma sale de los secretos `KEYSTORE_B64` y `KEYSTORE_PASSWORD`. Sin ella no se saca versión.

## Datos

- Calles y nombres: © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), licencia ODbL (copia de mayo de 2025).
- Construcciones, árboles, parques, agua y relieve: Catastro Distrital, IDECA, Jardín Botánico, IDRD y Acueducto.
- Horario de TransMilenio del 6 de noviembre de 2026, compilado por [Croma](https://github.com/croma-labs/transmilenio-live) (MIT).
- Ciudad preparada con [Gemelo de Bogotá](https://github.com/Estado-X/gemelo-bogota) (MIT) y barrios de [Bogotá Amateur Map](https://github.com/dsgonzalezb/bogota-amateur-map).
- El Ojo: velocidad de las calles calculada en el celular con las posiciones abiertas de los buses de TransMilenio. Con tu llave: tráfico, novedades, rutas y búsqueda de [TomTom](https://developer.tomtom.com) (© TomTom).
- Datos en vivo: [API de Croma](https://docs.usecroma.com), con la llave de cada persona.

Mapa 3D con [three.js](https://threejs.org) (MIT). Letras Marcellus y Figtree (OFL).
