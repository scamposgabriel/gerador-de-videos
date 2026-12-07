// Motor 3D — bichos de fazenda: vaca (e zebra) com listras pintáveis, e moscas.
import { THREE, V3, mat, malha, esfera, capsula, cilindro, grupo, texturaCanvas, rng, clamp, lerp } from "./base.js";
import { sombraContato } from "./atores.js";

/** vaca. o.cor = pelagem, o.listra = cor das listras. pintar(0..1) revela as listras da cabeça para a cauda */
export function criarVaca(o = {}) {
  const corBase = o.cor ?? "#26222a", corListra = o.listra ?? "#f4f1ea", r = rng(o.semente ?? 3);
  const tex = texturaCanvas(256, 1024);
  let ultimo = -1;
  const pintar = (v) => {
    const q = Math.round(clamp(v) * 60); if (q === ultimo) return; ultimo = q;
    const g = tex.g; g.fillStyle = corBase; g.fillRect(0, 0, 256, 1024);
    const s = rng(21), n = 9;
    for (let i = 0; i < n; i++) { const k = clamp(v * n - i); if (k <= 0) continue; const y = 50 + i * 112 + s() * 18;
      g.fillStyle = corListra; g.beginPath(); g.moveTo(0, y);
      for (let x = 0; x <= 256 * k; x += 16) g.lineTo(x, y + Math.sin(x * 0.045 + i * 2) * 11);
      for (let x = Math.floor(256 * k / 16) * 16; x >= 0; x -= 16) g.lineTo(x, y + 46 + Math.sin(x * 0.045 + i * 2 + 1) * 11);
      g.closePath(); g.fill(); }
    tex.t.needsUpdate = true;
  };
  pintar(o.pintada ? 1 : 0);
  const pele = mat(0xffffff, { rug: 0.72, rim: 0.4, corRim: 0xffe9c8 }); pele.map = tex.t;
  const lisa = mat(new THREE.Color(corBase), { rug: 0.72, rim: 0.4, corRim: 0xffe9c8 }), focinho = mat(o.focinho ?? 0xd99a94, { rug: 0.5 }),
    casco = mat(0x2b221c, { rug: 0.4 }), chifre = mat(0xe8dcc0, { rug: 0.45 }), branco = mat(0xffffff, { emissivo: 0x222222 }), preto = mat(0x100c10, { rug: 0.1 }), rosa = mat(0xe8a39c);
  const raiz = new THREE.Group(), corpo = grupo(raiz, [0, 1.35, 0]);
  const tronco = malha(new THREE.CapsuleGeometry(0.72, 1.25, 12, 40), pele, { pai: corpo, rot: [0, 0, -Math.PI / 2], esc: [1, 1, 0.9] });
  tronco.geometry.attributes.uv.needsUpdate = true;
  const pescoco = grupo(corpo, [1.12, 0.28, 0]);
  malha(new THREE.CapsuleGeometry(0.34, 0.45, 8, 24), pele, { pai: pescoco, pos: [0.18, 0.2, 0], rot: [0, 0, -0.85] });
  const cabeca = grupo(pescoco, [0.5, 0.52, 0]);
  const frente = grupo(cabeca); frente.rotation.y = Math.PI / 2;          // o rosto olha para +x do corpo
  malha(esfera(0.43, 36, 26), lisa, { pai: frente, esc: [0.98, 1.05, 0.92] });
  malha(esfera(0.3, 30, 22), focinho, { pai: frente, pos: [0, -0.22, 0.3], esc: [1.08, 0.78, 0.9] });
  for (const s of [-1, 1]) { malha(esfera(0.045, 12, 10), preto, { pai: frente, pos: [s * 0.11, -0.2, 0.55], esc: [1, 0.75, 0.5] }); }
  const boca = malha(new THREE.TorusGeometry(0.11, 0.018, 8, 20, Math.PI), preto, { pai: frente, pos: [0, -0.33, 0.52], rot: [0.2, 0, Math.PI] });
  const olhos = [-1, 1].map((s) => { const e = grupo(frente, [s * 0.2, 0.11, 0.36]); e.rotation.y = s * 0.25;
    malha(esfera(0.125, 24, 18), branco, { pai: e, esc: [1, 1.08, 0.6] }); const iris = malha(esfera(0.066, 18, 14), preto, { pai: e, pos: [0, 0, 0.065], esc: [1, 1, 0.5] });
    malha(esfera(0.02, 8, 6), mat(0xffffff, { emissivo: 0xffffff }), { pai: iris, pos: [0.025, 0.028, 0.05], sombra: false });
    const palpebra = malha(new THREE.SphereGeometry(0.135, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), lisa, { pai: e, esc: [1, 1.05, 0.66] }); return { e, iris, palpebra }; });
  const orelhas = [-1, 1].map((s) => { const g = grupo(frente, [s * 0.4, 0.16, -0.02]); malha(esfera(0.2, 20, 14), lisa, { pai: g, pos: [s * 0.14, 0, 0], esc: [1.15, 0.52, 0.32] }); malha(esfera(0.13, 16, 12), rosa, { pai: g, pos: [s * 0.16, 0, 0.05], esc: [1.1, 0.45, 0.2] }); return g; });
  if (o.crina) for (let i = 0; i < 13; i++) { const u = i / 12; malha(capsula(0.045, 0.22, 6), mat(i % 2 ? 0x17141c : 0xf4f1ea), { pai: pescoco, pos: [lerp(-0.12, 0.42, u), lerp(0.4, 0.98, u), 0], rot: [0, 0, 0.55] }); }
  else for (const s of [-1, 1]) malha(new THREE.ConeGeometry(0.07, 0.3, 12), chifre, { pai: frente, pos: [s * 0.2, 0.47, -0.04], rot: [0, 0, -s * 0.5] });
  const pernas = [[0.72, 0.38], [0.72, -0.38], [-0.72, 0.38], [-0.72, -0.38]].map(([x, z]) => { const q = grupo(corpo, [x, -0.4, z]);
    malha(cilindro(0.18, 0.12, 0.55, 16), pele, { pai: q, pos: [0, -0.24, 0] }); const j = grupo(q, [0, -0.5, 0]);
    malha(cilindro(0.115, 0.1, 0.42, 14), lisa, { pai: j, pos: [0, -0.2, 0] }); malha(cilindro(0.12, 0.14, 0.13, 16), casco, { pai: j, pos: [0, -0.39, 0] }); return { q, j }; });
  const rabo = grupo(corpo, [-1.34, 0.3, 0]); malha(cilindro(0.035, 0.05, 0.95, 8), lisa, { pai: rabo, pos: [-0.1, -0.45, 0], rot: [0, 0, -0.2] }); malha(esfera(0.11, 12, 10), lisa, { pai: rabo, pos: [-0.2, -0.95, 0], esc: [0.8, 1.5, 0.8] });
  if (!o.crina) malha(esfera(0.3, 20, 14), rosa, { pai: corpo, pos: [-0.45, -0.66, 0], esc: [1.1, 0.65, 1] });
  sombraContato(raiz, 1.8, 0.4);

  /** e = { incomodo 0..1 (espanta moscas), susto 0..1, olharX, cabY, cabZ, come 0..1, fase } */
  function animar(t, e = {}) {
    const k = e.incomodo ?? 0, f = (e.fase ?? 0) + t;
    corpo.position.y = 1.35 + Math.sin(f * 1.9) * 0.012 + Math.abs(Math.sin(f * 7.5)) * 0.05 * k;
    pescoco.rotation.set(0, Math.sin(f * 0.8) * 0.05 + Math.sin(f * 9) * 0.28 * k, -(e.come ?? 0) * 0.9 + Math.sin(f * 1.2) * 0.02);
    cabeca.rotation.set(Math.sin(f * 11) * 0.14 * k, e.cabY ?? 0, (e.cabZ ?? 0) + (e.come ?? 0) * 0.1);
    rabo.rotation.x = Math.sin(f * (1.3 + k * 9)) * (0.12 + k * 0.85);
    orelhas.forEach((g, i) => { g.rotation.z = Math.sin(f * (2 + k * 18) + i * 2) * (0.07 + k * 0.4); });
    pernas.forEach((p, i) => { const chute = i === 2 ? Math.max(0, Math.sin(f * 6.5)) * k : i === 1 ? Math.max(0, Math.sin(f * 5.3 + 2)) * k * 0.7 : 0; p.q.rotation.z = -chute * 0.55; p.j.rotation.z = chute * 1.1; });
    const pisca = ((f * 0.33) % 1) < 0.05 && !(e.susto > 0.3);
    olhos.forEach((o2) => { o2.palpebra.rotation.x = pisca ? 1.5 : lerp(-1.15, -1.55, e.susto ?? 0) + k * 0.8; o2.e.scale.setScalar(1 + (e.susto ?? 0) * 0.2); o2.iris.position.x = (e.olharX ?? 0) * 0.035; });
    boca.visible = !(e.susto > 0.5);
  }
  animar(0);
  return { raiz, corpo, cabeca, animar, pintar, tipo: "vaca" };
}

/** enxame de moscas em volta de um ponto. atualizar(t, centro, quantas, raio) */
export function criarMoscas(cena, max = 90, semente = 9) {
  const r = rng(semente), corpo = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 8, 6), mat(0x131313, { rug: 0.35 }), max),
    asa = new THREE.InstancedMesh(new THREE.CircleGeometry(0.05, 8), new THREE.MeshBasicMaterial({ color: 0xdfefff, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }), max * 2);
  corpo.frustumCulled = asa.frustumCulled = false; cena.add(corpo, asa);
  const it = Array.from({ length: max }, () => [r() * 6.283, r() * 6.283, 0.35 + Math.pow(r(), 0.6), 1.2 + r() * 3.4, r() * 6.283, r() - 0.5]);
  const d = new THREE.Object3D();
  return (t, centro, quantas, raio = 1.5) => {
    corpo.visible = asa.visible = quantas > 0; if (!quantas) return;
    for (let i = 0; i < max; i++) { const [a, b, d0, v, f, h] = it[i], on = i < quantas, s = on ? 1 : 0;
      const x = centro.x + Math.cos(a + t * v) * raio * d0 * 1.25 + Math.sin(t * v * 3.1 + f) * 0.18, y = centro.y + h * 1.7 + Math.sin(b + t * v * 1.7) * 0.35 + Math.sin(t * 9 + f) * 0.07, z = centro.z + Math.sin(a + t * v) * raio * d0 * 0.8;
      d.position.set(x, y, z); d.rotation.set(0, -(a + t * v), 0); d.scale.set(s, s * 0.8, s * 1.35); d.updateMatrix(); corpo.setMatrixAt(i, d.matrix);
      for (const lado of [-1, 1]) { d.position.set(x + lado * 0.055, y + 0.04, z); d.rotation.set(-1.4, lado * (0.4 + Math.sin(t * 60 + f) * 0.7), 0); d.scale.setScalar(s); d.updateMatrix(); asa.setMatrixAt(i * 2 + (lado > 0 ? 1 : 0), d.matrix); } }
    corpo.instanceMatrix.needsUpdate = asa.instanceMatrix.needsUpdate = true;
  };
}

/** uma mosca grande, para o close */
export function criarMoscaGrande() {
  const g = new THREE.Group(), preto = mat(0x1c1a20, { rug: 0.3, rim: 0.8 }), olho = mat(0xb3341f, { rug: 0.15, emissivo: 0x3a0a05 });
  malha(esfera(0.3, 24, 18), preto, { pai: g, esc: [1.35, 1, 1] }); malha(esfera(0.2, 20, 14), preto, { pai: g, pos: [0.46, 0.06, 0] });
  for (const s of [-1, 1]) { malha(esfera(0.13, 16, 12), olho, { pai: g, pos: [0.55, 0.11, s * 0.13] });
    for (let i = 0; i < 3; i++) malha(capsula(0.022, 0.34, 6), preto, { pai: g, pos: [0.2 - i * 0.2, -0.32, s * 0.24], rot: [s * 0.55, 0, (i - 1) * 0.35] }); }
  const asas = [-1, 1].map((s) => { const a = grupo(g, [-0.05, 0.24, s * 0.14]); const m = malha(new THREE.CircleGeometry(0.34, 18), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false }), { pai: a, pos: [-0.22, 0, s * 0.22], rot: [-Math.PI / 2, 0, 0], esc: [1.4, 0.65, 1], sombra: false }); m.renderOrder = 4; return a; });
  return { raiz: g, animar(t) { asas.forEach((a, i) => { a.rotation.x = Math.sin(t * 55) * 0.8 * (i ? 1 : -1); }); } };
}
