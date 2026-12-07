// Motor 3D — efeitos especiais: explosão (clarão, bola de fogo, fumaça, onda de choque, areia, destroços com física),
// pavio com faíscas, fedor, poeira de impacto, cacos de vidro. Toda a física é calculada uma vez, com semente, e lida por tempo.
import { THREE, mat, malha, esfera, grupo, rng, clamp, lerp, seg, sai, V3 } from "./base.js";

const VERT = `
  uniform float t, desloca; varying vec3 vN, vV; varying float vR;
  float h(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
    return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x), mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x), f.y),
               mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x), mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x), f.y), f.z); }
  void main(){
    vec3 semente = vec3(modelMatrix[3].xyz * 0.13);
    float r = n(normal * 2.3 + semente + t * 1.7) * 0.65 + n(normal * 5.5 + semente - t * 2.9) * 0.35;
    vR = r; vec3 p = position + normal * (r - 0.4) * desloca;
    vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz;
    gl_Position = projectionMatrix * mv; }`;
const FRAG = `
  uniform float calor, opac; uniform vec3 tom; varying vec3 vN, vV; varying float vR;
  void main(){
    float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    float q = clamp(calor * (0.3 + vR * 0.95) + (f - 0.6) * 0.3, 0.0, 1.35);
    vec3 fumaca = mix(tom * 0.45, tom * 1.5, vR) * (0.8 + 0.35 * f);
    vec3 cor = fumaca;
    cor = mix(cor, vec3(0.75, 0.07, 0.01), smoothstep(0.12, 0.38, q));
    cor = mix(cor, vec3(1.35, 0.38, 0.02), smoothstep(0.36, 0.62, q));
    cor = mix(cor, vec3(1.8, 0.78, 0.07), smoothstep(0.62, 0.9, q));
    cor = mix(cor, vec3(2.7, 1.8, 0.6), smoothstep(0.95, 1.3, q));
    gl_FragColor = vec4(cor, opac * smoothstep(0.0, 0.32, f)); }`;

const geoPuff = new THREE.IcosahedronGeometry(1, 4);
/** bola macia de fumaça ou poeira (tom em cor linear) */
export function criarPuff(cena, tom = [0.13, 0.1, 0.09]) {
  const u = { t: { value: 0 }, calor: { value: 0 }, opac: { value: 1 }, desloca: { value: 0.65 }, tom: { value: new THREE.Vector3(...tom) } };
  const m = new THREE.Mesh(geoPuff, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false }));
  m.visible = false; m.frustumCulled = false; m.renderOrder = 6; cena.add(m);      // depois dos rostos (que são transparentes)
  return { m, u };
}

/** nuvem de "bolas" de fogo que viram fumaça. Devolve atualizar(tau) com tau = segundos desde a explosão. */
function bolaDeFogo(cena, centro, escala, semente) {
  const r = rng(semente), geo = new THREE.IcosahedronGeometry(1, 4), bolas = [];
  for (let i = 0; i < 46; i++) {
    const u = { t: { value: 0 }, calor: { value: 1 }, opac: { value: 1 }, desloca: { value: 0.7 }, tom: { value: new THREE.Vector3(0.13, 0.1, 0.09) } };
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: i < 20 }));
    m.visible = false; m.frustumCulled = false; cena.add(m);
    const a = r() * 6.283, alto = i < 20 ? r() : Math.pow(r(), 0.5);
    const dir = V3(Math.cos(a) * (1 - alto * 0.55), 0.15 + alto * 1.25, Math.sin(a) * (1 - alto * 0.55));
    bolas.push({ m, u, dir, dist: (2 + r() * 5.2) * escala, raio: (0.9 + r() * 1.75) * escala, sobe: (0.5 + r() * 1.9) * escala,
      atraso: r() * (i < 20 ? 0.06 : 0.22), frio: 0.75 + r() * 1.5, vida: 3.2 + r() * 3 });
  }
  return (tau) => bolas.forEach((b) => {
    const k = tau - b.atraso; b.m.visible = k > 0 && k < b.vida; if (!b.m.visible) return;
    const exp = 1 - Math.exp(-k * 5.5);
    b.m.position.copy(centro).addScaledVector(b.dir, b.dist * exp); b.m.position.y += b.sobe * k + 0.4;
    b.m.scale.setScalar(b.raio * (0.25 + 0.75 * exp + k * 0.16));
    b.u.t.value = tau; b.u.calor.value = clamp(1.2 - k / b.frio, 0, 1.2); b.u.desloca.value = 0.45 + Math.min(k, 1) * 0.35;
    b.u.opac.value = clamp(1.0 - seg(k, b.vida * 0.45, b.vida));
  });
}

/** física simples pré-calculada: gravidade, quique com perda, parada no chão */
function simular(p0, v0, o) {
  const dt = 1 / 120, dur = o.dur ?? 7, n = Math.ceil(dur / dt), dados = new Float32Array(n * 4);
  let [x, y, z] = [p0.x, p0.y, p0.z], [vx, vy, vz] = [v0.x, v0.y, v0.z], parado = false, giro = 0, quiques = 0, tPouso = Infinity;
  for (let i = 0; i < n; i++) {
    if (!parado) {
      vy -= (o.g ?? 11) * dt; const k = 1 - (o.arrasto ?? 0.12) * dt; vx *= k; vy *= k; vz *= k;
      x += vx * dt; y += vy * dt; z += vz * dt; giro += (o.giro ?? 4) * dt * (quiques ? 0.4 : 1);
      const chao = o.chao(x, z) + (o.raio ?? 0.1) * 0.6;
      if (y < chao && vy < 0) { y = chao; if (tPouso === Infinity) tPouso = i * dt;
        if (quiques < (o.quiques ?? 1) && vy < -2) { vy *= -(o.elast ?? 0.22); vx *= 0.45; vz *= 0.45; quiques++; } else parado = true; }
    }
    dados.set([x, y, z, giro], i * 4);
  }
  return { tPouso, em(tau, alvo) { const i = clamp(Math.floor(tau / dt), 0, n - 2), u = clamp(tau / dt - i);
    alvo.set(lerp(dados[i * 4], dados[i * 4 + 4], u), lerp(dados[i * 4 + 1], dados[i * 4 + 5], u), lerp(dados[i * 4 + 2], dados[i * 4 + 6], u));
    return lerp(dados[i * 4 + 3], dados[i * 4 + 7], u); } };
}

export function criarExplosao(cena, o) {
  const centro = o.centro.clone(), r = rng(o.semente ?? 41), chao = o.chao;
  const fogo = bolaDeFogo(cena, centro, o.escala ?? 1, (o.semente ?? 41) + 1);
  const luz = new THREE.PointLight(0xff9a3c, 0, 90, 1.4); luz.position.copy(centro).add(V3(0, 4, 2)); cena.add(luz);
  // ondas de choque
  const anel = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 90), new THREE.MeshBasicMaterial({ color: 0xfff2d8, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  anel.rotation.x = -Math.PI / 2; anel.position.set(centro.x, chao(centro.x, centro.z) + 0.25, centro.z); cena.add(anel);
  const domo = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { opac: { value: 0 } },
    vertexShader: "varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform float opac; varying vec3 vN, vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 4.0); gl_FragColor = vec4(1.4, 1.2, 0.95, f * opac); }" }));
  domo.position.copy(centro); cena.add(domo);
  // destroços (pedaços de gordura): instâncias com trajetória própria
  const g1 = new THREE.IcosahedronGeometry(1, 0), pedacos = o.pedacos ?? 260;
  const cores = [0xf09aa6, 0xd9606f, 0xf6cfc0, 0x56697f, 0xb8404f];
  const grupos = cores.map((c) => { const m = new THREE.InstancedMesh(g1, mat(c, { facetado: true, rug: 0.3, rim: 0.5, corRim: 0xffe0d0 }), Math.ceil(pedacos / cores.length));
    m.castShadow = true; m.frustumCulled = false; cena.add(m); return m; });
  const itens = [];
  for (let i = 0; i < pedacos; i++) {
    const a = r() * 6.283, h = 3 + r() * 11, v = 7 + Math.pow(r(), 0.5) * 13, raio = 0.07 + Math.pow(r(), 3) * 0.55;
    const p0 = V3(centro.x + (r() - 0.5) * 12, centro.y + r() * 1.6, centro.z + (r() - 0.5) * 2.4);
    const v0 = V3(Math.cos(a) * h, v, Math.sin(a) * h + (o.vento ?? 0));
    itens.push({ g: i % cores.length, k: Math.floor(i / cores.length), raio, eixo: V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), forma: [1 + r() * 0.7, 0.5 + r() * 0.6, 0.7 + r() * 0.5],
      atraso: r() * 0.08, sim: simular(p0, v0, { chao, raio, giro: 3 + r() * 9, dur: 12 }) });
  }
  // areia: milhares de grãos balísticos (pontos)
  const NA = 4200, posA = new Float32Array(NA * 3), vA = [];
  for (let i = 0; i < NA; i++) { const a = r() * 6.283, h = 1 + r() * 13; vA.push([centro.x + (r() - 0.5) * 13, centro.z + (r() - 0.5) * 3, Math.cos(a) * h, 4 + Math.pow(r(), 1.5) * 19, Math.sin(a) * h, r() * 0.12]); }
  const ga = new THREE.BufferGeometry(); ga.setAttribute("position", new THREE.BufferAttribute(posA, 3));
  const areia = new THREE.Points(ga, new THREE.PointsMaterial({ color: 0xd9b06c, size: 0.13, sizeAttenuation: true, transparent: true })); areia.frustumCulled = false; cena.add(areia);
  // poeira baixa que rola pela praia
  const poeira = Array.from({ length: 34 }, (_, i) => {
    const q = criarPuff(cena, [0.55, 0.38, 0.19]); const a = (i / 34) * 6.283 + r() * 0.2; return { ...q, a, dist: 8 + r() * 9, raio: 0.7 + r() * 1.5, atraso: r() * 0.12 };
  });
  // cratera
  const cratera = new THREE.Mesh(new THREE.CircleGeometry(7.5, 40), new THREE.MeshStandardMaterial({ color: 0x4a2f22, transparent: true, roughness: 1, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  cratera.rotation.x = -Math.PI / 2; cratera.scale.set(1.25, 0.55, 1); cratera.position.set(centro.x, chao(centro.x, centro.z) + 0.04, centro.z); cena.add(cratera);

  const d = new THREE.Object3D(), p = V3();
  return {
    /** tau = tempo (s) desde a detonação no relógio da explosão (pode estar em câmera lenta); < 0 = antes */
    atualizar(tau) {
      const on = tau >= 0;
      fogo(on ? tau : -1);
      luz.intensity = on ? 170 * Math.exp(-tau * 2.2) : 0;
      anel.visible = on && tau < 1.1; if (anel.visible) { anel.scale.setScalar(1 + sai(tau / 1.1) * 34); anel.material.opacity = (1 - tau / 1.1) * 0.85; }
      domo.visible = on && tau < 0.7; if (domo.visible) { domo.scale.setScalar(2 + sai(tau / 0.7) * 24); domo.material.uniforms.opac.value = 0.5 * (1 - tau / 0.7); }
      for (const m of grupos) m.visible = on;
      if (on) { for (const it of itens) {
          const k = Math.max(0, tau - it.atraso), giro = it.sim.em(k, p);
          d.position.copy(p); d.quaternion.setFromAxisAngle(it.eixo, giro);
          const amassa = k > it.sim.tPouso ? 0.62 : 1; d.scale.set(it.raio * it.forma[0], it.raio * it.forma[1] * amassa, it.raio * it.forma[2]); d.updateMatrix(); grupos[it.g].setMatrixAt(it.k, d.matrix);
        } for (const m of grupos) m.instanceMatrix.needsUpdate = true; }
      areia.visible = on && tau < 4;
      if (areia.visible) { for (let i = 0; i < NA; i++) { const [x0, z0, vx, vy, vz, at] = vA[i], k = Math.max(0, tau - at), f = (1 - Math.exp(-k * 1.4)) / 1.4;
            posA[i * 3] = x0 + vx * f; posA[i * 3 + 1] = Math.max(0.05, vy * f - 3.2 * k * k); posA[i * 3 + 2] = z0 + vz * f; }
        ga.attributes.position.needsUpdate = true; areia.material.opacity = 1 - seg(tau, 2.8, 4); }
      for (const q of poeira) { const k = tau - q.atraso; q.m.visible = on && k > 0 && k < 3.6; if (!q.m.visible) continue;
        const e = 1 - Math.exp(-k * 2.2); q.m.position.set(centro.x + Math.cos(q.a) * q.dist * e * 1.35, q.raio * 0.4 + k * 0.18, centro.z + Math.sin(q.a) * q.dist * e * 0.8);
        q.m.scale.setScalar(q.raio * (0.4 + e * 0.9 + k * 0.12)); q.u.t.value = k * 0.6; q.u.opac.value = 0.85 * (1 - seg(k, 0.8, 3.6)); }
      cratera.visible = on; cratera.material.opacity = clamp(tau * 8) * 0.75;
    },
  };
}

/** pedaço gigante em voo guiado: parábola de A até B, chegando em t1 (para a câmera seguir) */
export function criarBloco(cena, raio = 1.1) {
  const g = grupo(cena), v = V3();
  const geo = new THREE.IcosahedronGeometry(raio, 14), p = geo.attributes.position, cores = [], c = new THREE.Color();
  const rosa = new THREE.Color(0xe57f8b), creme = new THREE.Color(0xf7d6c4), pele = new THREE.Color(0x4d6078), carne = new THREE.Color(0xb8404f);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize();
    const n1 = Math.sin(v.x * 4.1 + 1) * Math.sin(v.y * 3.7) * Math.sin(v.z * 4.9 + 2), n2 = Math.sin(v.x * 9.3) * Math.sin(v.y * 8.1 + 3) * Math.sin(v.z * 10.7);
    c.copy(rosa).lerp(creme, clamp(n2 * 3)).lerp(carne, clamp(-n1 * 2.2)); if (v.y + n1 * 0.7 + n2 * 0.25 > 0.38) c.copy(pele); cores.push(c.r, c.g, c.b);
    v.multiplyScalar(raio * (1 + n1 * 0.3 + n2 * 0.07)); p.setXYZ(i, v.x * 1.18, v.y * 0.8, v.z); }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3)); geo.computeVertexNormals();
  const giro = grupo(g);
  malha(geo, mat(0xffffff, { vcores: true, rug: 0.3, rim: 0.7, corRim: 0xffe0d0 }), { pai: giro });
  return { raiz: g, voo(t, t0, t1, A, B, altura = 12) {
    g.visible = t >= t0; if (!g.visible) return;
    const u = seg(t, t0, t1);
    g.position.lerpVectors(A, B, u); g.position.y += 4 * altura * u * (1 - u) - 0.45 * clamp((t - t1) * 12);
    giro.rotation.set(u * 12.566, u * 6.283, u * 6.283);
    const a = t > t1 ? Math.exp(-(t - t1) * 9) : 0;
    g.scale.set(1 + (t > t1 ? 0.14 : 0) + a * 0.2, t > t1 ? 0.84 - a * 0.22 : 1, 1 + (t > t1 ? 0.12 : 0) + a * 0.16);
  } };
}

/** explosão pequena de impacto: lascas, cacos e poeira em torno de um ponto */
export function criarImpacto(cena, centro, o = {}) {
  const r = rng(o.semente ?? 77), n = o.n ?? 90;
  const vidro = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), mat(0xcdeeff, { metal: 0.6, rug: 0.05, rim: 1.2, emissivo: 0x335566 }), n);
  vidro.frustumCulled = false; cena.add(vidro);
  const gordura = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), mat(0xe9808d, { facetado: true, rug: 0.3 }), 50); gordura.frustumCulled = false; cena.add(gordura);
  const mk = (m, i, vel, raio) => { const a = r() * 6.283, h = 2 + r() * vel; return { m, i, raio, eixo: V3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(),
    sim: simular(centro.clone().add(V3((r() - 0.5) * 2, r() * 0.5, (r() - 0.5) * 1.2)), V3(Math.cos(a) * h, 2 + r() * 8, Math.sin(a) * h), { chao: o.chao, raio, giro: 8 + r() * 14, dur: 5 }) }; };
  const itens = [...Array.from({ length: n }, (_, i) => mk(vidro, i, 6, 0.05 + r() * 0.1)), ...Array.from({ length: 50 }, (_, i) => mk(gordura, i, 7, 0.07 + r() * 0.2))];
  const d = new THREE.Object3D(), p = V3();
  return (tau) => {
    vidro.visible = tau >= 0; gordura.visible = tau >= 0 && !o.semGordura; if (tau < 0) return;
    for (const it of itens) { const g = it.sim.em(tau, p); d.position.copy(p); d.quaternion.setFromAxisAngle(it.eixo, g); d.scale.setScalar(it.raio); d.updateMatrix(); it.m.setMatrixAt(it.i, d.matrix); }
    vidro.instanceMatrix.needsUpdate = gordura.instanceMatrix.needsUpdate = true;
  };
}

export function criarFaiscas(cena, n = 70) {
  const r = rng(5), pos = new Float32Array(n * 3), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(5, 3, 0.8), size: 0.05, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); pts.frustumCulled = false; cena.add(pts);
  const nucleo = malha(esfera(0.055, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 6, 2) }), { pai: cena, sombra: false, recebe: false });
  const luz = new THREE.PointLight(0xffb347, 0, 6, 2); cena.add(luz);
  const sementes = Array.from({ length: n }, () => [r(), r() * 6.283, 0.6 + r() * 2.2, r() * 2 - 0.4]);
  return (t, p, ligado) => {
    pts.visible = nucleo.visible = ligado; luz.intensity = ligado ? 5 + Math.sin(t * 57) * 2 : 0; if (!ligado) return;
    nucleo.position.copy(p); luz.position.copy(p); nucleo.scale.setScalar(1 + Math.sin(t * 71) * 0.35);
    sementes.forEach(([f, a, v, vy], i) => { const k = ((t * 2.6 + f) % 1) * 0.42;
      pos[i * 3] = p.x + Math.cos(a) * v * k; pos[i * 3 + 1] = p.y + vy * v * k - 4.5 * k * k; pos[i * 3 + 2] = p.z + Math.sin(a) * v * k; });
    g.attributes.position.needsUpdate = true;
  };
}

export function criarFedor(cena, pontos) {
  const fitas = pontos.map((p, i) => {
    const g = new THREE.PlaneGeometry(0.16, 2.2, 1, 30); g.translate(0, 1.1, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x8fbf3f, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    m.position.set(...p); cena.add(m); return { m, g, base: Float32Array.from(g.attributes.position.array), i };
  });
  const moscas = Array.from({ length: 11 }, (_, i) => malha(esfera(0.028, 6, 4), mat(0x151515, { rim: 0 }), { pai: cena, sombra: false }));
  const r = rng(13), orb = moscas.map(() => [r() * 12 - 6, 2.6 + r() * 1.8, r() * 3 - 0.6, 0.3 + r() * 0.8, r() * 6, 2 + r() * 4]);
  return (t, on) => {
    for (const f of fitas) { f.m.visible = on; const p = f.g.attributes.position;
      for (let k = 0; k < p.count; k++) { const y = f.base[k * 3 + 1]; p.setX(k, f.base[k * 3] * (1 - y / 2.5) + Math.sin(y * 3.4 - t * 3 + f.i) * 0.2 * (0.3 + y / 2)); }
      p.needsUpdate = true; f.m.material.opacity = 0.35 + 0.25 * Math.sin(t * 2 + f.i * 1.7); }
    moscas.forEach((m, i) => { const [x, y, z, raio, fase, v] = orb[i]; m.visible = on; m.position.set(x + Math.cos(t * v + fase) * raio, y + Math.sin(t * v * 1.7 + fase) * 0.4, z + Math.sin(t * v + fase) * raio); });
  };
}
