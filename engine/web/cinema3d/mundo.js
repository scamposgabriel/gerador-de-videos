// Motor 3D — mundos e objetos reutilizáveis: céu, sol e sombras, mar com ondas, praia, nuvens, gaivotas, vegetação,
// carro anos 70, caixas de dinamite, detonador, baleia. Tudo construído por código (sem arte de terceiros).
import { THREE, mat, malha, esfera, capsula, cilindro, grupo, texturaCanvas, rng, ruido2, fbm, clamp, lerp, suave, V3 } from "./base.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// ------------------------------------------------------------ céu e luz
export function criarCeu(cena, o = {}) {
  const sol = V3(...(o.sol ?? [-0.55, 0.5, -0.35])).normalize();
  const u = { topo: { value: new THREE.Color(o.topo ?? 0x72b4ee) }, meio: { value: new THREE.Color(o.meio ?? 0xa9d8f5) },
    horiz: { value: new THREE.Color(o.horiz ?? 0xf7e3c4) }, sol: { value: sol }, brilho: { value: 1 }, poeira: { value: 0 } };
  const ceu = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: "varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `uniform vec3 topo, meio, horiz, sol; uniform float brilho, poeira; varying vec3 vP;
      void main(){ vec3 d = normalize(vP); float h = max(d.y, 0.0);
        vec3 c = mix(horiz, meio, smoothstep(0.0, 0.16, h)); c = mix(c, topo, smoothstep(0.12, 0.7, h));
        float s = max(dot(d, sol), 0.0); c += vec3(1.0, 0.82, 0.55) * (pow(s, 900.0) * 6.0 + pow(s, 28.0) * 0.35) * brilho;
        c = mix(c, vec3(0.78, 0.55, 0.38), poeira * (1.0 - h * 0.6));
        gl_FragColor = vec4(pow(c, vec3(2.2)), 1.0); }` }));
  cena.add(ceu);
  const hemi = new THREE.HemisphereLight(0xbfe0ff, 0xc79a6b, o.hemi ?? 1.25); cena.add(hemi);
  const luz = new THREE.DirectionalLight(0xfff0d4, o.forca ?? 2.5);
  luz.position.copy(sol).multiplyScalar(60); luz.castShadow = true;
  luz.shadow.mapSize.set(4096, 4096); const c = luz.shadow.camera; c.left = c.bottom = -34; c.right = c.top = 34; c.near = 5; c.far = 160;
  luz.shadow.bias = -0.0004; luz.shadow.normalBias = 0.035; luz.shadow.radius = 3;
  cena.add(luz, luz.target);
  const contra = new THREE.DirectionalLight(0x9fd0ff, 0.7); contra.position.set(18, 10, -25); cena.add(contra);
  cena.fog = new THREE.Fog(new THREE.Color(o.horiz ?? 0xf7e3c4), o.nevoaIni ?? 60, o.nevoaFim ?? 330);
  return { ceu, luz, hemi, contra, uniforms: u, sol,
    seguir(alvo) { luz.target.position.copy(alvo); luz.position.copy(alvo).addScaledVector(sol, 60); luz.target.updateMatrixWorld(); } };
}

export function criarNuvens(cena, n = 14, semente = 3) {
  const r = rng(semente), m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x8899aa, emissiveIntensity: 0.55, roughness: 1, fog: false });
  const base = new THREE.IcosahedronGeometry(1, 2), nuvens = [];
  for (let i = 0; i < n; i++) {
    const g = grupo(cena, [-200 + r() * 400, 30 + r() * 55, -190 - r() * 120 + (i % 3 === 0 ? 330 : 0)]);
    for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(base, m); const s = 4 + r() * 8 - Math.abs(k - 3); b.scale.set(s * 1.35, s * 0.75, s); b.position.set((k - 3) * 5.5 + r() * 3, r() * 3.5, r() * 5); g.add(b); }
    g.userData.x0 = g.position.x; nuvens.push(g);
  }
  const andar = (t) => nuvens.forEach((g, i) => { g.position.x = g.userData.x0 + t * (0.5 + (i % 4) * 0.18) % 400; });
  andar.visivel = (v) => nuvens.forEach((g) => (g.visible = v));
  return andar;
}

// ------------------------------------------------------------ praia e mar
export const NIVEL_MAR = -0.45;
export function alturaChao(x, z) {
  let h = fbm(x * 0.13, z * 0.13) * 0.22 * clamp((Math.hypot(x, z * 1.6) - 9) / 8);
  if (z < -9) h -= Math.pow((-9 - z) / 9, 1.4) * 0.9;
  if (z > 19) h += Math.pow(clamp((z - 19) / 14), 1.5) * (3.2 + fbm(x * 0.07, z * 0.07) * 2.6);
  const estrada = clamp(1 - Math.abs(z - 15) / 4) * clamp((x - 7) / 4);
  return h * (1 - estrada);
}

export function criarPraia(cena) {
  const geo = new THREE.PlaneGeometry(300, 150, 240, 150); geo.rotateX(-Math.PI / 2); geo.translate(0, 0, 30);
  const p = geo.attributes.position, cores = [], r = rng(11);
  const seco = new THREE.Color(0xe9c78d), molhado = new THREE.Color(0xa9855a), duna = new THREE.Color(0xd9b97c), verde = new THREE.Color(0x6f9a4a), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = alturaChao(x, z); p.setY(i, y);
    c.copy(seco).lerp(duna, clamp(0.5 + fbm(x * 0.09 + 4, z * 0.09) * 1.4));
    c.lerp(molhado, clamp((-z - 7) / 4)); c.lerp(verde, clamp((z - 24 + fbm(x * 0.2, z * 0.2) * 5) / 6));
    c.offsetHSL(0, 0, (r() - 0.5) * 0.025); cores.push(c.r, c.g, c.b);
  }
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cores, 3));
  const plano = geo.toNonIndexed(); plano.computeVertexNormals();
  const chao = malha(plano, mat(0xffffff, { vcores: true, facetado: true, rug: 0.95, rim: 0 }), { pai: cena, sombra: false });

  const gm = new THREE.PlaneGeometry(520, 300, 130, 90); gm.rotateX(-Math.PI / 2); gm.translate(0, 0, -162);
  const mm = mat(0x1f8fb4, { facetado: true, rug: 0.22, metal: 0.15, rim: 0.6, corRim: 0xd7f2ff });
  const mar = malha(gm, mm, { pai: cena, sombra: false, pos: [0, NIVEL_MAR, 0] });
  const mp = gm.attributes.position, mx = Float32Array.from({ length: mp.count }, (_, i) => mp.getX(i)), mz = Float32Array.from({ length: mp.count }, (_, i) => mp.getZ(i));

  const espumas = [0, 1, 2].map((k) => {
    const g = new THREE.PlaneGeometry(300, 0.55 - k * 0.12, 200, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x99aabb, transparent: true, depthWrite: false });
    const e = new THREE.Mesh(g, m); cena.add(e); const base = Float32Array.from(g.attributes.position.array); return { e, g, m, base, k };
  });

  // conchas, pedras e capim das dunas
  const pedra = mat(0x8c8378, { facetado: true }), concha = mat(0xf3e4d2, { facetado: true });
  const gp = new THREE.IcosahedronGeometry(1, 0);
  for (let i = 0; i < 220; i++) {
    const x = (r() - 0.5) * 90, z = -9 + r() * 30, s = i < 190 ? 0.03 + r() * 0.08 : 0.25 + r() * 0.6;
    if (Math.abs(x) < 11 && Math.abs(z) < 6) continue;
    if (i >= 190 && (Math.abs(x) < 18 || z > 8)) continue;
    malha(gp, r() < 0.5 && i < 190 ? concha : pedra, { pai: cena, pos: [x, alturaChao(x, z) + s * 0.35, z], esc: [s, s * 0.55, s * 0.85], rot: [0, r() * 6, 0] });
  }
  const folha = new THREE.ConeGeometry(0.05, 1, 4); folha.translate(0, 0.5, 0);
  const capim = new THREE.InstancedMesh(folha, mat(0x9bb25a, { rim: 0.2 }), 2600); capim.castShadow = true; cena.add(capim);
  const d = new THREE.Object3D(), tufos = [];
  for (let i = 0; i < 2600; i++) {
    if (i % 10 === 0) tufos.push([(r() - 0.5) * 150, 20 + r() * 38]);
    const [tx, tz] = tufos[tufos.length - 1], x = tx + (r() - 0.5) * 0.7, z = tz + (r() - 0.5) * 0.7;
    d.position.set(x, alturaChao(x, z) - 0.05, z); d.rotation.set((r() - 0.5) * 0.7, r() * 6, (r() - 0.5) * 0.7); d.scale.set(1, 0.5 + r() * 0.7, 1); d.updateMatrix(); capim.setMatrixAt(i, d.matrix);
  }
  const tronco = mat(0x9a7b5c, { facetado: true });
  for (const [x, z, a, s] of [[-15, -5, 0.4, 1], [17, -3, -0.7, 0.8], [-22, 9, 1.9, 1.2]]) {
    const g = grupo(cena, [x, alturaChao(x, z) + 0.25 * s, z]); g.rotation.y = a; g.scale.setScalar(s);
    malha(cilindro(0.28, 0.36, 4, 7), tronco, { pai: g, rot: [0, 0, Math.PI / 2] });
    malha(cilindro(0.08, 0.14, 1.3, 5), tronco, { pai: g, pos: [0.7, 0.4, 0], rot: [0.5, 0, -0.7] });
  }

  return {
    chao,
    animar(t) {
      for (let i = 0; i < mp.count; i++) { const x = mx[i], z = mz[i];
        const amp = clamp((-z - 14) / 10);
        mp.setY(i, (Math.sin(x * 0.21 + t * 1.3) * 0.22 + Math.sin(z * 0.37 + t * 1.9) * 0.28 + ruido2(x * 0.25 + t * 0.4, z * 0.25) * 0.3) * amp); }
      mp.needsUpdate = true;
      for (const { e, g, m, base, k } of espumas) {
        const fase = (t * 0.22 + k / 3) % 1, z0 = -13.2 + Math.sin(fase * Math.PI) * 2.6 - k * 0.2, pa = g.attributes.position;
        for (let i = 0; i < pa.count; i++) { const x = base[i * 3], zz = z0 + base[i * 3 + 2] + Math.sin(x * 0.35 + k * 2 + t) * 0.45 + ruido2(x * 0.5, k + t * 0.3) * 0.35;
          pa.setZ(i, zz); pa.setY(i, Math.max(alturaChao(x, zz), NIVEL_MAR) + 0.04 + k * 0.01); }
        pa.needsUpdate = true; m.opacity = 0.9 * Math.sin(fase * Math.PI);
      }
    },
  };
}

export function criarCabo(cena) {                                   // promontório distante com pinheiros e farol
  const r = rng(29), rocha = mat(0x5d6f68, { facetado: true, rim: 0.1 }), pinho = mat(0x2f5c44, { facetado: true, rim: 0.15 });
  const blocos = [[-95, -70, 34, 20], [-125, -40, 40, 28], [-70, -95, 24, 13], [-150, 10, 40, 30], [150, -60, 45, 22], [120, 40, 40, 26]];
  for (const [x, z, raio, h] of blocos) {
    const g = new THREE.ConeGeometry(raio, h, 11, 5); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 1 + ruido2(p.getX(i) * 0.13 + x, p.getZ(i) * 0.13) * 0.28; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    const ng = g.toNonIndexed(); ng.computeVertexNormals();
    malha(ng, rocha, { pai: cena, pos: [x, h / 2 - 1, z], sombra: false });
    for (let k = 0; k < 90; k++) { const a = r() * 6.28, d = r() * 0.8, px = x + Math.cos(a) * raio * d, pz = z + Math.sin(a) * raio * d, py = h * (1 - d) - 1.4, s = 1 + r() * 1.5;
      malha(new THREE.ConeGeometry(s * 0.8, s * 2.8, 6), pinho, { pai: cena, pos: [px, py + s, pz], sombra: false }); }
  }
  const farol = grupo(cena, [-93, 18, -68]);
  malha(cilindro(1.2, 1.8, 11, 12), mat(0xf4efe6), { pai: farol, pos: [0, 4, 0], sombra: false });
  malha(cilindro(1.5, 1.5, 1.8, 12), mat(0x333844, { emissivo: 0xffd98a, forcaEm: 0.5 }), { pai: farol, pos: [0, 10.4, 0], sombra: false });
  malha(new THREE.ConeGeometry(1.8, 1.8, 12), mat(0xc23b2e), { pai: farol, pos: [0, 12.2, 0], sombra: false });
}

export function criarGaivotas(cena, n = 7) {
  const r = rng(17), branco = mat(0xffffff, { rim: 0.2 }), cinza = mat(0x8f9aa8), laranja = mat(0xf2a01d);
  const aves = Array.from({ length: n }, (_, i) => {
    const g = grupo(cena);
    malha(capsula(0.17, 0.4, 8), branco, { pai: g, rot: [Math.PI / 2, 0, 0], sombra: false });
    malha(esfera(0.15, 12, 8), branco, { pai: g, pos: [0, 0.08, 0.38], sombra: false });
    malha(new THREE.ConeGeometry(0.05, 0.18, 6), laranja, { pai: g, pos: [0, 0.06, 0.58], rot: [Math.PI / 2, 0, 0], sombra: false });
    const asas = [1, -1].map((s) => { const a = grupo(g, [s * 0.12, 0.06, 0]); malha(new THREE.BoxGeometry(0.85, 0.03, 0.3), branco, { pai: a, pos: [s * 0.42, 0, 0], sombra: false });
      malha(new THREE.BoxGeometry(0.3, 0.032, 0.2), cinza, { pai: a, pos: [s * 0.95, 0, -0.03], sombra: false }); return a; });
    return { g, asas, raio: 9 + r() * 14, alt: 7 + r() * 6, vel: 0.28 + r() * 0.2, fase: r() * 6.28, cx: (r() - 0.5) * 10, cz: -6 + (r() - 0.5) * 8, i };
  });
  /** fuga: instante em que se assustam e vão embora */
  const voar = (t, fuga = Infinity) => aves.forEach((a) => {
    const f = a.fase + t * a.vel, k = Math.max(0, t - fuga - 0.15 - a.i * 0.07);
    const x = a.cx + Math.cos(f) * a.raio, z = a.cz + Math.sin(f) * a.raio * 0.6;
    a.g.position.set(x + Math.sign(x || 1) * k * k * 7, a.alt + Math.sin(t * 1.7 + a.i) * 0.6 + k * 4.5, z - k * k * 5);
    a.g.rotation.set(0, Math.atan2(-Math.sin(f), Math.cos(f) * 0.6), -0.25);
    const bate = Math.sin(t * (k > 0 ? 24 : 7) + a.i * 2) * (k > 0 ? 0.85 : 0.45);
    a.asas[0].rotation.z = bate; a.asas[1].rotation.z = -bate; a.g.visible = k < 3.5;
  });
  voar.aves = aves;
  return voar;
}

// ------------------------------------------------------------ baleia (cachalote encalhado)
export function criarBaleia(L = 17) {
  const g = new THREE.Group();
  const NU = 90, NV = 56, pos = [], cor = [], idx = [];
  const perfil = (u) => {                                          // raio relativo ao longo do corpo (0 = focinho)
    if (u < 0.09) return Math.pow(Math.sin((u / 0.09) * Math.PI / 2), 0.38);
    if (u < 0.4) return 1 + 0.05 * Math.sin((u - 0.09) * 9);
    return lerp(1.02, 0.12, suave(clamp((u - 0.4) / 0.55)));
  };
  const dorso = new THREE.Color(0x4a5d75), flanco = new THREE.Color(0x687c93), barriga = new THREE.Color(0xc9c3bd), c = new THREE.Color();
  for (let i = 0; i <= NU; i++) {
    const u = i / NU, r = perfil(u), x = (u - 0.5) * L, quad = lerp(3.6, 2.0, suave(clamp((u - 0.2) / 0.35)));
    for (let j = 0; j <= NV; j++) {
      const a = (j / NV) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const se = (v) => Math.sign(v) * Math.pow(Math.abs(v), 2 / quad);
      let y = se(sa) * 1.72 * r, z = se(ca) * 1.78 * r;
      if (u > 0.09 && u < 0.5) { const ruga = Math.sin(u * 150 + ruido2(u * 20, a * 3) * 3) * 0.012 * r; y += sa * ruga; z += ca * ruga; }
      y += 1.55 * Math.max(r, 0.2) * (u > 0.55 ? lerp(1, 0.55, clamp((u - 0.55) / 0.4)) : 1);
      if (y < 0.55) { z *= 1 + (0.55 - y) * 0.09; y = 0.55 + (y - 0.55) * 0.25; }          // barriga achatada na areia
      pos.push(x, y - 0.28, z);
      c.copy(flanco).lerp(dorso, clamp(sa * 1.6)).lerp(barriga, clamp((-sa - 0.45) * 2.6));
      c.offsetHSL(0, 0, ruido2(u * 38, a * 9) * 0.028);
      cor.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cor, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const pele = mat(0xffffff, { vcores: true, rug: 0.42, rim: 0.5, corRim: 0xcfeaff, lados: THREE.DoubleSide });
  const corpo = malha(geo, pele, { pai: g });
  const escura = mat(0x42536a, { rug: 0.45, rim: 0.45 });
  // cauda
  const forma = new THREE.Shape(); forma.moveTo(0, 0.25); forma.quadraticCurveTo(1.3, 0.9, 2.3, 2.9); forma.quadraticCurveTo(2.0, 0.9, 1.55, 0);
  forma.quadraticCurveTo(2.0, -0.9, 2.3, -2.9); forma.quadraticCurveTo(1.3, -0.9, 0, -0.25); forma.closePath();
  const gc = new THREE.ExtrudeGeometry(forma, { depth: 0.14, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.09, bevelSegments: 3, curveSegments: 20 });
  gc.rotateX(-Math.PI / 2);
  const cauda = grupo(g, [L * 0.455, 0.12, 0]); malha(gc, escura, { pai: cauda });
  for (const s of [-1, 1]) malha(esfera(1, 20, 14), escura, { pai: g, pos: [-L * 0.13, 0.2, s * 1.95], rot: [s * 0.35, -s * 0.6, 0], esc: [1.05, 0.14, 0.52] });
  // olho fechado em X e boca (nos dois lados)
  const preto = mat(0x10141d, { rug: 0.3, rim: 0 });
  for (const s of [-1, 1]) {
    const olho = grupo(g, [-L * 0.265, 2.3, s * 1.87]); olho.scale.setScalar(1.5); olho.rotation.x = -s * 0.28; malha(esfera(0.3, 20, 14), mat(0xd9d2cc, { rug: 0.3 }), { pai: olho, pos: [0, 0, -s * 0.02], esc: [1, 0.85, 0.2], sombra: false });
    for (const a of [0.78, -0.78]) malha(capsula(0.05, 0.4, 8), preto, { pai: olho, rot: [0, 0, a], sombra: false });
    const curva = new THREE.CatmullRomCurve3([V3(-L * 0.455, 0.62, s * 1.22), V3(-L * 0.38, 0.52, s * 1.78), V3(-L * 0.27, 0.62, s * 1.86), V3(-L * 0.225, 0.85, s * 1.86)]);
    malha(new THREE.TubeGeometry(curva, 30, 0.055, 8), preto, { pai: g, sombra: false });
  }
  const lingua = malha(capsula(0.2, 0.8, 10), mat(0xe56b7f, { rug: 0.35 }), { pai: g, pos: [-L * 0.43, 0.22, 1.55], rot: [0, 0, Math.PI / 2 - 0.12], esc: [1, 1, 0.6] });
  return { raiz: g, corpo, cauda, lingua, comprimento: L,
    animar(t, o = {}) { const k = 1 + Math.sin(t * 1.4) * 0.006 + (o.incha ?? 0); g.scale.set(1, k, k); cauda.rotation.z = Math.max(0, Math.sin(t * 0.8)) * 0.02; } };
}

// ------------------------------------------------------------ objetos
export function criarCaixaDinamite() {
  const g = new THREE.Group();
  const tex = texturaCanvas(512, 320, (x, w, h) => {
    x.fillStyle = "#b9834a"; x.fillRect(0, 0, w, h);
    x.strokeStyle = "#8a5c2e"; x.lineWidth = 6; for (let y = 0; y <= h; y += 80) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
    x.lineWidth = 26; x.strokeRect(13, 13, w - 26, h - 26);
    x.fillStyle = "#a3150f"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 92px Padrao, Arial Black, Arial"; x.fillText("DYNAMITE", w / 2, h * 0.43, w - 60);
    x.font = "900 54px Padrao, Arial"; x.fillText("⚠ DANGER ⚠", w / 2, h * 0.73);
  }).t;
  const lado = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 });
  malha(new THREE.BoxGeometry(1.3, 0.82, 0.9), [lado, lado, mat(0xa87440), mat(0x6d4824), lado, lado], { pai: g, pos: [0, 0.41, 0] });
  const verm = mat(0xd8271c, { rug: 0.55 }), fita = mat(0x222222);
  for (let i = 0; i < 6; i++) malha(cilindro(0.07, 0.07, 0.8, 10), verm, { pai: g, pos: [-0.38 + i * 0.152, 0.89 + (i % 2) * 0.015, 0], rot: [Math.PI / 2, 0, 0] });
  for (const z of [-0.2, 0.2]) malha(new THREE.BoxGeometry(0.98, 0.05, 0.09), fita, { pai: g, pos: [0, 0.97, z] });
  return g;
}

export function criarDetonador() {
  const g = new THREE.Group();
  malha(new RoundedBoxGeometry(0.85, 0.7, 0.65, 3, 0.07), mat(0x8e5a2f, { rug: 0.6 }), { pai: g, pos: [0, 0.35, 0] });
  for (const y of [0.12, 0.58]) malha(new RoundedBoxGeometry(0.9, 0.09, 0.7, 2, 0.03), mat(0x2b2b30, { metal: 0.7, rug: 0.35 }), { pai: g, pos: [0, y, 0] });
  const haste = grupo(g, [0, 0.7, 0]);
  malha(cilindro(0.045, 0.045, 0.75, 10), mat(0xd9dde4, { metal: 0.8, rug: 0.25 }), { pai: haste, pos: [0, 0.2, 0] });
  malha(capsula(0.08, 0.68, 12), mat(0xd8271c, { rug: 0.35 }), { pai: haste, pos: [0, 0.6, 0], rot: [0, 0, Math.PI / 2] });
  for (const s of [-1, 1]) malha(esfera(0.06), mat(0xf2c230, { metal: 0.6, rug: 0.3 }), { pai: g, pos: [s * 0.26, 0.74, 0.18] });
  return { raiz: g, empurrar(u) { haste.position.y = 0.7 - 0.34 * clamp(u); } };
}

export function criarCarro(cor = 0x2f9e8f) {
  const g = new THREE.Group(), lataria = grupo(g), teto = grupo(g);
  const pintura = mat(cor, { rug: 0.22, metal: 0.35, rim: 0.7, corRim: 0xffffff }), cromo = mat(0xe8ebef, { metal: 0.95, rug: 0.15 }),
    vidro = mat(0x1c3550, { rug: 0.05, metal: 0.5, rim: 0.9, corRim: 0xcfe9ff }), borracha = mat(0x151518, { rug: 0.9, rim: 0.1 }), creme = mat(0xf2ead8, { rug: 0.4 });
  malha(new RoundedBoxGeometry(5.0, 0.72, 2.1, 4, 0.2), pintura, { pai: lataria, pos: [0, 0.78, 0] });
  const cab = new THREE.Shape(); cab.moveTo(-1.35, 0); cab.lineTo(-0.8, 0.82); cab.lineTo(0.75, 0.82); cab.lineTo(1.35, 0); cab.closePath();
  const gv = new THREE.ExtrudeGeometry(cab, { depth: 1.78, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 2 }); gv.translate(0, 0, -0.89);
  malha(gv, vidro, { pai: teto, pos: [0.15, 1.12, 0] });
  malha(new RoundedBoxGeometry(1.75, 0.13, 1.95, 3, 0.06), creme, { pai: teto, pos: [0.12, 1.99, 0] });
  for (const x of [-0.55, 0.18, 0.88]) for (const s of [-1, 1]) malha(new THREE.BoxGeometry(0.09, 0.86, 0.06), pintura, { pai: teto, pos: [x, 1.55, s * 0.93] });
  malha(new RoundedBoxGeometry(0.16, 0.2, 2.2, 2, 0.06), cromo, { pai: lataria, pos: [2.52, 0.6, 0] });
  malha(new RoundedBoxGeometry(0.16, 0.2, 2.2, 2, 0.06), cromo, { pai: lataria, pos: [-2.52, 0.6, 0] });
  malha(new THREE.BoxGeometry(5.02, 0.07, 2.13), cromo, { pai: lataria, pos: [0, 0.82, 0] });
  for (const s of [-1, 1]) { malha(esfera(0.15, 16, 10), mat(0xfff6c8, { emissivo: 0xfff0b0, forcaEm: 0.6 }), { pai: lataria, pos: [-2.48, 0.9, s * 0.7], esc: [0.5, 1, 1] });
    malha(new THREE.BoxGeometry(0.08, 0.18, 0.45), mat(0xc2281f, { emissivo: 0x551008 }), { pai: lataria, pos: [2.51, 0.9, s * 0.68] }); }
  const rodas = [];
  for (const x of [-1.6, 1.6]) for (const s of [-1, 1]) { const r = grupo(g, [x, 0.48, s * 0.98]);
    malha(cilindro(0.48, 0.48, 0.34, 24), borracha, { pai: r, rot: [Math.PI / 2, 0, 0] }); malha(cilindro(0.26, 0.26, 0.36, 20), cromo, { pai: r, rot: [Math.PI / 2, 0, 0] }); rodas.push(r); }
  return { raiz: g,
    /** u = 0 inteiro .. 1 esmagado (com tremida de mola) */
    esmagar(u) {
      const k = clamp(u);
      teto.scale.set(1 + k * 0.12, 1 - k * 0.72, 1 + k * 0.08); teto.position.y = k * 0.6; teto.rotation.z = k * 0.09;
      lataria.scale.y = 1 - k * 0.16; lataria.position.y = -k * 0.04; lataria.rotation.z = -k * 0.025;
      rodas.forEach((r, i) => { r.rotation.x = (i % 2 ? 1 : -1) * k * 0.22; r.position.z = (i % 2 ? 0.98 : -0.98) * (1 + k * 0.12); });
    } };
}

export function criarPlaca(texto, cor = "#f2c230") {
  const g = new THREE.Group();
  const tex = texturaCanvas(512, 288, (x, w, h) => {
    x.fillStyle = cor; x.fillRect(0, 0, w, h); x.strokeStyle = "#1b1522"; x.lineWidth = 18; x.strokeRect(9, 9, w - 18, h - 18);
    x.fillStyle = "#1b1522"; x.textAlign = "center"; x.textBaseline = "middle";
    const linhas = texto.split("\n"), fs = Math.min(110, 240 / linhas.length);
    x.font = `900 ${fs}px Padrao, Arial Black, Arial`; linhas.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (linhas.length - 1) / 2) * fs * 1.05, w - 50));
  }).t;
  const f = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }), m = mat(0x7a5532);
  malha(new THREE.BoxGeometry(2.2, 1.24, 0.12), [m, m, m, m, f, m], { pai: g, pos: [0, 2.0, 0] });
  malha(cilindro(0.08, 0.09, 1.6, 8), m, { pai: g, pos: [0, 0.75, -0.06] });
  return g;
}
export { mergeGeometries };
