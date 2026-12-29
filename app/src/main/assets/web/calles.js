/* Calles, puentes, cebras y edificios con su forma real. Vías © colaboradores de OpenStreetMap (ODbL), huellas de Catastro.
   Cada zona trae sus líneas; se dibujan en capas (andén, calzada, pintura) para que los cruces queden de una sola pieza. */
window.Calles = X => {
  const { THREE, mat, TS, alto } = X, V3 = THREE.BufferAttribute;
  /* ---------- lectura ---------- */
  function lee(raw, f, z) {
    const ox = z[0] * TS, oz = z[1] * TS, [nL, nV, nH, nZ, nP, nQ] = new Uint32Array(raw, f, 6); f += 24; const N = nV + nZ + nQ, I = new Int16Array(raw, f, N), J = new Int16Array(raw, f + 2 * N, N); f += 4 * N;
    const a0 = new Uint16Array(raw, f, nL), T = new Uint16Array(raw, f + 2 * nL, nL); f += 4 * nL; const u = n => { const r = new Uint8Array(raw, f, n); f += n; return r; }, ln = u(nL), lk = u(nL), lw = u(nL), ll = u(nL), c0 = u(nL), c1 = u(nL), hh = u(nH), za = u(nZ), zw = u(nZ), pn = u(nP), ph = u(nP), pk = u(nP), L = []; let v = 0, h = 0;
    for (let i = 0; i < nL; i++) { const n = ln[i], x = new Float64Array(n), zz = new Float64Array(n), k = lk[i], al = k >> 6 & 1; let y = null; for (let j = 0; j < n; j++) { x[j] = ox + I[v + j] / 20000; zz[j] = oz + J[v + j] / 20000; } if (al) { y = new Float32Array(n); for (let j = 0; j < n; j++) y[j] = hh[h + j] / 16000; h += n; } v += n; L.push({ x, z: zz, y, k: k & 15, ow: k >> 4 & 1, med: k >> 5 & 1, al, hw: lw[i] / 10000, n: ll[i], c0: c0[i] / 8, c1: c1[i] / 8, a0: a0[i] / 4, T: T[i] / 4 }); }
    const Z = []; for (let i = 0; i < nZ; i++, v++) Z.push([ox + I[v] / 20000, oz + J[v] / 20000, za[i] / 256 * Math.PI, zw[i] / 10000]);
    const P = []; for (let i = 0; i < nP; i++) { const p = []; for (let j = 0; j < pn[i]; j++, v++) p.push(new THREE.Vector2(ox + I[v] / 20000, oz + J[v] / 20000)); P.push([p, ph[i], pk[i]]); } return { L, Z, P };
  }
  const geo = (A, ix) => { const g = new THREE.BufferGeometry(), n = A[0][1].length / A[0][2]; for (const [k, v, m] of A) g.setAttribute(k, new V3(new Float32Array(v), m)); if (!g.attributes.position) g.setAttribute('position', new V3(new Float32Array(n * 3), 3)); g.setIndex(n > 65535 ? new V3(new Uint32Array(ix), 1) : new V3(new Uint16Array(ix), 1)); return g; };

  /* ---------- pintura de la calle ---------- */
  const COM = `float kl(float x){x=floor(x+.5);return x-16.*floor((x+.5)/16.);}
varying vec4 q,r;varying vec3 w;
#define RA(a,b) (1.-smoothstep(b*.5,b*.5+f,abs(la-(a))))
vec3 noc(vec3 c){c=mix(c,c*vec3(.55,.56,.78),noche*.6);return mix(c,mix(gro,ink,.18),ojo);}
vec3 asfa(vec2 m,float fi){float n=fb(m*.017),n2=texture2D(nt,m*.045).r,g=texture2D(nt,m*.21).b-.5;return mix(vec3(.545,.525,.61),vec3(.60,.56,.63),n)+(n2-.5)*.07+g*.05*fi;}
vec3 piso(float k,vec2 m,float y,float x,float hw,float fi,float f){vec3 a=asfa(m,fi);float n2=texture2D(nt,m*.045).r,g=texture2D(nt,m*.21).b-.5;
if(k>9.5)return vec3(.80,.72,.66)*(1.-.10*step(.5,fract(x*.5))*fi);
if(k>8.5)return mix(vec3(.93,.87,.76),vec3(.88,.80,.70),n2)+g*.07*fi;
if(k>7.5)return mix(vec3(.36,.66,.66),vec3(.44,.73,.69),n2)+g*.05*fi;
if(k>6.5){vec3 c=mix(vec3(.80,.46,.38),vec3(.87,.56,.45),n2)+g*.05*fi;float l=abs(abs(y)-.95);c*=1.-.09*(1.-smoothstep(.2,.5,l));c*=1.-.12*(1.-smoothstep(.04,.04+f,abs(fract(x/5.)-.5)*5.))*fi;return c;}
if(k>5.5)return mix(a,vec3(.80,.75,.74),.45);return a;}`;
  const VL = (paso, y) => `attribute vec2 p,l;attribute vec4 a,b;attribute float e;varying vec4 q,r;varying vec3 w;void main(){float k=b.x-16.*floor((b.x+.5)/16.),hw=a.w;
${paso === 0 ? 'float an=k<5.5?.0023:k<7.5&&k>6.5?.0004:0.;float me=mod(floor((b.x+.5)/32.),2.);if(me>.5&&a.x<0.&&k<6.5)an=.0004;if(an==0.){gl_Position=vec4(2.);return;}hw+=an;' : paso === 2 ? 'if(k>4.5&&k<6.5||k>8.5){gl_Position=vec4(2.);return;}' : ''}
vec2 g=p+l*a.x*hw+vec2(l.y,-l.x)*e*${paso === 2 ? '0.' : 'hw'};w=vec3(g.x,T(p)+.00005+dist*.00022+${y.toFixed(5)},g.y);q=vec4(a.x*hw*1000.,a.y,a.z,a.w*1000.);r=vec4(b.xyz,b.w+floor(b.x/16.)*0.);${paso === 2 ? '' : 'q.y+=e*hw*1000.;'}
gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);gl_Position.z-=${(.000010 + paso * .000003).toFixed(7)}*gl_Position.w;}`;
  const BOR = `float ex=max(-q.y,q.y-q.z),la=abs(q.x);`;
  const F0 = COM + `void main(){${BOR}float an=2.3,al=1.-smoothstep(1.5,2.6,dist);float R=length(vec2(max(ex,0.),q.x));if(al<.02||(ex>0.&&R>q.w+an))discard;vec2 m=w.xz*1000.;float f=max(fwidth(m.x),fwidth(m.y)),fi=1.-smoothstep(.15,.7,f);vec3 c=vec3(.93,.88,.79)*vec3(.98,.95,.95);vec2 lo=abs(fract(m/1.2)-.5);c*=1.-.09*step(.47,max(lo.x,lo.y))*fi;c+=(texture2D(nt,m*.05).r-.5)*.05;float d=(ex>0.?R:la)-q.w;c=mix(c,vec3(1.,.98,.93),1.-smoothstep(.22,.26+f,d));c=mix(c,vec3(.95,.76,.36),(1.-smoothstep(.14,.18+f,abs(d-.95)))*.7*fi);gl_FragColor=vec4(papel(lejos(noc(c),w)),al);}`;
  const F1 = COM + `void main(){${BOR}float al=1.-smoothstep(1.5,2.6,dist);if(al<.02||(ex>0.&&length(vec2(ex,q.x))>q.w))discard;vec2 m=w.xz*1000.;float f=max(max(fwidth(m.x),fwidth(m.y)),.03),fi=1.-smoothstep(.15,.7,f);vec3 c=noc(piso(kl(r.x),m,q.x,q.y,q.w,fi,f));if(noche>.01){float a=(fract(q.y/28.)-.5)*28.,b=abs(q.x)-q.w;c+=vec3(.50,.33,.13)*noche*(1.-ojo)*exp(-(a*a+b*b)/70.);}gl_FragColor=vec4(papel(lejos(c,w)),al);}`;
  const PIN = `vec4 pinta(float f){float k=kl(r.x),ow=mod(floor((r.x+.5)/16.),2.),x=q.y,y=q.x,la=abs(y),hw=q.w,L=r.w;vec4 z=vec4(0.);float d0=r.y>0.?x-r.y:9.,d1=r.z>0.?q.z-x-r.z:9.;if(min(d0,d1)<0.)return z;
vec3 bl=vec3(.98,.97,.94),am=vec3(.97,.75,.24);float ds=step(fract(x/8.),.42);
if(k>6.5&&k<7.5){z=vec4(bl,RA(hw-.12,.13)*.95);return z;}
if(k>7.5)return vec4(bl,max(RA(hw-.1,.1)*.8,RA(0.,.1)*step(fract(x/3.),.5)*.8));
float bo=k<3.5?RA(hw-.28,.11)*.85:0.;z=vec4(bl,bo);
if(ow>.5){float s=2.*hw/L,u=(y+hw)/s,n=floor(u+.5);if(n>.5&&n<L-.5)z=vec4(bl,max(bo,(1.-smoothstep(.06,.06+f,abs(u-n)*s))*ds));if(k<3.5&&y<0.)z.rgb=mix(z.rgb,am,step(.1,RA(hw-.28,.11)));}
else{float ce=k<3.5?RA(.15,.11):RA(0.,.12)*ds;z=mix(z,vec4(am,1.),ce);if(L>3.5){float s=2.*hw/L,u=la/s,n=floor(u+.5);if(n>.5&&n<L*.5-.5)z=mix(z,vec4(bl,1.),(1.-smoothstep(.06,.06+f,abs(u-n)*s))*ds);}}
float mi=step(.2,y);if(r.z>0.&&d1<.45&&(ow>.5||mi>.5)&&la<hw-.35&&k<4.5)z=vec4(bl,.92);if(ow<.5&&r.y>0.&&d0<.45&&y<-.2&&la<hw-.35&&k<4.5)z=vec4(bl,.92);return z;}`;
  const F2 = COM + PIN + `void main(){float al=1.-smoothstep(.9,1.6,dist);float f=max(fwidth(q.x),.03);if(al<.02||q.y<0.||q.y>q.z)discard;vec4 z=pinta(f);z.a*=1.-smoothstep(.3,1.4,f)*.6;if(z.a<.02)discard;gl_FragColor=vec4(papel(lejos(noc(z.rgb),w)),z.a*al*(1.-ojo*.6));}`;
  const o2 = { transparent: true, depthWrite: false, side: THREE.DoubleSide }, M0 = mat(VL(0, 0), F0, o2), M1 = mat(VL(1, .00001), F1, o2), M2 = mat(VL(2, .00002), F2, o2);
  const MZ = mat(`attribute vec4 a;attribute vec2 b;varying vec2 k;varying vec3 w;void main(){float c=cos(a.z),s=sin(a.z);vec2 l=vec2(b.x*.0017,b.y*(a.w-.0003));k=l*1000.;vec2 g=a.xy+vec2(l.x*c-l.y*s,l.x*s+l.y*c);w=vec3(g.x,T(a.xy)+.00008+dist*.00022,g.y);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);gl_Position.z-=.000018*gl_Position.w;}`, `varying vec2 k;varying vec3 w;void main(){float al=1.-smoothstep(.8,1.4,dist),f=max(fwidth(k.y),.02),u=abs(fract(k.y/1.0)-.5);float a=smoothstep(.25-f,.25+f,u);if(al*a<.02)discard;gl_FragColor=vec4(papel(lejos(mix(vec3(.98,.97,.94),mix(gro,ink,.1),max(noche*.35,ojo*.8)),w)),a*al*.93);}`, o2);

  /* ---------- puentes ---------- */
  const ME = mat(`attribute vec3 p;attribute vec4 a,b;attribute vec3 n;varying vec4 q,r;varying vec3 w,nn;varying float cara,bj;void main(){w=vec3(p.x,T(p.xz)+p.y+.00006,p.z);q=a;r=b;nn=n;cara=n.y;bj=p.y;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`, COM + PIN + `varying vec3 nn;varying float cara,bj;void main(){corta(w,.006);vec2 m=w.xz*1000.;float f=max(max(fwidth(m.x),fwidth(m.y)),.03),fi=1.-smoothstep(.15,.7,f);float l=clamp(dot(nn,sol),0.,1.);vec3 c;if(cara>.5){c=piso(kl(r.x),m,q.x,q.y,q.w,fi,f);vec4 z=pinta(max(fwidth(q.x),.03));if(kl(r.x)<8.5&&!(kl(r.x)>4.5&&kl(r.x)<6.5))c=mix(c,z.rgb,z.a);c=mix(c,vec3(.95,.91,.84),step(q.w-.02,abs(q.x)));}else c=mix(vec3(.80,.74,.76),vec3(.93,.87,.82),l)*(.9+.2*texture2D(nt,m*.03+w.y*30.).r);gl_FragColor=vec4(papel(lejos(noc(c),w)),1.);}`, { side: THREE.DoubleSide });
  function puentes(L) {
    const P = [], A = [], B = [], N = [], ix = []; let v = 0; const quad = (a, b, c, d, n, qa, qb, r) => { P.push(...a, ...b, ...c, ...d); for (let i = 0; i < 4; i++) { N.push(...n); B.push(...r); } A.push(...qa[0], ...qa[1], ...qb[1], ...qb[0]); ix.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; };
    for (const l of L) { if (!l.al) continue; const n = l.x.length, pie = l.k > 7, th = pie ? .0005 : .0011, bo = pie ? .0011 : .0007, HW = l.hw + (pie ? 0 : .0005), r = [l.k + 16 * l.ow, l.c0, l.c1, l.n]; let ar = l.a0, pr = null, col = 0;
      for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let dx = l.x[b] - l.x[a], dz = l.z[b] - l.z[a]; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; if (i) ar += Math.hypot(l.x[i] - l.x[i - 1], l.z[i] - l.z[i - 1]) * 1000; const q = { x: l.x[i], z: l.z[i], y: l.y[i] + .0001, nx: -dz, nz: dx, ar };
        if (pr) { const W = (o, s, y) => [o.x + o.nx * s * HW, y, o.z + o.nz * s * HW], Q = (o, s) => [s * HW * 1000, o.ar, l.T, l.hw * 1000]; quad(W(pr, -1, pr.y), W(pr, 1, pr.y), W(q, 1, q.y), W(q, -1, q.y), [0, 1, 0], [Q(pr, -1), Q(pr, 1)], [Q(q, -1), Q(q, 1)], r);
          for (const s of [-1, 1]) { const f = o => Math.max(0, o.y - (o.y < .0014 ? 1 : th)), t = o => o.y + (o.y > .0012 ? bo : .0001); quad(W(pr, s, f(pr)), W(pr, s, t(pr)), W(q, s, t(q)), W(q, s, f(q)), [q.nx * s, 0, q.nz * s], [Q(pr, s), Q(pr, s)], [Q(q, s), Q(q, s)], r); }
          col += q.ar - pr.ar; if (q.y > .0034 && col > (pie ? 16 : 22) && !(l.k < 8 && l.c1 && l.T - q.ar < 8)) { col = 0; const g = pie ? .0003 : .0006, e = pie ? .0003 : Math.min(HW * .55, .003); for (const [sx, sz, nx, nz] of [[1, 1, q.nx, q.nz], [1, -1, -q.nz, q.nx], [-1, -1, -q.nx, -q.nz], [-1, 1, q.nz, -q.nx]]) { const C = (u, w, y) => [q.x + q.nx * u * e + q.nz * w * g, y, q.z + q.nz * u * e - q.nx * w * g], a_ = [sx, sz], b_ = sx === sz ? [sx, -sz] : [-sx, sz]; quad(C(...a_, 0), C(...a_, q.y - th), C(...b_, q.y - th), C(...b_, 0), [nx, 0, nz], [Q(q, 1), Q(q, 1)], [Q(q, 1), Q(q, 1)], r); } } }
        pr = q; } }
    if (!v) return null; return geo([['p', P, 3], ['a', A, 4], ['b', B, 4], ['n', N, 3]], ix);
  }

  /* ---------- edificios con su huella real ---------- */
  const VP = `attribute vec3 p;attribute vec3 n0;attribute vec4 d;varying vec3 w,n;varying vec2 u,dm;varying float s,y,tp;void main(){float h=d.z;s=hs(floor(vec2(d.w,h)*977.));tp=floor(d.w/64.);w=vec3(p.x,T(p.xz)-.002+p.y*(h*.001+.002),p.z);n=n0;y=p.y;u=vec2(d.x,p.y);dm=vec2(d.y,h);if(n0.y>.5)u=vec2(.5);gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  function reales(P, fb) { if (!P.length) return null; const p = [], n = [], d = [], ix = []; let v = 0, id = 0; for (const [q, h, k] of P) { if (THREE.ShapeUtils.area(q) < 0) q.reverse(); let T; try { T = THREE.ShapeUtils.triangulateShape(q, []); } catch { continue; } id = (id + 1) % 63; const D = k * 64 + id, m = q.length; for (let i = 0; i < m; i++) { const a = q[i], b = q[(i + 1) % m], dx = b.x - a.x, dz = b.y - a.y, L = Math.hypot(dx, dz) || 1e-9; for (const [o, y, u] of [[a, 0, 0], [b, 0, 1], [b, 1, 1], [a, 1, 0]]) { p.push(o.x, y, o.y); n.push(dz / L, 0, -dx / L); d.push(u, L * 1000, h, D); } ix.push(v, v + 1, v + 2, v, v + 2, v + 3); v += 4; } for (const o of q) { p.push(o.x, 1, o.y); n.push(0, 1, 0); d.push(.5, 20, h, D); } for (const t of T) ix.push(v + t[0], v + t[1], v + t[2]); v += m; } return geo([['p', p, 3], ['n0', n, 3], ['d', d, 4]], ix); }
  let MB = null;

  /* ---------- todo lo de una zona ---------- */
  const gz = (() => [-1, -1, 1, -1, 1, 1, -1, 1])();
  function arma(o, raw, f, FB) {
    const { L, Z, P } = lee(raw, f, o.z); o.L = L; const p = [], l = [], a = [], b = [], e = [], ix = []; let v = 0; const g = new THREE.Group(); o.geos = []; MB ||= mat(VP, FB, { side: THREE.DoubleSide });
    for (const q of L) { if (q.al) continue; const n = q.x.length, k = q.k + 16 * q.ow + 32 * q.med; let ar = q.a0; const pon = (x, z, nx, nz, ex) => { for (const s of [-1, 1]) { p.push(x, z); l.push(nx, nz); a.push(s, ar, q.T, q.hw); b.push(k, q.c0, q.c1, q.n); e.push(ex); } v += 2; };
      for (let i = 0; i < n; i++) { const x = q.x[i], z = q.z[i]; let ax = i ? x - q.x[i - 1] : 0, az = i ? z - q.z[i - 1] : 0, bx = i < n - 1 ? q.x[i + 1] - x : 0, bz = i < n - 1 ? q.z[i + 1] - z : 0; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (i) ar += la * 1000; if (la > 1e-9) { ax /= la; az /= la; } if (lb > 1e-9) { bx /= lb; bz /= lb; } let dx = ax + bx, dz = az + bz; const m = Math.hypot(dx, dz) || 1; dx /= m; dz /= m; const mi = la > 1e-9 && lb > 1e-9 ? Math.min(1.5, 2 / Math.max(1, m)) : 1;
        if (!i) pon(x, z, -dz, dx, -1); pon(x, z, -dz * mi, dx * mi, 0); if (i === n - 1) pon(x, z, -dz, dx, 1); }
      for (let i = v - 2 * (n + 2); i < v - 2; i += 2) ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    if (v) { const G = geo([['p', p, 2], ['l', l, 2], ['a', a, 4], ['b', b, 4], ['e', e, 1]], ix); o.geos.push(G); o.vias = [M0, M1, M2].map((M, i) => { const m = new THREE.Mesh(G, M); m.renderOrder = -3 + i * .5; g.add(m); return m; }); } else o.vias = [];
    if (Z.length) { const A = [], B = [], I = []; Z.forEach((z, i) => { for (let j = 0; j < 4; j++) { A.push(...z); B.push(gz[2 * j], gz[2 * j + 1]); } I.push(4 * i, 4 * i + 1, 4 * i + 2, 4 * i, 4 * i + 2, 4 * i + 3); }); const G = geo([['a', A, 4], ['b', B, 2]], I), m = new THREE.Mesh(G, MZ); m.renderOrder = -1.5; o.geos.push(G); g.add(m); o.vias.push(m); }
    const E = puentes(L); if (E) { o.geos.push(E); o.pu = new THREE.Mesh(E, ME); g.add(o.pu); }
    const R = reales(P); if (R) { o.geos.push(R); o.re = new THREE.Mesh(R, MB); g.add(o.re); }
    g.children.forEach(m => m.frustumCulled = false); return g;
  }
  return { arma };
};
