/* Qué ciudad se está viendo. La app guarda la escogida y vuelve a abrir con ella.
   Las demás usan el mismo motor de Bogotá: cambia el centro del mapa y la carpeta de donde salen los datos. */
window.CIUDADES = [{"id":"bogota","n":"Bogotá","lon":-74.1,"lat":4.65,"r":670,"p":4813},{"id":"medellin","n":"Medellín","lon":-75.5596,"lat":6.2359,"r":270,"p":5338,"mb":9.6},{"id":"cali","n":"Cali","lon":-76.5182,"lat":3.419,"r":94,"p":2074,"mb":7.3},{"id":"barranquilla","n":"Barranquilla","lon":-74.8052,"lat":10.965,"r":148,"p":9381,"mb":8.4},{"id":"cartagena","n":"Cartagena","lon":-75.4931,"lat":10.4009,"r":24,"p":638,"mb":3.7},{"id":"bucaramanga","n":"Bucaramanga","lon":-73.1162,"lat":7.0918,"r":38,"p":1227,"mb":5.2},{"id":"pereira","n":"Pereira","lon":-75.7139,"lat":4.8109,"r":90,"p":2454,"mb":5.8},{"id":"manizales","n":"Manizales","lon":-75.5007,"lat":5.0594,"r":37,"p":1453,"mb":3.0},{"id":"armenia","n":"Armenia","lon":-75.6856,"lat":4.5332,"r":15,"p":555,"mb":3.1},{"id":"ibague","n":"Ibagué","lon":-75.2017,"lat":4.4405,"r":30,"p":1153,"mb":3.6},{"id":"villavicencio","n":"Villavicencio","lon":-73.6248,"lat":4.1273,"r":58,"p":1100,"mb":3.4},{"id":"santa-marta","n":"Santa Marta","lon":-74.1941,"lat":11.2238,"r":12,"p":571,"mb":2.8},{"id":"pasto","n":"Pasto","lon":-77.2741,"lat":1.2054,"r":23,"p":658,"mb":2.5},{"id":"monteria","n":"Montería","lon":-75.8826,"lat":8.7515,"r":13,"p":344,"mb":2.7},{"id":"tunja","n":"Tunja","lon":-73.3598,"lat":5.535,"r":26,"p":466,"mb":1.4},{"id":"sincelejo","n":"Sincelejo","lon":-75.3973,"lat":9.3004,"r":9,"p":376,"mb":1.5},{"id":"palmira","n":"Palmira","lon":-76.3013,"lat":3.529,"r":2,"p":143,"mb":1.5},{"id":"duitama","n":"Duitama","lon":-73.034,"lat":5.826,"r":25,"p":572,"mb":2.0},{"id":"sogamoso","n":"Sogamoso","lon":-72.931,"lat":5.717,"r":29,"p":568,"mb":1.9},{"id":"tulua","n":"Tuluá","lon":-76.198,"lat":4.084,"r":9,"p":503,"mb":1.4},{"id":"buga","n":"Buga","lon":-76.299,"lat":3.901,"r":5,"p":132,"mb":0.8},{"id":"yopal","n":"Yopal","lon":-72.3984,"lat":5.3272,"r":13,"p":370,"mb":1.2},{"id":"riohacha","n":"Riohacha","lon":-72.9113,"lat":11.5392,"r":3,"p":53,"mb":0.8},{"id":"zipaquira","n":"Zipaquirá","lon":-73.9972,"lat":5.0266,"r":20,"p":404,"mb":1.0}];
/* De dónde salen los recorridos de cada ciudad y si la hora es la oficial. El aviso corto sale una vez al entrar. */
window.FUENTES = {
  medellin: ['GTFS abierto del Metro de Medellín (2024 y 2025) y mapa de rutas colectivas de la Alcaldía de Medellín', 'Metro, cables, tranvía y alimentadores con su horario oficial. En los demás buses la hora es estimada.'],
  cali: ['Datos abiertos de Metro Cali (CC BY 4.0), programación de diciembre de 2026, y llegadas en vivo de Buscarutas MIO Cali (UTRYT)', 'Recorridos, paradas y horarios oficiales del MIO. Con internet, cada paradero dice en cuánto llega el bus real.'],
  barranquilla: ['Transmetro, convertido por ColombiaTransit (MIT), y mapa de rutas de la Alcaldía de Barranquilla de 2019', 'Transmetro va con su horario. En los buses urbanos el recorrido es de 2019 y la hora es estimada.'],
  cartagena: ['Recorridos de OpenStreetMap (ODbL) y horario de servicio de Transcaribe (datos.gov.co, CC BY-SA 4.0)', 'Solo Transcaribe. Cada cuánto pasa es un estimado.'],
  bucaramanga: ['Rutas de transporte urbano de la Alcaldía de Bucaramanga (datos.gov.co, CC BY-SA 4.0)', 'Solo buses urbanos, sin Metrolínea. Paradas y horas estimadas.'],
  pereira: ['Megabús en OpenStreetMap (ODbL) y mapa de rutas del municipio de Pereira', 'Paradas y horas estimadas.'],
  manizales: ['Mapa de rutas de la Alcaldía de Manizales de 2016 y cable aéreo de ColombiaGTFS (CC BY-SA 4.0)', 'Los recorridos son de 2016 y alguno pudo cambiar. Paradas y horas estimadas.'],
  armenia: ['Buses Armenia en OpenStreetMap (ODbL)', 'Solo las rutas de Buses Armenia. Paradas y horas estimadas.'],
  ibague: ['GTFS oficial del SETP de Ibagué y la Universidad de Ibagué, mayo de 2026', 'Entre semana con frecuencia oficial. El fin de semana es estimado.'],
  villavicencio: ['Decreto municipal 530 de 2022, trazado sobre OpenStreetMap', 'Recorridos del decreto de 2022. Paradas y horas estimadas.'],
  'santa-marta': ['Recorridos publicados por la Alcaldía de Santa Marta en 2019 y 2020, trazados sobre OpenStreetMap', 'Están 12 de las rutas de la ciudad. Paradas y horas estimadas.'],
  pasto: ['ColombiaGTFS (CC BY-SA 4.0), con los mapas del SETP de Pasto', 'Recorridos y paradas del SETP. La hora es estimada.'],
  monteria: ['MetroSinú en ColombiaGTFS (CC BY-SA 4.0), datos de 2018', 'Los datos son de 2018 y pudieron cambiar.'],
  tunja: ['Decreto municipal 0086 de 2026, trazado sobre OpenStreetMap', 'Recorridos del decreto de 2026. Paradas y horas estimadas.'],
  sincelejo: ['Metro Sabanas en ColombiaGTFS (CC BY-SA 4.0), datos de 2019', 'Los recorridos son de 2019. Paradas y horas estimadas.'],
  palmira: ['Resolución 44 de 2024 de la Secretaría de Tránsito de Palmira, trazada sobre OpenStreetMap', 'Solo las rutas 1 y 11 de Palmibus. Paradas estimadas.'],
  duitama: ['OpenStreetMap (ODbL)', 'Paradas estimadas; cada cuánto pasa sale del mapa abierto.'],
  sogamoso: ['OpenStreetMap (ODbL)', 'Paradas estimadas; cada cuánto pasa sale del mapa abierto.'],
  tulua: ['OpenStreetMap (ODbL)', 'Paradas y horas estimadas.'],
  buga: ['Rutas de transporte público de la Alcaldía de Buga (datos.gov.co)', 'Paradas y horas estimadas.'],
  yopal: ['Decreto municipal 090 de 2019, trazado sobre OpenStreetMap', 'Están las 13 rutas del decreto de 2019 y no todas funcionan hoy. Paradas estimadas.'],
  riohacha: ['Mapas de ruta de TransPadilla de 2026, trazados sobre OpenStreetMap', 'Paradas y horas estimadas.'],
  zipaquira: ['Decreto municipal 027 de 2026, trazado sobre OpenStreetMap', 'Recorridos del decreto de 2026. Paradas y horas estimadas.']
};
window.GEO = (() => {
  let id = new URLSearchParams(location.search).get('ciudad') || ''; try { id ||= typeof window.Nativo?.ciudadAbierta === 'function' ? Nativo.ciudadAbierta() : localStorage.getItem('ciudad') || ''; } catch { }
  const q = CIUDADES.find(c => c.id === id) || CIUDADES[0], bog = q.id === 'bogota';
  return { ...q, bog, base: bog ? '' : 'c/' + q.id + '/', KX: 111.32 * Math.cos(q.lat * Math.PI / 180), cerca: (lat, lon) => { let m = null, d = 60; for (const c of CIUDADES) { const k = Math.hypot((c.lon - lon) * 111 * Math.cos(lat * Math.PI / 180), (c.lat - lat) * 110.6); if (k < d) { d = k; m = c; } } return m; } };
})();
document.title = GEO.n + ' en acuarela';
/* Al llegar desde el mapa del país se sigue viendo la misma imagen mientras carga la ciudad */
window.LLEGA = (() => { try { const q = JSON.parse(sessionStorage.getItem('llega')); sessionStorage.removeItem('llega'); return q && q.id === GEO.id ? q : null; } catch { return null; } })();
addEventListener('DOMContentLoaded', () => {
  const $ = i => document.getElementById(i), k = $('carga'); $('ciuN').textContent = GEO.n; for (const h of document.querySelectorAll('#asa h1')) h.textContent = GEO.n + ' en acuarela';
  const F = FUENTES[GEO.id]; if (F) $('fuC').textContent = `${GEO.n}: ${F[0]}. ${F[1]}`;
  k.querySelector('h1').innerHTML = GEO.n + '<br>en acuarela'; $('mundo').setAttribute('aria-label', GEO.n + ' en 3D con buses moviéndose por sus recorridos'); if (LLEGA?.f) { k.classList.add('llega'); k.style.backgroundImage = `url(${LLEGA.f})`; }
});
