/* El panel de abajo: tres alturas y se arrastra con el dedo. En pantallas anchas se queda quieto a un lado. */
window.Hoja = ({ el, asa, chico, cambia, mueve }) => {
  let estado = 'medio', d = null, cuadro = 0; const calmo = matchMedia('(prefers-reduced-motion:reduce)').matches, altos = () => { const h = innerHeight; return { cerrado: 60, medio: Math.round(h * .54), alto: Math.round(h * .9) }; };
  const sigue = ms => { cancelAnimationFrame(cuadro); const fin = performance.now() + ms, f = () => { mueve(); if (performance.now() < fin) cuadro = requestAnimationFrame(f); }; f(); };
  function pon(e) { estado = e; el.classList.toggle('cerrado', e === 'cerrado'); el.classList.toggle('alto', e === 'alto'); asa.setAttribute('aria-expanded', e !== 'cerrado'); asa.setAttribute('aria-label', e === 'cerrado' ? 'Abrir el panel' : 'Bajar el panel y ver el mapa'); if (e === 'cerrado') { el.scrollTop = 0; if (el.contains(document.activeElement) && document.activeElement !== asa) document.activeElement.blur(); } if (chico) el.style.height = altos()[e] + 'px'; cambia(); sigue(chico && !calmo ? 340 : 0); }
  asa.addEventListener('click', () => { if (d === 'ya') { d = null; return; } pon(estado === 'cerrado' ? 'medio' : 'cerrado'); });
  if (chico) {
    asa.addEventListener('pointerdown', e => { d = { y: e.clientY, h: el.offsetHeight, u: e.clientY, t: e.timeStamp, v: 0 }; asa.setPointerCapture(e.pointerId); });
    asa.addEventListener('pointermove', e => { if (!d || d === 'ya') return; const dy = e.clientY - d.y; if (!d.va && Math.abs(dy) < 6) return; d.va = 1; el.classList.add('arrastra'); d.v = .6 * d.v + .4 * (e.clientY - d.u) / Math.max(1, e.timeStamp - d.t); d.u = e.clientY; d.t = e.timeStamp; const a = altos(); el.style.height = Math.max(a.cerrado, Math.min(a.alto, d.h - dy)) + 'px'; mueve(); });
    const suelta = () => { if (!d || d === 'ya') return; el.classList.remove('arrastra'); if (!d.va) { d = null; return; } const a = altos(), h = el.offsetHeight - d.v * 160; d = 'ya'; setTimeout(() => { if (d === 'ya') d = null; }, 60); pon(Object.keys(a).sort((p, q) => Math.abs(a[p] - h) - Math.abs(a[q] - h))[0]); };
    asa.addEventListener('pointerup', suelta); asa.addEventListener('pointercancel', suelta); addEventListener('resize', () => { el.style.height = altos()[estado] + 'px'; }); el.style.height = altos().medio + 'px';
  }
  return { pon, get estado() { return estado; }, alto: () => chico ? altos()[estado === 'alto' ? 'medio' : estado] : 0 };
};
