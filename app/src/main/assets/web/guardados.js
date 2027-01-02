/* Casa, trabajo y los últimos lugares que buscaste. Se guardan solo en este celular. */
window.Guardados = () => {
  const K = 'sitios' + (GEO.bog ? '' : '-' + GEO.id), lee = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  let G = { casa: null, trabajo: null, rec: [], ...lee() }; const pon = () => { try { localStorage.setItem(K, JSON.stringify(G)); } catch { } }, corto = l => ({ n: l.n, x: +l.x.toFixed(5), z: +l.z.toFixed(5) }), igual = (a, b) => a && b && Math.hypot(a.x - b.x, a.z - b.z) < .03;
  return {
    get casa() { return G.casa; }, get trabajo() { return G.trabajo; }, get rec() { return G.rec; },
    fija(k, l) { G[k] = corto(l); pon(); },
    usa(l) { if (!l || l.yo || igual(l, G.casa) || igual(l, G.trabajo)) return; G.rec = [corto(l), ...G.rec.filter(r => !igual(r, l))].slice(0, 5); pon(); },
    borra() { G = { casa: null, trabajo: null, rec: [] }; pon(); }
  };
};
/* "Simon Bolivar ( Sector Parque De Los Novios )" → "Simón Bolívar (sector Parque de los Novios)" */
window.bonito = s => s.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').replace(/\s{2,}/g, ' ').replace(/(\S) (De|Del|La|Las|Los|El|Y|O|E|En|Con|Para|Al)(?= )/g, (m, a, b) => /[-:(.]$/.test(a) ? m : a + ' ' + b.toLowerCase()).replace(/ (de|y|en|con|para|del) (La|Las|Los|El)(?= )/g, (m, a, b) => ` ${a} ${b.toLowerCase()}`).replace(/\(Sector /g, '(sector ').replace(/Simon Bolivar/g, 'Simón Bolívar').replace(/Bolivar\b/g, 'Bolívar').replace(/Jose\b/g, 'José').replace(/Nicolas\b/g, 'Nicolás').trim();
window.titulo = s => s.length > 3 && s === s.toUpperCase() ? bonito(s.toLowerCase().replace(/(^|[\s(.-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())) : s;
