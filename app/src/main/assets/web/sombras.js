/* Sombras de casas, edificios, árboles y lugares: cada forma se aplasta contra el suelo en la dirección del sol.
   Una marca por píxel evita que dos sombras encimadas se oscurezcan dos veces. */
window.Sombras = ({ THREE, mat, TS }) => {
  const SO = `varying vec3 w;vec4 cae(vec2 g,float h){vec2 k=sol.xz/max(.42,sol.y);g-=k*h;w=vec3(g.x,T(g)+.0001+dist*.0003,g.y);vec4 v=projectionMatrix*viewMatrix*vec4(w,1.);v.z-=.00004*v.w;return v;}`;
  const FS = `varying vec3 w;void main(){float a=mix(.34,.20,noche)*(1.-ojo)*(1.-smoothstep(nie.x*.8,nie.y*.7,distance(cameraPosition,w)))*(1.-smoothstep(4.5,7.,dist));if(a<.01)discard;gl_FragColor=vec4(mix(vec3(.27,.20,.42),vec3(.05,.05,.17),noche),a);}`;
  const o = { transparent: true, depthWrite: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }, pon = (g, m) => { const s = new THREE.Mesh(g, m); s.frustumCulled = false; s.renderOrder = -1; return s; };
  const casa = `attribute vec2 aP;attribute vec4 aD;uniform vec2 org,tam;` + SO + `void main(){vec2 c=org+aP*tam;float an=aD.z*255./256.*3.14159265,ca=cos(an),sa=sin(an);vec2 l=position.xz*.3*aD.xy*aD.xy;gl_Position=cae(c+l.x*vec2(ca,sa)+l.y*vec2(-sa,ca),min(1.,position.y)*aD.w*.255*alt);}`;
  const arbol = `attribute vec2 aP;attribute float aH;uniform vec2 org;` + SO + `void main(){vec2 c=org+aP*${TS.toFixed(1)};if(dist<.7&&distance(c,foco.xz)<.1){gl_Position=vec4(2.);return;}float s=hs(aP*999.),h=aH*.255*mix(1.15,1.6,s);gl_Position=cae(c+position.xz*h*(.30+.14*s),(position.y*.42+.62)*h);}`;
  const mReal = mat(`attribute vec3 p;attribute vec4 d;` + SO + `void main(){gl_Position=cae(p.xz,p.y*d.z*.001);}`, FS, o);
  const lugar = `uniform vec2 org;` + SO + `void main(){gl_Position=cae(org+position.xz*.001,max(0.,position.y)*.001);}`;
  return { casas: (g, org, tam) => pon(g, mat(casa, FS, o, { org, tam })), arboles: (g, org) => pon(g, mat(arbol, FS, o, { org })), reales: g => pon(g, mReal), lugar: (g, org) => pon(g, mat(lugar, FS, o, { org })) };
};
