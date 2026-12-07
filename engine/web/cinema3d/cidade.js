// Motor 3D — cidade: quarteirões com janelas, torre de 59 andares sobre quatro pernas (no meio das faces) com topo
// inclinado, contraventamentos em V, igreja sob o canto, chuva, raio e faíscas de solda. Genérico, sem marcas.
import { THREE, V3, mat, malha, esfera, cilindro, grupo, texturaCanvas, rng, clamp, lerp } from "./base.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

function texJanelas(base, janela, acesa, pAcesa, semente) {
  const r = rng(semente);
  const t = texturaCanvas(256, 512, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let y = 6; y < h; y += 20) for (let x = 6; x < w; x += 21) { g.fillStyle = r() < pAcesa ? acesa : janela; g.fillRect(x, y, 13, 12); } }).t;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

export function criarCidade(cena, o = {}) {
  const noite = !!o.noite, r = rng(o.semente ?? 10);
  const bases = ["#b9a08a", "#8e99a8", "#a8765d", "#c9c2b4", "#6f7d8e"];
  const mats = bases.map((b, i) => { const t = texJanelas(b, noite ? "#1b2233" : "#3d5470", "#ffd98a", noite ? 0.28 : 0.04, i + 3);
    const luzes = texJanelas("#000000", "#000000", "#ffd98a", 0.25, i + 31);            // janelas acesas (ligadas à noite pela cena)
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, emissive: 0xffffff, emissiveMap: luzes, emissiveIntensity: noite ? 0.6 : 0 }); });
  const topo = mat(0x4b4f57);
  const g = grupo(cena);
  g.userData.luzes = (v) => mats.forEach((m) => { m.emissiveIntensity = v; });
  for (let ix = -9; ix <= 9; ix++) for (let iz = -11; iz <= 7; iz++) {
    const x = ix * 15 + (r() - 0.5) * 3, z = iz * 15 + (r() - 0.5) * 3;
    if (Math.abs(x) < 19 && z > -17 && z < 70) continue;               // praça da torre e corredor da câmera
    const w = 7 + r() * 5, d = 7 + r() * 5, h = 7 + Math.pow(r(), 2) * (z < -30 ? 40 : 22);
    const geo = new THREE.BoxGeometry(w, h, d), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 9, uv.getY(i) * h / 18);
    const m = mats[Math.floor(r() * mats.length)];
    malha(geo, [m, m, topo, topo, m, m], { pai: g, pos: [x, h / 2, z] });
    if (r() < 0.4) malha(cilindro(0.9, 0.9, 1.6, 10), mat(0x7b5a3c), { pai: g, pos: [x + w * 0.2, h + 1.2, z] });
  }
  malha(new THREE.PlaneGeometry(500, 500), mat(noite ? 0x15171d : 0x3a3d44, { rug: 0.55, rim: 0 }), { pai: g, rot: [-Math.PI / 2, 0, 0], sombra: false });
  for (let i = -12; i <= 12; i++) { malha(new THREE.PlaneGeometry(0.25, 300), mat(0xe8c94a, { rim: 0 }), { pai: g, pos: [i * 15 + 7.5, 0.02, 0], rot: [-Math.PI / 2, 0, 0], sombra: false });
    malha(new THREE.PlaneGeometry(300, 0.2), mat(0xd9d9d9, { rim: 0 }), { pai: g, pos: [0, 0.025, i * 15 + 7.5], rot: [-Math.PI / 2, 0, 0], sombra: false }); }
  return g;
}

/** torre: largura L, pernas de altura P, corpo de altura H e topo inclinado. devolve {raiz, esqueleto(v), juntas[]} */
export function criarTorre(o = {}) {
  const L = o.larg ?? 12, P = o.pernas ?? 10, H = o.alt ?? 36, noite = !!o.noite;
  const raiz = new THREE.Group();
  const faixas = texturaCanvas(256, 512, (g, w, h) => { for (let y = 0; y < h; y += 14) { g.fillStyle = "#dfe6ee"; g.fillRect(0, y, w, 7); g.fillStyle = "#33506e"; g.fillRect(0, y + 7, w, 7);
      if (noite) for (let x = 0; x < w; x += 16) if (Math.random() < 0) g.fillRect(x, y, 1, 1); } }).t;
  const luzes = noite ? (() => { const r = rng(7); return texturaCanvas(256, 512, (g, w, h) => { g.fillStyle = "#000"; g.fillRect(0, 0, w, h); for (let y = 7; y < h; y += 14) for (let x = 2; x < w; x += 16) if (r() < 0.13) { g.fillStyle = "#ffd98a"; g.fillRect(x, y, 12, 6); } }).t; })() : null;
  const casca = new THREE.MeshStandardMaterial({ map: faixas, roughness: 0.5, metalness: 0.12, transparent: true, emissive: noite ? 0xffffff : 0x000000, emissiveMap: luzes, emissiveIntensity: noite ? 0.9 : 0 });
  const aluminio = mat(0xb9c4d2, { metal: 0.25, rug: 0.45, rim: 0.35 });
  const corpo = grupo(raiz);
  malha(new THREE.BoxGeometry(L, H, L), casca, { pai: corpo, pos: [0, P + H / 2, 0] });
  const cunha = new THREE.Shape(); cunha.moveTo(-L / 2, 0); cunha.lineTo(L / 2, 0); cunha.lineTo(-L / 2, L * 0.72); cunha.closePath();
  const gc = new THREE.ExtrudeGeometry(cunha, { depth: L, bevelEnabled: false }); gc.translate(0, 0, -L / 2);
  malha(gc, aluminio, { pai: corpo, pos: [0, P + H, 0], rot: [0, Math.PI / 2, 0] });
  for (const [x, z] of [[0, L / 2 - 1.1], [0, -L / 2 + 1.1], [L / 2 - 1.1, 0], [-L / 2 + 1.1, 0]]) malha(new THREE.BoxGeometry(2.1, P + 0.4, 2.1), aluminio, { pai: raiz, pos: [x, P / 2, z] });
  malha(new THREE.BoxGeometry(3.2, P + 0.2, 3.2), mat(0x59616d, { metal: 0.3, rug: 0.5 }), { pai: raiz, pos: [0, P / 2, 0] });
  // esqueleto em V dentro das faces (aparece quando a casca fica transparente)
  const aco = mat(0xd8642a, { metal: 0.5, rug: 0.35, emissivo: 0x5a1c00 }), juntas = [];
  const barra = (a, b, pai) => { const v = b.clone().sub(a), m = malha(new THREE.BoxGeometry(0.34, v.length(), 0.34), aco, { pai }); m.position.copy(a).addScaledVector(v, 0.5); m.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); return m; };
  const esq = grupo(raiz);
  for (let face = 0; face < 4; face++) {
    const f = grupo(esq); f.rotation.y = face * Math.PI / 2; const z = L / 2 - 0.15, andar = H / 5;
    barra(V3(0, P, z), V3(0, P + H, z), f);
    for (let k = 0; k < 5; k++) { const y0 = P + k * andar, y1 = y0 + andar;
      for (const s of [-1, 1]) barra(V3(s * L / 2, y1, z), V3(0, y0, z), f);
      barra(V3(-L / 2, y1, z), V3(L / 2, y1, z), f);
      for (const p of [V3(0, y0, z), V3(-L / 2, y1, z), V3(L / 2, y1, z)]) { const j = malha(esfera(0.34, 12, 10), mat(0x3a3f48, { metal: 0.8, rug: 0.3 }), { pai: f, pos: [p.x, p.y, p.z] }); if (face === 0) juntas.push(j); } }
  }
  esq.visible = false;
  return { raiz, corpo, esqueleto(v) { esq.visible = v > 0.01; casca.opacity = 1 - 0.78 * clamp(v); casca.depthWrite = v < 0.01; }, juntas, L, P, H };
}

export function criarIgreja() {
  const g = new THREE.Group(), pedra = mat(0xb98a6a), telha = mat(0x5a3a34, { facetado: true });
  malha(new THREE.BoxGeometry(4.2, 3, 4.6), pedra, { pai: g, pos: [0, 1.5, 0] });
  const t = new THREE.Shape(); t.moveTo(-2.4, 0); t.lineTo(0, 1.9); t.lineTo(2.4, 0); t.closePath(); const gt = new THREE.ExtrudeGeometry(t, { depth: 4.9, bevelEnabled: false }); gt.translate(0, 0, -2.45);
  malha(gt, telha, { pai: g, pos: [0, 3, 0] });
  for (const x of [-1.2, 0, 1.2]) malha(new THREE.BoxGeometry(0.55, 1.4, 0.1), mat(0x2c4468, { emissivo: 0xc98a2a, forcaEm: 0.5 }), { pai: g, pos: [x, 1.6, 2.33] });
  malha(new THREE.BoxGeometry(0.16, 1.1, 0.16), mat(0xe6d9b8), { pai: g, pos: [0, 5.4, 2.3] }); malha(new THREE.BoxGeometry(0.7, 0.16, 0.16), mat(0xe6d9b8), { pai: g, pos: [0, 5.6, 2.3] });
  return g;
}

export function criarChuva(cena, n = 2600, o = {}) {
  const r = rng(77), m = new THREE.InstancedMesh(new THREE.BoxGeometry(0.025, 1.1, 0.025), new THREE.MeshBasicMaterial({ color: 0xbcd0e8, transparent: true, opacity: 0.42, depthWrite: false }), n);
  m.frustumCulled = false; m.renderOrder = 5; cena.add(m);
  const it = Array.from({ length: n }, () => [(r() - 0.5) * (o.larg ?? 90), r() * 60, (r() - 0.5) * (o.prof ?? 90), 28 + r() * 18]), d = new THREE.Object3D();
  return (t, on = true) => { m.visible = on; if (!on) return; it.forEach(([x, y, z, v], i) => { const yy = ((y - t * v) % 60 + 60) % 60; d.position.set(x - yy * 0.28, yy, z); d.rotation.z = -0.27; d.updateMatrix(); m.setMatrixAt(i, d.matrix); }); m.instanceMatrix.needsUpdate = true; };
}

export function criarRaio(cena, de, ate, semente = 4) {
  const r = rng(semente), g = grupo(cena), mb = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.4, 7) });
  let ant = de.clone();
  for (let i = 1; i <= 11; i++) { const p = de.clone().lerp(ate, i / 11); if (i < 11) p.add(V3((r() - 0.5) * 5, (r() - 0.5) * 2, (r() - 0.5) * 3));
    const v = p.clone().sub(ant), s = malha(cilindro(0.12 * (1 - i / 14), 0.12 * (1 - (i - 1) / 14), v.length(), 6), mb, { pai: g, sombra: false, recebe: false }); s.position.copy(ant).addScaledVector(v, 0.5); s.quaternion.setFromUnitVectors(V3(0, 1, 0), v.normalize()); ant = p; }
  const luz = new THREE.PointLight(0xbfd4ff, 600, 90, 1.5); luz.position.copy(ate); g.add(luz);
  return g;
}
