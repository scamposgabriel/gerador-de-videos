// Motor 3D — campo, fazenda e época: chão com estrada de terra ou plantação, árvores, cercas, casas, torcida distante,
// carro de 1904, caminhão, poço, faixa, bandeirinhas, emu, metralhadora de tripé. Tudo por código.
import { THREE, mat, malha, esfera, capsula, cilindro, grupo, texturaCanvas, rng, fbm, ruido2, clamp, lerp, V3 } from "./base.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** chão ondulado: plano (altura 0) na área de ação e colinas longe. o.estrada = {z, larg} faz uma estrada de terra ao longo de x */
export function criarChao(cena, o = {}) {
  const plano = o.plano ?? 22, estrada = o.estrada ?? null;
  const altura = (x, z) => { const longe = clamp((Math.max(Math.abs(z) - plano, Math.abs(x) - (o.planoX ?? 70)) ) / 25);
    return longe * longe * (3.5 + fbm(x * 0.045, z * 0.045) * 7) + fbm(x * 0.16, z * 0.16) * 0.14 * clamp((Math.abs(z) - 8) / 8); };
  const g = new THREE.PlaneGeometry(320, 240, 220, 170); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, cores = [], r = rng(o.semente ?? 3), c = new THREE.Color();
  const a = new THREE.Color(o.cor1 ?? 0x7fae45), b = new THREE.Color(o.cor2 ?? 0xa8b94a), terra = new THREE.Color(o.corEstrada ?? 0xc49a68);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i); p.setY(i, altura(x, z));
    c.copy(a).lerp(b, clamp(0.5 + fbm(x * 0.07 + 9, z * 0.07) * 1.5));
    if (estrada) { const d = Math.abs(z - estrada.z + ruido2(x * 0.15, 3) * 0.5); c.lerp(terra, clamp((estrada.larg / 2 + 0.6 - d) / 0.9)); }
    c.offsetHSL(0, 0, (r() - 0.5) * 0.035); cores.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3));
  const ng = g.toNonIndexed(); ng.computeVertexNormals();
  const mesh = malha(ng, mat(0xffffff, { vcores: true, facetado: true, rug: 0.96, rim: 0 }), { pai: cena, sombra: false });
  // tufos e pedrinhas
  const folha = new THREE.ConeGeometry(0.045, 0.42, 4); folha.translate(0, 0.2, 0);
  const n = o.tufos ?? 2200, inst = new THREE.InstancedMesh(folha, mat(o.corTufo ?? 0x6f9c3a, { rim: 0.2 }), n), d = new THREE.Object3D(); inst.receiveShadow = true; cena.add(inst);
  let cx = 0, cz = 0;
  for (let i = 0; i < n; i++) { if (i % 6 === 0) { cx = (r() - 0.5) * 100; cz = (r() - 0.5) * 70; if (estrada && Math.abs(cz - estrada.z) < estrada.larg / 2 + 0.8) cz += estrada.larg + 2; }
    const x = cx + (r() - 0.5) * 0.5, z = cz + (r() - 0.5) * 0.5; d.position.set(x, altura(x, z) - 0.03, z); d.rotation.set((r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6); d.scale.setScalar(0.6 + r() * 0.8); d.updateMatrix(); inst.setMatrixAt(i, d.matrix); }
  const pedra = new THREE.IcosahedronGeometry(1, 0), mp = mat(o.corPedra ?? 0x9d9286, { facetado: true });
  if (estrada) for (let i = 0; i < 180; i++) { const s = 0.03 + r() * 0.08; const x = (r() - 0.5) * 120, z = estrada.z + (r() - 0.5) * (estrada.larg + 1.4); malha(pedra, mp, { pai: cena, pos: [x, s * 0.4, z], esc: [s, s * 0.6, s] }); }
  return { mesh, altura };
}

export function criarArvores(cena, lista, altura, o = {}) {
  const tronco = mat(0x7b5638, { facetado: true }), copas = (o.cores ?? [0x4f8a3a, 0x69a443, 0x3d7a42]).map((c) => mat(c, { facetado: true, rim: 0.25, corRim: 0xe8ffc8 }));
  const bola = new THREE.IcosahedronGeometry(1, 1), r = rng(o.semente ?? 8);
  const grupos = [];
  for (const [x, z, s = 1] of lista) {
    const g = grupo(cena, [x, altura(x, z), z]); g.scale.setScalar(s); grupos.push(g);
    malha(cilindro(0.18, 0.3, 2.2, 7), tronco, { pai: g, pos: [0, 1.1, 0] });
    const m = copas[Math.floor(r() * copas.length)];
    for (let i = 0; i < 6; i++) { const q = 0.7 + r() * 0.7; malha(bola, m, { pai: g, pos: [(r() - 0.5) * 1.7, 2.5 + r() * 1.5, (r() - 0.5) * 1.5], esc: [q, q * 0.85, q], rot: [r() * 3, r() * 3, 0] }); }
  }
  return grupos;
}

export function criarCerca(cena, x0, x1, z, altura, cor = 0x9a7650) {
  const m = mat(cor, { facetado: true });
  for (let x = x0; x <= x1; x += 2.2) { malha(cilindro(0.075, 0.095, 1.05, 6), m, { pai: cena, pos: [x, altura(x, z) + 0.5, z] });
    for (const y of [0.45, 0.82]) malha(new THREE.BoxGeometry(2.22, 0.08, 0.05), m, { pai: cena, pos: [x + 1.1, altura(x + 1.1, z) + y, z] }); }
}

export function criarCasa(o = {}) {
  const g = new THREE.Group(), parede = mat(o.cor ?? 0xe9d9bb), telhado = mat(o.telhado ?? 0xa8432f, { facetado: true }), escuro = mat(0x3a4a63, { rug: 0.2, metal: 0.3 }), porta = mat(0x6b4326);
  const L = o.larg ?? 5, A = o.alt ?? 3, P = o.prof ?? 4;
  malha(new THREE.BoxGeometry(L, A, P), parede, { pai: g, pos: [0, A / 2, 0] });
  const t = new THREE.Shape(); t.moveTo(-L / 2 - 0.35, 0); t.lineTo(0, o.cumeeira ?? 1.7); t.lineTo(L / 2 + 0.35, 0); t.closePath();
  const gt = new THREE.ExtrudeGeometry(t, { depth: P + 0.5, bevelEnabled: false }); gt.translate(0, 0, -(P + 0.5) / 2); malha(gt, telhado, { pai: g, pos: [0, A, 0] });
  malha(new THREE.BoxGeometry(0.9, 1.7, 0.1), porta, { pai: g, pos: [0, 0.85, P / 2 + 0.03] });
  for (const x of [-L * 0.3, L * 0.3]) { malha(new THREE.BoxGeometry(0.85, 0.9, 0.08), mat(0xf6f0e2), { pai: g, pos: [x, A * 0.55, P / 2 + 0.02] }); malha(new THREE.BoxGeometry(0.68, 0.74, 0.1), escuro, { pai: g, pos: [x, A * 0.55, P / 2 + 0.03] }); }
  return g;
}

/** torcida distante: centenas de figurinhas instanciadas que pulam e balançam. devolve animar(t, empolgacao) */
export function criarTorcida(cena, areas, altura, o = {}) {
  const r = rng(o.semente ?? 15), total = areas.reduce((n, a) => n + a.n, 0);
  const corpo = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.26, 0.55, 4, 10), mat(0xffffff, { rim: 0.3 }), total);
  const cabeca = new THREE.InstancedMesh(new THREE.SphereGeometry(0.27, 14, 10), mat(0xffffff, { rim: 0.3 }), total);
  const chapeu = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.34, 0.2, 12), mat(0xffffff), total);
  for (const m of [corpo, cabeca, chapeu]) { m.castShadow = true; m.frustumCulled = false; cena.add(m); }
  const roupas = o.roupas ?? [0xf1ead8, 0x6f4e37, 0x34456b, 0x8b2f2f, 0x4f6b46, 0xd8b25a, 0x555560], peles = [0xf1b98e, 0xd99a6c, 0xb9774e, 0xf6cbab], chapeus = [0xe3c98f, 0x2b2b33, 0x6f4e37, 0xf1ead8];
  const gente = []; const c = new THREE.Color();
  for (const a of areas) for (let i = 0; i < a.n; i++) gente.push({ x: lerp(a.x0, a.x1, r()), z: lerp(a.z0, a.z1, r()), s: 0.85 + r() * 0.3, f: r() * 6.28, v: 3 + r() * 5, olha: a.ry ?? 0 });
  gente.forEach((g, i) => { corpo.setColorAt(i, c.set(roupas[Math.floor(r() * roupas.length)])); cabeca.setColorAt(i, c.set(peles[Math.floor(r() * peles.length)])); chapeu.setColorAt(i, c.set(chapeus[Math.floor(r() * chapeus.length)])); });
  const d = new THREE.Object3D();
  return (t, emp = 0.4) => {
    gente.forEach((g, i) => { const y = altura(g.x, g.z) + Math.max(0, Math.sin(t * g.v + g.f)) * 0.3 * emp, inc = Math.sin(t * g.v * 0.5 + g.f) * 0.12 * emp;
      d.rotation.set(0, g.olha, inc); d.scale.setScalar(g.s);
      d.position.set(g.x, y + 0.62 * g.s, g.z); d.updateMatrix(); corpo.setMatrixAt(i, d.matrix);
      d.position.set(g.x - inc * 0.4, y + 1.36 * g.s, g.z); d.updateMatrix(); cabeca.setMatrixAt(i, d.matrix);
      d.position.set(g.x - inc * 0.5, y + 1.62 * g.s, g.z); d.updateMatrix(); chapeu.setMatrixAt(i, d.matrix); });
    corpo.instanceMatrix.needsUpdate = cabeca.instanceMatrix.needsUpdate = chapeu.instanceMatrix.needsUpdate = true;
  };
}

export function criarFaixa(texto, o = {}) {
  const g = new THREE.Group(), L = o.larg ?? 7, madeira = mat(0x8a6239);
  const tex = texturaCanvas(1024, 192, (x, w, h) => { x.fillStyle = o.fundo ?? "#f4ead2"; x.fillRect(0, 0, w, h); x.strokeStyle = "#8b2f2f"; x.lineWidth = 16; x.strokeRect(8, 8, w - 16, h - 16);
    x.fillStyle = "#25213a"; x.font = "900 100px Georgia, serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(texto, w / 2, h / 2 + 6, w - 60); }).t;
  const f = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), m = mat(0xe9dcc0);
  malha(new THREE.BoxGeometry(L, L * 0.1875, 0.06), [m, m, m, m, f, f], { pai: g, pos: [0, o.alt ?? 3.7, 0] });
  for (const s of [-1, 1]) { malha(cilindro(0.11, 0.13, (o.alt ?? 3.7) + 0.8, 8), madeira, { pai: g, pos: [s * (L / 2 + 0.1), ((o.alt ?? 3.7) + 0.8) / 2, 0] }); malha(esfera(0.17), mat(0xd8b25a, { metal: 0.6, rug: 0.3 }), { pai: g, pos: [s * (L / 2 + 0.1), (o.alt ?? 3.7) + 0.9, 0] }); }
  return g;
}

export function criarBandeirinhas(cena, A, B, n = 18) {
  const cores = [0xc23b2e, 0xf4ead2, 0x2f4f8f].map((c) => mat(c, { lados: THREE.DoubleSide })), tri = new THREE.Shape(); tri.moveTo(-0.2, 0); tri.lineTo(0.2, 0); tri.lineTo(0, -0.42); tri.closePath();
  const geo = new THREE.ShapeGeometry(tri), pontos = [];
  for (let i = 0; i <= n; i++) { const u = i / n, p = A.clone().lerp(B, u); p.y -= Math.sin(Math.PI * u) * 0.55; pontos.push(p); }
  malha(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pontos), 60, 0.015, 5), mat(0x3a2c22), { pai: cena, sombra: false });
  const bs = pontos.slice(0, -1).map((p, i) => malha(geo, cores[i % 3], { pai: cena, pos: [p.x, p.y, p.z] }));
  return (t) => bs.forEach((b, i) => { b.rotation.x = Math.sin(t * 4 + i * 0.7) * 0.28; });
}

/** automóvel aberto dos anos 1900: rodas de raios, banco alto, faróis de latão. devolve rodar(distancia), animar(t, motor) */
export function criarCarroAntigo(cor = 0x7a1f24) {
  const g = new THREE.Group(), corpo = grupo(g), pintura = mat(cor, { rug: 0.22, metal: 0.3, rim: 0.6 }), latao = mat(0xd8a93a, { metal: 0.9, rug: 0.22 }), preto = mat(0x17151a, { rug: 0.6 }), couro = mat(0x3b2418, { rug: 0.5 });
  malha(new RoundedBoxGeometry(2.7, 0.34, 1.35, 3, 0.1), pintura, { pai: corpo, pos: [0, 0.78, 0] });
  malha(new RoundedBoxGeometry(0.85, 0.5, 0.95, 4, 0.18), pintura, { pai: corpo, pos: [1.15, 1.1, 0] });
  malha(new RoundedBoxGeometry(0.1, 0.52, 0.86, 2, 0.04), latao, { pai: corpo, pos: [1.6, 1.1, 0] });
  malha(new RoundedBoxGeometry(0.75, 0.18, 1.3, 3, 0.07), couro, { pai: corpo, pos: [-0.55, 1.06, 0] });
  malha(new RoundedBoxGeometry(0.18, 0.7, 1.32, 3, 0.07), pintura, { pai: corpo, pos: [-1.05, 1.38, 0], rot: [0, 0, 0.16] });
  malha(cilindro(0.035, 0.035, 0.7, 8), preto, { pai: corpo, pos: [0.45, 1.3, 0.25], rot: [0, 0, 0.55] });
  malha(new THREE.TorusGeometry(0.22, 0.035, 8, 28), preto, { pai: corpo, pos: [0.27, 1.6, 0.25], rot: [Math.PI / 2, -0.55, 0] });
  for (const s of [-1, 1]) { malha(esfera(0.12, 18, 14), latao, { pai: corpo, pos: [1.62, 1.18, s * 0.58] }); malha(esfera(0.075, 12, 10), mat(0xfff3c4, { emissivo: 0xffe9a0, forcaEm: 0.4 }), { pai: corpo, pos: [1.72, 1.18, s * 0.58] }); }
  const rodas = [];
  for (const x of [-0.95, 1.15]) for (const s of [-1, 1]) {
    const R = x < 0 ? 0.55 : 0.48, r = grupo(g, [x, R, s * 0.8]); rodas.push(r);
    malha(new THREE.TorusGeometry(R - 0.05, 0.055, 10, 36), preto, { pai: r });
    for (let i = 0; i < 6; i++) malha(cilindro(0.018, 0.018, (R - 0.07) * 2, 6), latao, { pai: r, rot: [0, 0, (i / 6) * Math.PI] });
    malha(cilindro(0.09, 0.09, 0.12, 14), latao, { pai: r, rot: [Math.PI / 2, 0, 0] });
    malha(new THREE.TorusGeometry(R + 0.09, 0.05, 8, 24, Math.PI * 0.75), preto, { pai: g, pos: [x, R, s * 0.8], rot: [0, 0, Math.PI * 0.12] });
  }
  return { raiz: g, corpo, rodar(d) { rodas.forEach((r) => { r.rotation.z = -d / 0.5; }); },
    animar(t, motor = 1) { corpo.position.y = Math.sin(t * 31) * 0.012 * motor + Math.abs(Math.sin(t * 7)) * 0.035 * motor; corpo.rotation.z = Math.sin(t * 9) * 0.008 * motor; } };
}

export function criarPoco() {
  const g = new THREE.Group(), pedra = [mat(0xa59a8c, { facetado: true }), mat(0x8f8477, { facetado: true })], madeira = mat(0x7b5230), r = rng(4);
  for (let k = 0; k < 4; k++) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + k * 0.22; malha(new RoundedBoxGeometry(0.46, 0.24, 0.26, 2, 0.06), pedra[(i + k) % 2], { pai: g, pos: [Math.cos(a) * 0.95, 0.13 + k * 0.245, Math.sin(a) * 0.95], rot: [0, -a + Math.PI / 2 + (r() - 0.5) * 0.1, 0] }); }
  malha(cilindro(0.85, 0.85, 0.05, 28), mat(0x2f6f9c, { rug: 0.08, metal: 0.3, rim: 0.8 }), { pai: g, pos: [0, 0.8, 0] });
  for (const s of [-1, 1]) malha(new THREE.BoxGeometry(0.14, 2.1, 0.14), madeira, { pai: g, pos: [s * 1.06, 1.45, 0] });
  const t = new THREE.Shape(); t.moveTo(-1.45, 0); t.lineTo(0, 0.7); t.lineTo(1.45, 0); t.closePath(); const gt = new THREE.ExtrudeGeometry(t, { depth: 1.3, bevelEnabled: false }); gt.translate(0, 0, -0.65);
  malha(gt, mat(0xa8432f, { facetado: true }), { pai: g, pos: [0, 2.45, 0] });
  malha(cilindro(0.07, 0.07, 2.1, 10), madeira, { pai: g, pos: [0, 2.0, 0], rot: [0, 0, Math.PI / 2] });
  malha(cilindro(0.012, 0.012, 0.75, 6), mat(0xcbb489), { pai: g, pos: [0.15, 1.62, 0] });
  malha(cilindro(0.2, 0.16, 0.3, 14), madeira, { pai: g, pos: [0.15, 1.15, 0] });
  return g;
}

/** emu: corpo de penas, pescoço comprido e pernas que correm. animar(t, {correr: distância, susto, olhar}) */
export function criarEmu(o = {}) {
  const raiz = new THREE.Group(), r = rng(o.semente ?? 1);
  const pena = mat(0x6d5542, { facetado: true, rim: 0.45, corRim: 0xffe2bd }), pena2 = mat(0x8a7058, { facetado: true, rim: 0.4 }), pescoco = mat(0x46566b, { rim: 0.5 }), pata = mat(0x8b7a62, { rug: 0.5 }), bico = mat(0x2b2420, { rug: 0.4 });
  const corpo = grupo(raiz, [0, 1.38, 0]);
  malha(new THREE.IcosahedronGeometry(0.55, 2), pena, { pai: corpo, esc: [0.82, 0.86, 1.2] });
  const tufo = new THREE.ConeGeometry(0.13, 0.46, 5);
  for (let i = 0; i < 38; i++) { const a = r() * 6.283, h = r() * 1.9 - 0.7; const v = V3(Math.cos(a) * Math.cos(h) * 0.42, Math.sin(h) * 0.42, Math.sin(a) * Math.cos(h) * 0.62);
    if (v.z > 0.4 && v.y > 0) continue;
    malha(tufo, i % 3 ? pena : pena2, { pai: corpo, pos: [v.x, v.y, v.z], rot: [-1.9 + r() * 0.4, 0, (r() - 0.5) * 0.7], esc: [1, 1, 0.5], sombra: false }); }
  const pesc = grupo(corpo, [0, 0.2, 0.5]);
  const seg1 = grupo(pesc); malha(cilindro(0.09, 0.15, 0.55, 12), pescoco, { pai: seg1, pos: [0, 0.27, 0] });
  const seg2 = grupo(seg1, [0, 0.52, 0]); malha(cilindro(0.075, 0.092, 0.48, 12), pescoco, { pai: seg2, pos: [0, 0.23, 0] });
  const cab = grupo(seg2, [0, 0.47, 0]);
  malha(esfera(0.15, 20, 14), pescoco, { pai: cab, esc: [0.95, 0.92, 1.1] });
  malha(new THREE.ConeGeometry(0.072, 0.27, 10), bico, { pai: cab, pos: [0, -0.03, 0.24], rot: [Math.PI / 2 + 0.08, 0, 0], esc: [1.15, 1, 0.75] });
  const olhos = [-1, 1].map((s) => { const e = grupo(cab, [s * 0.11, 0.045, 0.08]); malha(esfera(0.062, 14, 10), mat(0xf2a83a, { emissivo: 0x502a00 }), { pai: e }); malha(esfera(0.033, 10, 8), mat(0x0c0808, { rug: 0.1 }), { pai: e, pos: [s * 0.038, 0, 0.028] }); return e; });
  for (let i = 0; i < 5; i++) malha(capsula(0.008, 0.1, 5), bico, { pai: cab, pos: [(i - 2) * 0.035, 0.16, -0.02], rot: [-0.5, 0, (i - 2) * -0.25], sombra: false });
  const pernas = [-1, 1].map((s) => { const q = grupo(corpo, [s * 0.22, -0.32, -0.02]); malha(cilindro(0.09, 0.055, 0.52, 10), pena2, { pai: q, pos: [0, -0.24, 0] });
    const j = grupo(q, [0, -0.5, 0]); malha(cilindro(0.045, 0.036, 0.54, 8), pata, { pai: j, pos: [0, -0.26, 0] });
    const p = grupo(j, [0, -0.54, 0]); for (const d of [-1, 0, 1]) malha(capsula(0.026, 0.19, 6), pata, { pai: p, pos: [d * 0.075, 0, 0.09], rot: [Math.PI / 2, 0, -d * 0.45] }); return { q, j, p }; });
  function animar(t, e = {}) {
    const correndo = e.correr != null, f = correndo ? (e.correr / 2.1) * Math.PI * 2 : 0, susto = e.susto ?? 0, fase = e.fase ?? 0;
    pernas.forEach((L, i) => { const a = f + i * Math.PI, s = Math.sin(a), c = Math.cos(a);
      L.q.rotation.x = correndo ? -0.85 * s : Math.sin(t * 1.3 + i * 2 + fase) * 0.04 - 0.12;
      L.j.rotation.x = correndo ? 0.15 + 1.15 * Math.max(0, c) : 0.22; L.p.rotation.x = -(L.q.rotation.x + L.j.rotation.x); });
    corpo.position.y = 1.38 + (correndo ? Math.abs(Math.cos(f)) * 0.12 : Math.sin(t * 2 + fase) * 0.012);
    corpo.rotation.x = correndo ? 0.14 : 0;
    seg1.rotation.x = correndo ? 0.55 + Math.sin(f * 2) * 0.06 : 0.12 + Math.sin(t * 0.9 + fase) * 0.1 - susto * 0.12 + (e.comer ?? 0) * 1.7;
    seg2.rotation.x = correndo ? -0.3 : -0.1 - Math.sin(t * 0.9 + fase) * 0.08 + (e.comer ?? 0) * 0.6;
    cab.rotation.set(-(seg1.rotation.x + seg2.rotation.x) * 0.9 + 0.05, e.olhar ?? Math.sin(t * 0.7 + fase) * 0.25, Math.sin(t * 1.9 + fase) * 0.05);
    olhos.forEach((o2) => o2.scale.setScalar(1 + susto * 0.45));
  }
  animar(0);
  return { raiz, corpo, cabeca: cab, animar, tipo: "emu" };
}

/** metralhadora de tripé (genérica, de época). atirar(t, ligado) acende o clarão da boca */
export function criarMetralhadora() {
  const g = new THREE.Group(), aco = mat(0x3d424c, { metal: 0.75, rug: 0.35 }), madeira = mat(0x6e4526);
  for (const [x, z] of [[0, 0.55], [-0.45, -0.35], [0.45, -0.35]]) { const v = V3(x, -0.78, z), c = malha(cilindro(0.035, 0.045, v.length(), 8), aco, { pai: g, pos: [x / 2, 0.39, z / 2] }); c.quaternion.setFromUnitVectors(V3(0, -1, 0), v.normalize()); }
  const arma = grupo(g, [0, 0.85, 0]);
  malha(new RoundedBoxGeometry(0.17, 0.2, 0.62, 3, 0.04), aco, { pai: arma });
  malha(cilindro(0.082, 0.082, 0.75, 16), aco, { pai: arma, pos: [0, 0.02, 0.66], rot: [Math.PI / 2, 0, 0] });
  malha(cilindro(0.035, 0.035, 0.2, 10), aco, { pai: arma, pos: [0, 0.02, 1.13], rot: [Math.PI / 2, 0, 0] });
  malha(cilindro(0.2, 0.2, 0.07, 24), aco, { pai: arma, pos: [0, 0.16, 0.05] });
  malha(new RoundedBoxGeometry(0.1, 0.16, 0.42, 3, 0.04), madeira, { pai: arma, pos: [0, -0.04, -0.5] });
  const fogo = grupo(arma, [0, 0.02, 1.3]), mf = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.4, 0.4), transparent: true, depthWrite: false });
  for (let i = 0; i < 3; i++) malha(new THREE.ConeGeometry(0.11 - i * 0.02, 0.42 + i * 0.1, 7), mf, { pai: fogo, pos: [0, 0, 0.12], rot: [Math.PI / 2, i * 1.1, 0], sombra: false, recebe: false });
  const luz = new THREE.PointLight(0xffb347, 0, 8, 2); fogo.add(luz);
  fogo.visible = false;
  return { raiz: g, arma, atirar(t, on) { const k = on && (t * 13) % 1 < 0.55; fogo.visible = k; luz.intensity = k ? 14 : 0; fogo.rotation.z = t * 47; arma.position.z = k ? -0.04 : 0; } };
}
