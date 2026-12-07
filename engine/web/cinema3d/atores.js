// Motor 3D — atores (versão 2): bonecos articulados e um mascote genérico.
// v2: silhueta contínua (tronco torneado, membros afunilados), mãos com dedos, sapatos, roupa com gola/botões/cinto;
// rosto com pálpebra, íris colorida e boca que muda de formato com o som (aberta/redonda/larga); movimento com atraso entre
// juntas (cabeça puxa, braços chegam depois), gesto de ênfase em cada palavra forte e respiração; sombra de contato.
import { THREE, mat, malha, esfera, capsula, cilindro, grupo, texturaCanvas, clamp, lerp, seg, suave, volta, rng } from "./base.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// ------------------------------------------------------------ rosto
export const EXPRESSOES = {
  neutro: { olho: 1, gr: 1, sobAng: 0, sobAlt: 0, palp: 0.08, boca: "sorriso", abre: 0 },
  feliz: { olho: 0.95, gr: 1.02, sobAng: -0.12, sobAlt: 0.35, palp: 0.0, boca: "sorrisao", abre: 0.5 },
  convencido: { olho: 1, gr: 0.98, sobAng: -0.22, sobAlt: 0.15, palp: 0.45, boca: "meio", abre: 0 },
  assustado: { olho: 1, gr: 1.3, sobAng: -0.35, sobAlt: 0.9, palp: 0, boca: "o", abre: 0.9 },
  panico: { olho: 1, gr: 1.36, sobAng: -0.55, sobAlt: 0.8, palp: 0, boca: "grito", abre: 1 },
  nojo: { olho: 0.6, gr: 1, sobAng: -0.4, sobAlt: -0.2, palp: 0.4, boca: "torta", abre: 0.2 },
  bravo: { olho: 0.95, gr: 1.05, sobAng: 0.55, sobAlt: -0.35, palp: 0.22, boca: "dentes", abre: 0.5 },
  determinado: { olho: 0.9, gr: 1, sobAng: 0.35, sobAlt: -0.2, palp: 0.25, boca: "meio", abre: 0 },
  preocupado: { olho: 1, gr: 1.1, sobAng: -0.5, sobAlt: 0.45, palp: 0.05, boca: "triste", abre: 0.1 },
  chocado: { olho: 1, gr: 1.4, sobAng: -0.1, sobAlt: 1.1, palp: 0, boca: "o", abre: 0.55 },
  triste: { olho: 0.9, gr: 1, sobAng: -0.55, sobAlt: 0.1, palp: 0.35, boca: "triste", abre: 0 },
  suspeito: { olho: 0.7, gr: 1, sobAng: 0.15, sobAlt: -0.15, palp: 0.5, boca: "torta", abre: 0 },
  cansado: { olho: 0.8, gr: 1, sobAng: -0.3, sobAlt: -0.1, palp: 0.58, boca: "o", abre: 0.25 },
  tonto: { olho: 1, gr: 1.12, sobAng: -0.25, sobAlt: 0.4, palp: 0.3, boca: "torta", abre: 0.3 },
  rindo: { olho: 0.05, gr: 1, sobAng: -0.2, sobAlt: 0.5, palp: 0, boca: "sorrisao", abre: 0.9 },
};

function desenharRosto(g, W, p, o) {
  g.clearRect(0, 0, W, W);
  const cx = W / 2, ex = W * 0.155, ey = W * 0.435, r = W * 0.086 * p.gr, preto = "#221a24";
  for (const s of [-1, 1]) {
    const x = cx + s * ex;
    if (p.olho < 0.12) {
      g.strokeStyle = preto; g.lineWidth = W * 0.024; g.lineCap = "round";
      g.beginPath(); g.arc(x, ey + r * 0.25, r * 0.85, 1.2 * Math.PI, 1.8 * Math.PI); g.stroke();
    } else {
      const ry = r * 1.14 * p.olho;
      g.save(); g.beginPath(); g.ellipse(x, ey, r, ry, 0, 0, Math.PI * 2);
      const gb = g.createLinearGradient(0, ey - ry, 0, ey + ry); gb.addColorStop(0, "#d9dbe6"); gb.addColorStop(0.45, "#ffffff"); g.fillStyle = gb; g.fill(); g.clip();
      const ir = r * (p.gr > 1.22 ? 0.42 : 0.6), px = x + o.olharX * r * 0.42 - s * r * 0.05, py = ey + o.olharY * r * 0.42 + r * 0.04;
      const gi = g.createRadialGradient(px, py + ir * 0.35, ir * 0.1, px, py, ir); gi.addColorStop(0, o.iris[0]); gi.addColorStop(1, o.iris[1]);
      g.fillStyle = gi; g.beginPath(); g.arc(px, py, ir, 0, 7); g.fill();
      g.fillStyle = "#0d0910"; g.beginPath(); g.arc(px, py, ir * (p.gr > 1.22 ? 0.42 : 0.55), 0, 7); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(px + ir * 0.34, py - ir * 0.4, ir * 0.27, 0, 7); g.fill();
      g.beginPath(); g.arc(px - ir * 0.36, py + ir * 0.38, ir * 0.12, 0, 7); g.fill();
      if (p.palp > 0.02) {                                   // pálpebra de cima (cor da pele) com vinco
        const yl = ey - ry + p.palp * ry * 1.7;
        g.fillStyle = o.pele; g.beginPath(); g.moveTo(x - r * 1.3, ey - ry * 1.4); g.lineTo(x + r * 1.3, ey - ry * 1.4); g.lineTo(x + r * 1.3, yl - s * p.sobAng * r * 0.25);
        g.quadraticCurveTo(x, yl + r * 0.2, x - r * 1.3, yl + s * p.sobAng * r * 0.25); g.closePath(); g.fill();
        g.strokeStyle = preto; g.lineWidth = W * 0.013; g.beginPath(); g.moveTo(x + r * 1.1, yl - s * p.sobAng * r * 0.2); g.quadraticCurveTo(x, yl + r * 0.2, x - r * 1.1, yl + s * p.sobAng * r * 0.2); g.stroke();
      }
      g.restore();
      g.strokeStyle = preto; g.lineCap = "round"; g.lineWidth = W * 0.011; g.beginPath(); g.ellipse(x, ey, r, ry, 0, 0, Math.PI * 2); g.stroke();
      g.lineWidth = W * 0.02; g.beginPath(); g.ellipse(x, ey, r, ry, 0, Math.PI * 1.12, Math.PI * 1.88); if (p.palp < 0.02) g.stroke();
      if (o.cilios) { g.lineWidth = W * 0.014; for (const a of [0.14, 0.3]) { const an = s > 0 ? Math.PI * (1.88 - a * 0.4) : Math.PI * (1.12 + a * 0.4);
          const bx = x + Math.cos(an) * r, by = ey + Math.sin(an) * ry; g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + s * r * (0.35 - a * 0.4), by - r * 0.28); g.stroke(); } }
    }
    const by = ey - r * 1.14 - W * 0.048 - p.sobAlt * W * 0.04;
    g.save(); g.translate(x, by); g.rotate(-s * p.sobAng * 0.75);
    g.fillStyle = o.corSob; g.beginPath(); g.moveTo(-s * r * 0.95, W * 0.012); g.quadraticCurveTo(0, -r * 0.5 - W * 0.012, s * r * 0.95, -W * 0.004);
    g.quadraticCurveTo(0, -r * 0.5 + W * 0.024, -s * r * 0.95, W * 0.03); g.closePath(); g.fill(); g.restore();
    if (o.corado) { const gc = g.createRadialGradient(x + s * r * 0.55, ey + r * 1.7, 2, x + s * r * 0.55, ey + r * 1.7, r * 0.75);
      gc.addColorStop(0, "rgba(235,95,90,.42)"); gc.addColorStop(1, "rgba(235,95,90,0)"); g.fillStyle = gc; g.beginPath(); g.arc(x + s * r * 0.55, ey + r * 1.7, r * 0.75, 0, 7); g.fill(); }
    if (o.sardas) { g.fillStyle = "rgba(150,80,50,.55)"; for (const [dx, dy] of [[0.2, 1.55], [0.55, 1.7], [0.85, 1.45]]) { g.beginPath(); g.arc(x + s * r * dx, ey + r * dy, W * 0.006, 0, 7); g.fill(); } }
  }
  if (!o.semBoca) {
    const by = W * 0.668, lw = W * 0.019, fala = o.fala, redondo = o.redondo;
    g.lineCap = "round"; g.lineJoin = "round"; g.strokeStyle = preto; g.lineWidth = lw;
    const aberta = fala > 0.07 || p.boca === "o" || p.boca === "grito";
    if (aberta) {
      const ab = Math.max(fala, (p.boca === "o" || p.boca === "grito") ? p.abre : 0);
      const w = W * (p.boca === "grito" ? 0.12 : p.boca === "o" && fala < 0.07 ? 0.062 : lerp(0.105, 0.056, redondo));
      const h = W * (0.012 + (p.boca === "grito" ? 0.1 : lerp(0.064, 0.082, redondo)) * ab);
      const forma = () => { g.beginPath(); if (redondo > 0.55 || p.boca === "o") g.ellipse(cx, by + h * 0.3, w, h, 0, 0, 7);
        else { g.moveTo(cx - w, by); g.quadraticCurveTo(cx, by - h * 0.55, cx + w, by); g.bezierCurveTo(cx + w * 0.75, by + h * 2.1, cx - w * 0.75, by + h * 2.1, cx - w, by); g.closePath(); } };
      forma(); g.fillStyle = "#4a0f1e"; g.fill(); g.save(); g.clip();
      g.fillStyle = "#fdfaf4"; g.fillRect(cx - w, by - h * 1.2, w * 2, h * (p.boca === "grito" || redondo < 0.4 ? 1.35 : 0.8));
      if (p.boca === "grito") g.fillRect(cx - w, by + h * 1.02, w * 2, h);
      g.fillStyle = "#e2586c"; g.beginPath(); g.ellipse(cx, by + h * 1.38, w * 0.66, h * 0.7, 0, 0, 7); g.fill();
      g.restore(); forma(); g.stroke();
    } else if (p.boca === "dentes") {
      g.fillStyle = "#fff"; g.beginPath(); g.roundRect(cx - W * 0.095, by - W * 0.028, W * 0.19, W * 0.062, W * 0.028); g.fill(); g.stroke();
      g.lineWidth = lw * 0.6; g.beginPath(); g.moveTo(cx - W * 0.095, by + W * 0.003); g.lineTo(cx + W * 0.095, by + W * 0.003); g.stroke();
    } else if (p.boca === "sorrisao") {
      g.beginPath(); g.moveTo(cx - W * 0.108, by - W * 0.02); g.quadraticCurveTo(cx, by + W * 0.122, cx + W * 0.108, by - W * 0.02); g.closePath();
      g.fillStyle = "#4a0f1e"; g.fill(); g.save(); g.clip(); g.fillStyle = "#fdfaf4"; g.fillRect(cx - W * 0.12, by - W * 0.03, W * 0.24, W * 0.036); g.restore(); g.stroke();
    } else {
      g.beginPath();
      if (p.boca === "triste") { g.moveTo(cx - W * 0.07, by + W * 0.028); g.quadraticCurveTo(cx, by - W * 0.038, cx + W * 0.07, by + W * 0.028); }
      else if (p.boca === "torta") { g.moveTo(cx - W * 0.08, by + W * 0.018); g.bezierCurveTo(cx - W * 0.03, by - W * 0.042, cx + W * 0.02, by + W * 0.042, cx + W * 0.08, by - W * 0.014); }
      else if (p.boca === "meio") { g.moveTo(cx - W * 0.058, by + W * 0.012); g.quadraticCurveTo(cx + W * 0.035, by + W * 0.032, cx + W * 0.088, by - W * 0.032); }
      else { g.moveTo(cx - W * 0.072, by - W * 0.008); g.quadraticCurveTo(cx, by + W * 0.052, cx + W * 0.072, by - W * 0.008); }
      g.stroke();
    }
  }
  if (o.suor > 0) {
    const y = W * 0.24 + ((o.suorT * 0.7) % 1) * W * 0.18, x = W * 0.82;
    g.fillStyle = `rgba(150,215,255,${o.suor})`; g.beginPath(); g.moveTo(x, y - W * 0.06);
    g.quadraticCurveTo(x + W * 0.045, y + W * 0.005, x, y + W * 0.025); g.quadraticCurveTo(x - W * 0.045, y + W * 0.005, x, y - W * 0.06); g.fill();
  }
}

function misturaExpr(a, b, u) {
  const A = EXPRESSOES[a] || EXPRESSOES.neutro, B = EXPRESSOES[b] || A, o = { boca: u > 0.5 ? B.boca : A.boca };
  for (const k of ["olho", "gr", "sobAng", "sobAlt", "palp", "abre"]) o[k] = lerp(A[k], B[k], u);
  return o;
}

function criarRosto(cabeca, raio, o) {
  const tex = texturaCanvas(640, 640);
  const geo = new THREE.SphereGeometry(raio * 1.012, 48, 48, Math.PI / 2 - 0.95, 1.9, Math.PI / 2 - 0.92, 1.84);
  const m = new THREE.MeshStandardMaterial({ map: tex.t, transparent: true, roughness: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const mm = new THREE.Mesh(geo, m); mm.renderOrder = 2; cabeca.add(mm);
  let chave = "";
  return (p, extra) => {
    const dados = { ...o, ...extra };
    const k = JSON.stringify([p, dados], (_, v) => typeof v === "number" ? Math.round(v * 50) : v);
    if (k === chave) return; chave = k;
    desenharRosto(tex.g, 640, p, dados); tex.t.needsUpdate = true;
  };
}

// ------------------------------------------------------------ poses
// braços: ab = abre para o lado, fr = levanta para a frente, co = dobra o cotovelo, dedos: 0 aberta .. 1 fechada.
const P0 = { y: 0, inclina: 0, torce: 0, tomba: 0, cabX: 0, cabY: 0, cabZ: 0,
  eAb: 0.16, eFr: 0.02, eCo: 0.22, dAb: 0.16, dFr: 0.02, dCo: 0.22, eQ: 0, eJ: 0, dQ: 0, dJ: 0, eAbQ: 0.035, dAbQ: 0.035, eDedos: 0.35, dDedos: 0.35 };
export const POSES = {
  parado: {},
  apresenta: { dAb: 0.55, dFr: 0.7, dCo: 0.7, cabZ: 0.08, inclina: -0.03, dDedos: 0 },
  aponta: { dAb: 0.25, dFr: 1.55, dCo: 0.05, torce: 0.15, inclina: 0.06, dDedos: 1.4 },
  apontaAlto: { dAb: 0.5, dFr: 2.4, dCo: 0.05, cabX: -0.3, inclina: -0.08, dDedos: 1.4 },
  nariz: { dAb: 0.2, dFr: 1.25, dCo: 2.05, inclina: -0.12, cabX: -0.1, eAb: 0.5, eCo: 0.9, dDedos: 0.8 },
  confiante: { eAb: 0.7, eCo: 1.7, dAb: 0.7, dCo: 1.7, inclina: -0.08, cabX: -0.12, eAbQ: 0.12, dAbQ: 0.12, eDedos: 0.9, dDedos: 0.9 },
  alerta: { eAb: 1.0, eFr: 1.3, eCo: 1.1, dAb: 1.0, dFr: 1.3, dCo: 1.1, inclina: 0.14, cabX: 0.06, eDedos: 0, dDedos: 0 },
  pare: { eAb: 0.2, eFr: 1.5, eCo: 0.35, dAb: 0.2, dFr: 1.5, dCo: 0.35, inclina: 0.1, eDedos: 0, dDedos: 0 },
  cabeca: { eAb: 1.5, eFr: 1.0, eCo: 2.2, dAb: 1.5, dFr: 1.0, dCo: 2.2, inclina: 0.25, cabX: 0.2, eQ: 0.4, eJ: 0.8, dQ: 0.4, dJ: 0.8, y: -0.12, eDedos: 0.1, dDedos: 0.1 },
  pavor: { eAb: 2.3, eFr: 0.4, eCo: 0.6, dAb: 2.3, dFr: 0.4, dCo: 0.6, inclina: -0.18, cabX: -0.15, eDedos: 0, dDedos: 0 },
  agachado: { y: -0.35, inclina: 0.35, eQ: 1.2, eJ: 1.9, dQ: 1.2, dJ: 1.9, eFr: 1.0, eCo: 1.2, dFr: 1.0, dCo: 1.2, cabX: -0.2 },
  alavancaAlto: { eFr: 1.2, eCo: 0.2, dFr: 1.2, dCo: 0.2, eAb: 0.06, dAb: 0.06, inclina: 0.1, eDedos: 1, dDedos: 1 },
  alavancaBaixo: { y: -0.28, inclina: 0.45, eFr: 0.7, eCo: 0.1, dFr: 0.7, dCo: 0.1, eAb: 0.08, dAb: 0.08, eQ: 0.7, eJ: 1.2, dQ: 0.7, dJ: 1.2, cabX: -0.25, eDedos: 1, dDedos: 1 },
  olhaCima: { cabX: -0.55, inclina: -0.14, eAb: 0.4, dAb: 0.4 },
  desanimo: { inclina: 0.2, cabX: 0.3, eAb: 0.05, dAb: 0.05, eCo: 0.05, dCo: 0.05 },
  ombros: { eAb: 0.65, eCo: 1.5, eFr: 0.35, dAb: 0.65, dCo: 1.5, dFr: 0.35, cabZ: 0.15, eDedos: 0, dDedos: 0 },
  acena: { dAb: 2.5, dCo: 0.5, cabZ: -0.1, dDedos: 0 },
  comemora: { eAb: 2.6, dAb: 2.6, eCo: 0.35, dCo: 0.35, inclina: -0.12, cabX: -0.18, eDedos: 1, dDedos: 1 },
  mira: { dFr: 1.5, dCo: 0.1, eFr: 1.35, eCo: 0.8, eAb: -0.15, inclina: 0.14, eQ: 0.35, eJ: 0.5, dQ: -0.2, dJ: 0.2, eDedos: 1, dDedos: 1 },
  barriga: { inclina: 0.5, cabX: 0.25, eFr: 0.7, eCo: 1.9, dFr: 0.7, dCo: 1.9, eQ: 0.35, eJ: 0.7, dQ: 0.35, dJ: 0.7, y: -0.14 },
  dormindo: { inclina: 0.1, cabX: 0.35, cabZ: 0.3, eFr: 0.5, eCo: 1.4, dFr: 0.5, dCo: 1.4 },
  segura: { eFr: 0.9, eCo: 1.3, dFr: 0.9, dCo: 1.3, eAb: 0.05, dAb: 0.05, eDedos: 0.8, dDedos: 0.8 },
  pensa: { dFr: 0.9, dCo: 2.25, dAb: 0.05, eFr: 0.45, eCo: 1.6, eAb: -0.1, cabZ: -0.14, cabX: -0.05, dDedos: 1.3 },
};
export const pose = (nome) => ({ ...P0, ...(POSES[nome] || {}) });
export function misturaPose(a, b, u) { const A = pose(a), B = pose(b), o = {}; for (const k in P0) o[k] = lerp(A[k], B[k], u); return o; }

/** trilha [[t, valor], ...] -> {de, para, u}: troca de pose/expressão em `dur` s */
export function naTrilha(trilha, t, dur = 0.28) {
  let i = 0; while (i + 1 < trilha.length && t >= trilha[i + 1][0]) i++;
  const para = trilha[i][1], de = i ? trilha[i - 1][1] : para;
  return { de, para, u: seg(t, trilha[i][0], trilha[i][0] + dur), desde: t - trilha[i][0] };
}

// atraso de cada parte (s): o tronco puxa, a cabeça acompanha, antebraço e mão chegam por último (movimento encadeado)
const ATRASO = { y: 0, inclina: 0, torce: 0, tomba: 0, cabX: 0.045, cabY: 0.045, cabZ: 0.06, eAb: 0.03, eFr: 0.03, dAb: 0.015, dFr: 0.015,
  eCo: 0.085, dCo: 0.065, eDedos: 0.13, dDedos: 0.11 };
export function poseFluida(trilha, t, dur = 0.3) {
  const o = {}, poses = trilha.map(([, n]) => pose(n));
  for (const k in P0) {
    // cada troca parte do ponto onde a junta está agora (mesmo que a troca anterior não tenha terminado): sem "pulo"
    const tk = t - (ATRASO[k] ?? 0);
    let v = poses[0][k];
    for (let i = 1; i < trilha.length; i++) {
      const x = (tk - trilha[i][0]) / dur; if (x <= 0) break;
      const u = x >= 1 ? 1 : x < 0.16 ? -0.09 * Math.sin(Math.PI * x / 0.16) : volta(suave((x - 0.16) / 0.84), 1.5);   // antecipa, vai e assenta
      v = lerp(v, poses[i][k], u);
    }
    o[k] = v;
  }
  return o;
}

// ------------------------------------------------------------ peças
const membro = (r1, r2, h, material, pai) => {                // tronco de cone com pontas redondas: sem emendas
  malha(cilindro(r1, r2, h, 18), material, { pai, pos: [0, -h / 2, 0] });
  malha(esfera(r1, 18, 12), material, { pai });
  malha(esfera(r2, 18, 12), material, { pai, pos: [0, -h, 0] });
};
let texSombra = null;
export function sombraContato(pai, raio = 0.55, forca = 0.45) {
  if (!texSombra) texSombra = texturaCanvas(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62); gr.addColorStop(0, "rgba(0,0,0,1)"); gr.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }).t;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(raio * 2, raio * 2), new THREE.MeshBasicMaterial({ map: texSombra, transparent: true, opacity: forca, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.015; pai.add(m); return m;
}

// ------------------------------------------------------------ boneco
export function criarHumano(o = {}) {
  const corPele = o.pele ?? 0xf1b98e;
  const pele = mat(corPele, { rim: 0.32, corRim: 0xffcaa8, rug: 0.62 }), camisa = mat(o.camisa ?? 0x3b7dd8, { rug: 0.82 }), calca = mat(o.calca ?? 0x2d3550, { rug: 0.86 }),
    sapato = mat(o.sapato ?? 0x2a1d18, { rug: 0.35 }), sola = mat(0x151010), cabelo = mat(o.cabelo ?? 0x4a2c1d, { rug: 0.6, rim: 0.55, corRim: 0xffe6c4 }),
    detalhe = mat(o.detalhe ?? 0xf3efe6, { rug: 0.6 });
  const raiz = new THREE.Group(), corpo = grupo(raiz), quadril = grupo(corpo, [0, 0.86, 0]);
  const tronco = grupo(quadril);
  const perfil = [[0.001, 0.02], [0.2, 0.03], [0.245, 0.1], [0.235, 0.24], [0.265, 0.42], [0.31, 0.58], [0.3, 0.68], [0.22, 0.76], [0.09, 0.8], [0.001, 0.81]].map(([x, y]) => new THREE.Vector2(x, y));
  malha(new THREE.LatheGeometry(perfil, 32), camisa, { pai: tronco, esc: [1.07, 1, 0.76] });
  malha(cilindro(0.255, 0.215, 0.17, 28), calca, { pai: tronco, pos: [0, 0.095, 0], esc: [1.05, 1, 0.78] });
  malha(esfera(0.215, 24, 16), calca, { pai: tronco, pos: [0, 0.03, 0], esc: [1.05, 0.6, 0.78] });
  malha(new THREE.TorusGeometry(0.254, 0.022, 8, 36), mat(0x3a2418, { rug: 0.5 }), { pai: tronco, pos: [0, 0.182, 0], rot: [Math.PI / 2, 0, 0], esc: [1.05, 0.78, 1] });
  malha(new RoundedBoxGeometry(0.1, 0.07, 0.03, 2, 0.01), mat(0xe0b23c, { metal: 0.8, rug: 0.25 }), { pai: tronco, pos: [0, 0.182, 0.206] });
  if (!o.regata) for (const s of [-1, 1]) malha(new RoundedBoxGeometry(0.17, 0.05, 0.075, 2, 0.02), detalhe, { pai: tronco, pos: [s * 0.085, 0.752, 0.16], rot: [0.55, s * 0.35, -s * 0.5] });
  if (!o.colete && !o.gravata && !o.regata) for (const y of [0.34, 0.47, 0.6]) malha(esfera(0.022, 10, 8), detalhe, { pai: tronco, pos: [0, y, 0.2 + (y - 0.34) * 0.14] });
  if (o.colete) { const mc = mat(o.colete, { rug: 0.55, emissivo: o.colete, forcaEm: 0.1 });
    malha(new THREE.LatheGeometry(perfil.slice(3, 8).map((v) => new THREE.Vector2(v.x * 1.035, v.y)), 32), mc, { pai: tronco, esc: [1.08, 1, 0.78] });
    for (const y of [0.36, 0.52]) malha(new THREE.TorusGeometry(y > 0.5 ? 0.312 : 0.272, 0.02, 8, 40), mat(0xf2f2e8, { emissivo: 0x77776a }), { pai: tronco, pos: [0, y, 0], rot: [Math.PI / 2, 0, 0], esc: [1.09, 0.8, 1] }); }
  if (o.gravata) { const mg = mat(o.gravata, { rug: 0.45 });
    malha(new THREE.ConeGeometry(0.058, 0.36, 4), mg, { pai: tronco, pos: [0, 0.5, 0.232], rot: [Math.PI + 0.12, Math.PI / 4, 0], esc: [1, 1, 0.32] });
    malha(esfera(0.04, 10, 8), mg, { pai: tronco, pos: [0, 0.71, 0.215], esc: [1.1, 0.9, 0.7] }); }
  if (o.suspensorio) for (const s of [-1, 1]) malha(new RoundedBoxGeometry(0.055, 0.56, 0.03, 1, 0.01), mat(o.suspensorio), { pai: tronco, pos: [s * 0.14, 0.47, 0.215], rot: [-0.05, 0, s * 0.04] });
  if (o.numero) { const t = texturaCanvas(256, 200, (g, w, h) => { g.fillStyle = "#fbf8ef"; g.fillRect(0, 0, w, h); g.fillStyle = "#14122a"; g.font = "900 130px Padrao, Arial Black"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(o.numero, w / 2, h / 2 + 6, w - 24); }).t;
    malha(new THREE.PlaneGeometry(0.3, 0.23), new THREE.MeshStandardMaterial({ map: t, roughness: 0.8 }), { pai: tronco, pos: [0, 0.46, 0.236], sombra: false }); }
  if (o.vestido) { const mv = mat(o.vestido, { rug: 0.7 }); malha(new THREE.CylinderGeometry(0.22, 0.52, 0.82, 32), mv, { pai: quadril, pos: [0, -0.3, 0], esc: [1, 1, 0.9] }); malha(new THREE.TorusGeometry(0.245, 0.045, 8, 36), mat(o.fita ?? 0xf3efe6), { pai: quadril, pos: [0, 0.11, 0], rot: [Math.PI / 2, 0, 0], esc: [1.04, 0.8, 1] }); }
  const pescoco = grupo(tronco, [0, 0.78, 0]);
  malha(cilindro(0.085, 0.1, 0.14, 18), pele, { pai: pescoco, pos: [0, 0.02, 0] });
  const cabeca = grupo(pescoco, [0, 0.34, 0]);
  const R = 0.43;
  malha(esfera(R, 48, 36), pele, { pai: cabeca, esc: [1, 0.97, 0.96] });
  malha(esfera(R * 0.62, 32, 22), pele, { pai: cabeca, pos: [0, -0.17, 0.09], esc: [1.18, 0.78, 1.02] });     // queixo / bochechas
  const rostoG = grupo(cabeca); rostoG.scale.set(1, 0.97, 0.96);
  const css = "#" + new THREE.Color(corPele).getHexString();
  const rosto = criarRosto(rostoG, R * 1.012, { corSob: o.corSob ?? "#3a2216", corado: !!o.corado, sardas: !!o.sardas, cilios: !!o.cilios,
    pele: css, iris: o.iris ?? ["#8a5a34", "#34200f"] });
  for (const s of [-1, 1]) { malha(esfera(0.09, 18, 14), pele, { pai: cabeca, pos: [s * 0.425, -0.02, -0.01], esc: [0.55, 1, 0.78] });
    malha(new THREE.TorusGeometry(0.035, 0.012, 8, 16), mat(corPele, { rug: 0.8 }), { pai: cabeca, pos: [s * 0.472, -0.02, 0.0], rot: [0, s * Math.PI / 2, 0] }); }
  malha(esfera(0.056, 18, 14), mat(corPele, { rim: 0.5, corRim: 0xffb79a, rug: 0.5 }), { pai: cabeca, pos: [0, -0.082, R * 0.975], esc: [1.02, 0.92, 1] });
  const topo = grupo(cabeca);                              // cabelo e chapéu balançam um pouco atrás da cabeça
  const estilo = o.estilo ?? "curto", r = rng(String(o.camisa ?? 7).length * 31 + (o.cabelo ?? 9));
  if (estilo !== "careca") {
    malha(new THREE.SphereGeometry(R * 1.055, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.35), cabelo, { pai: topo, rot: [-0.3, 0, 0] });
    malha(new THREE.SphereGeometry(R * 1.048, 40, 24, Math.PI * 0.95, Math.PI * 1.1, Math.PI * 0.18, Math.PI * 0.5), cabelo, { pai: topo });
    if (!o.capacete && !o.bone && !o.chapeu) for (let i = 0; i < 14; i++) { const a = (r() - 0.5) * 2.4, b = r() * 0.55;
      malha(esfera(0.1 + r() * 0.06, 14, 10), cabelo, { pai: topo, pos: [Math.sin(a) * R * 0.75 * (0.4 + b), R * (0.86 + r() * 0.14) - b * 0.12, Math.cos(a) * R * 0.45 * (0.3 + b) - 0.03], esc: [1.25, 0.72, 1] }); }
    for (const s of [-1, 1]) malha(capsula(0.045, 0.1, 8), cabelo, { pai: topo, pos: [s * 0.4, 0.07, 0.12], rot: [0.2, 0, 0] });
  }
  if (estilo === "coque") malha(esfera(0.2, 24, 18), cabelo, { pai: topo, pos: [0, 0.34, -0.28] });
  if (estilo === "topete") { malha(esfera(0.19, 24, 18), cabelo, { pai: topo, pos: [0.07, 0.42, 0.17], esc: [1.45, 0.72, 1] }); malha(esfera(0.13, 20, 14), cabelo, { pai: topo, pos: [-0.12, 0.4, 0.22], esc: [1.2, 0.7, 1] }); }
  if (o.capacete) { const mc = mat(o.capacete, { rug: 0.28, rim: 0.6 });
    malha(new THREE.SphereGeometry(R * 1.13, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.4), mc, { pai: topo, pos: [0, 0.035, 0], rot: [-0.12, 0, 0] });
    malha(new THREE.TorusGeometry(R * 1.1, 0.035, 10, 48), mc, { pai: topo, pos: [0, 0.18, 0.005], rot: [Math.PI / 2 - 0.12, 0, 0] });
    malha(new RoundedBoxGeometry(0.07, 0.07, 0.6, 2, 0.03), mc, { pai: topo, pos: [0, 0.5, -0.02], rot: [-0.12, 0, 0] }); }
  if (o.bone) { const mc = mat(o.bone);
    malha(new THREE.SphereGeometry(R * 1.1, 40, 20, 0, Math.PI * 2, 0, Math.PI * 0.36), mc, { pai: topo, pos: [0, 0.03, 0], rot: [-0.2, 0, 0] });
    malha(cilindro(0.19, 0.19, 0.028, 28), mc, { pai: topo, pos: [0, 0.31, 0.37], rot: [-0.18, 0, 0], esc: [1.15, 1, 0.75] });
    malha(esfera(0.035, 10, 8), mc, { pai: topo, pos: [0, 0.505, -0.1] }); }
  if (o.chapeu) { const mc = mat(o.chapeu.cor, { rug: 0.75 }), aba = o.chapeu.aba ?? 0.62, alto = o.chapeu.alto ?? 0.28;
    const g = grupo(topo, [0, 0.27, -0.02]); g.rotation.x = -0.14;
    malha(cilindro(aba, aba, 0.03, 40), mc, { pai: g }); malha(cilindro(0.31, 0.37, alto, 32), mc, { pai: g, pos: [0, alto / 2 + 0.02, 0] });
    malha(cilindro(0.372, 0.372, 0.06, 32), mat(o.chapeu.fita ?? 0x2b2320), { pai: g, pos: [0, 0.07, 0] }); }
  if (o.bigode) for (const s of [-1, 1]) { malha(capsula(0.036, 0.12, 10), cabelo, { pai: cabeca, pos: [s * 0.078, -0.128, R * 0.945], rot: [0, 0, s * 1.22] });
    malha(esfera(0.026, 8, 6), cabelo, { pai: cabeca, pos: [s * 0.158, -0.15, R * 0.9] }); }
  if (o.barba) malha(new THREE.SphereGeometry(R * 0.66, 32, 20, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44), cabelo, { pai: cabeca, pos: [0, -0.15, 0.1], esc: [1.2, 1, 1.08] });
  if (o.oculos) for (const s of [-1, 1]) { malha(new THREE.TorusGeometry(0.105, 0.012, 10, 32), mat(0x30303a, { metal: 0.6, rug: 0.3 }), { pai: cabeca, pos: [s * 0.14, 0.035, R * 1.04], rot: [0, s * 0.2, 0], sombra: false });
    malha(capsula(0.008, 0.06, 6), mat(0x30303a), { pai: cabeca, pos: [0, 0.035, R * 1.06], rot: [0, 0, Math.PI / 2], sombra: false }); }

  const junta = (lado) => {                                    // lado: +1 esquerda do boneco, -1 direita
    const ombro = grupo(tronco, [lado * 0.335, 0.635, 0]);
    membro(0.1, 0.075, 0.31, o.regata ? pele : camisa, ombro);
    const cot = grupo(ombro, [0, -0.32, 0]);
    membro(0.074, 0.054, 0.27, o.mangaCurta || o.regata ? pele : camisa, cot);
    if (!o.mangaCurta && !o.regata) malha(cilindro(0.064, 0.064, 0.05, 16), detalhe, { pai: cot, pos: [0, -0.255, 0] });
    const mao = grupo(cot, [0, -0.3, 0]);
    malha(new RoundedBoxGeometry(0.13, 0.12, 0.075, 4, 0.034), pele, { pai: mao, pos: [0, -0.035, 0] });
    const dedos = [-1, 0, 1].map((d) => { const j = grupo(mao, [d * 0.042, -0.092, 0]); malha(capsula(0.022, 0.055, 8), pele, { pai: j, pos: [0, -0.034, 0] }); return j; });
    const polegar = grupo(mao, [-lado * 0.062, -0.03, 0.02]); polegar.rotation.z = -lado * 0.75; malha(capsula(0.025, 0.05, 8), pele, { pai: polegar, pos: [0, -0.035, 0] });
    const quad = grupo(quadril, [lado * 0.135, 0.04, 0]);
    membro(0.125, 0.095, 0.42, calca, quad);
    const joe = grupo(quad, [0, -0.43, 0]);
    membro(0.096, 0.072, 0.36, o.shorts ? pele : calca, joe);
    if (o.shorts) malha(cilindro(0.11, 0.108, 0.08, 18), calca, { pai: joe, pos: [0, 0.01, 0] });
    const pe = grupo(joe, [0, -0.38, 0]);
    malha(new RoundedBoxGeometry(0.19, 0.115, 0.31, 4, 0.055), sapato, { pai: pe, pos: [0, 0.005, 0.065] });
    malha(new RoundedBoxGeometry(0.2, 0.035, 0.325, 2, 0.015), sola, { pai: pe, pos: [0, -0.052, 0.065] });
    return { ombro, cot, mao, dedos, polegar, quad, joe, pe };
  };
  const E = junta(1), D = junta(-1);
  sombraContato(raiz, 0.55, 0.38);

  function aplicar(p) {
    corpo.position.y = p.y;
    quadril.rotation.set(0, 0, p.tomba);
    tronco.rotation.set(p.inclina, p.torce, 0);
    cabeca.rotation.set(p.cabX, p.cabY, p.cabZ);
    for (const [J, s, ab, fr, co, q, j, abq, dd] of [[E, 1, p.eAb, p.eFr, p.eCo, p.eQ, p.eJ, p.eAbQ, p.eDedos], [D, -1, p.dAb, p.dFr, p.dCo, p.dQ, p.dJ, p.dAbQ, p.dDedos]]) {
      J.ombro.rotation.set(-fr, 0, s * ab); J.cot.rotation.set(-co, 0, 0); J.mao.rotation.set(0, 0, 0);
      J.quad.rotation.set(-q, 0, s * abq); J.joe.rotation.set(j, 0, 0); J.pe.rotation.set(q - j, 0, 0);
      const aponta = dd > 1.15;                              // > 1,15 = só o indicador esticado
      J.dedos.forEach((d, i) => { const c = aponta ? (i === 1 - s ? 0.05 : 1.7) : clamp(dd) * 1.5 + 0.08 * i; d.rotation.x = -c; });
      J.polegar.rotation.x = -clamp(dd) * 0.7;
    }
  }

  /** e = { pose, expr:{de,para,u}, olharX, olharY, fala 0..1, redondo 0..1, enfases:[t], correr: distância | null, t, fase } */
  function animar(e) {
    const p = { ...(e.pose || pose("parado")) }, t = e.t + (e.fase ?? 0);
    let pulo = 0;
    if (e.correr != null) {
      const f = (e.correr / (e.passada ?? 1.35)) * Math.PI * 2, s = Math.sin(f), c = Math.cos(f);
      p.eQ = 0.95 * s; p.dQ = -0.95 * s; p.eJ = 0.35 + 1.15 * Math.max(0, c); p.dJ = 0.35 + 1.15 * Math.max(0, -c);
      if (!e.bracosCima) { p.eFr = -0.95 * s; p.dFr = 0.95 * s; p.eCo = p.dCo = 1.45; p.eAb = p.dAb = 0.24; p.eDedos = p.dDedos = 0.9; }
      else { p.eAb = 2.35 + 0.35 * s; p.dAb = 2.35 - 0.35 * s; p.eCo = p.dCo = 0.5; }
      p.inclina = e.cansaco ? 0.42 : 0.26; p.torce = 0.16 * s; p.cabY -= 0.12 * s; p.cabX -= 0.1; p.tomba += 0.05 * c; pulo = Math.abs(c) * 0.13 - 0.04;
      if (e.cansaco) { p.cabX += 0.25; p.cabZ += 0.12 * Math.sin(f * 0.5); p.eFr *= 0.55; p.dFr *= 0.55; }
    } else {
      const resp = Math.sin(t * 2.2);
      p.inclina += resp * 0.02; p.eAb += resp * 0.03; p.dAb += resp * 0.03; p.y += resp * 0.006;
      const apoio = Math.sin(t * 0.85); p.tomba += apoio * 0.03; p.torce += Math.sin(t * 0.6 + 1) * 0.05; p.cabZ += Math.sin(t * 1.3) * 0.032 - apoio * 0.02; p.cabY += Math.sin(t * 0.7) * 0.055;
      p.eFr += Math.sin(t * 1.4 + 2) * 0.03; p.dFr += Math.sin(t * 1.1) * 0.03;
    }
    const fala = e.fala ?? 0;
    for (const [i, te] of (e.enfases ?? []).entries()) {      // gesto de ênfase em cada palavra forte
      const k = e.t - te + 0.08; if (k < 0 || k > 0.42) continue;
      const g = Math.sin(Math.PI * k / 0.42) ** 2;
      p.cabX += g * 0.13; p.inclina += g * 0.045; if (i % 2) { p.eFr += g * 0.3; p.eCo += g * 0.35; } else { p.dFr += g * 0.34; p.dCo += g * 0.38; p.dDedos = lerp(p.dDedos, 0, g); }
    }
    if (fala > 0) { p.cabX += Math.sin(t * 11) * 0.035 * fala; p.y += fala * 0.012; }
    p.y += pulo;
    if (e.correr != null && e.entrada != null && e.entrada < 1) { const base = e.pose || pose("parado"); for (const k in p) p[k] = lerp(base[k], p[k], e.entrada); }
    aplicar(p);
    const ex = e.expr || { de: "neutro", para: "neutro", u: 1 };
    const m = misturaExpr(ex.de, ex.para, suave(ex.u));
    const ciclo = (t * 0.34 + (e.fase ?? 0)) % 1.0;
    if (ciclo < 0.05 && m.gr < 1.22) m.olho = Math.max(0.05, m.olho * Math.abs(ciclo - 0.025) / 0.025);
    // micro movimento dos olhos (sacadas) para não ficarem "vidrados"
    const sx = Math.floor(t * 1.7), jx = (Math.sin(sx * 91.7) * 43758.5453) % 1, jy = (Math.sin(sx * 47.3) * 24634.6345) % 1;
    rosto(m, { fala, redondo: e.redondo ?? 0.4, olharX: (e.olharX ?? 0) + jx * 0.14, olharY: (e.olharY ?? 0) + jy * 0.07, suor: e.suor ?? 0, suorT: t });
    const k = e.impulso ?? 0; corpo.scale.set(1 + k * 0.07, 1 - k * 0.1, 1 + k * 0.07);
    topo.position.y = k * 0.07; topo.rotation.x = -k * 0.16 + (e.correr != null ? 0.05 * Math.cos((e.correr / 1.35) * Math.PI * 4) : 0);
  }
  aplicar(pose("parado"));
  return { raiz, cabeca, tronco, E, D, animar, altura: 2.1, tipo: "humano" };
}


// ------------------------------------------------------------ Mascote genérico (substitui o personagem exclusivo do canal)
// Bichinho redondo com antena, dois olhos, boca que abre pelo volume da voz e dois bracinhos. Mesmo contrato de animar() do
// personagem original, então episódios e diretor funcionam sem mudança. Troque pelo seu personagem criando outra função com
// o mesmo contrato { raiz, cabeca, corpo, animar(e), altura, tipo }.
export function criarMascote(o = {}) {
  const pele = mat(o.cor ?? 0x4f8fd8, { rim: 0.5, corRim: 0xcfe6ff, rug: 0.6 }), escuro = mat(0x2f5f9e, { rug: 0.65 }), claro = mat(0xe9f3ff, { rug: 0.7 }),
    destaque = mat(0xffb42e, { rug: 0.35 }), aro = mat(0x17214a, { rug: 0.25, metal: 0.4 }), boca = mat(0x2a0f1a, { rug: 0.5 });
  const raiz = new THREE.Group(), corpo = grupo(raiz, [0, 0.62, 0]);
  malha(esfera(0.52, 48, 36), pele, { pai: corpo, esc: [1, 1.12, 0.9] });
  malha(esfera(0.4, 36, 26), claro, { pai: corpo, pos: [0, -0.17, 0.155], esc: [0.95, 0.95, 0.8] });   // barriga
  const cabeca = grupo(corpo, [0, 0.35, 0.02]);
  malha(esfera(0.47, 48, 36), pele, { pai: cabeca, esc: [1.07, 0.95, 0.93] });
  const olhos = [];
  for (const s of [-1, 1]) {
    const olho = grupo(cabeca, [s * 0.19, 0.08, 0.37]);
    olho.rotation.y = s * 0.2;
    malha(esfera(0.165, 36, 26), mat(0xffffff, { rug: 0.18, rim: 0.1, emissivo: 0x2c2c2c }), { pai: olho, esc: [1, 1, 0.55] });
    const iris = grupo(olho, [0, 0, 0.087]);
    malha(esfera(0.085, 28, 20), mat(0x2a6fd6, { rug: 0.12, rim: 0, emissivo: 0x0a1e4a }), { pai: iris, esc: [1, 1, 0.34] });
    malha(esfera(0.055, 24, 16), mat(0x0c0a1c, { rug: 0.08, rim: 0 }), { pai: iris, pos: [0, 0, 0.016], esc: [1, 1, 0.42] });
    malha(esfera(0.022, 12, 10), mat(0xffffff, { emissivo: 0xffffff }), { pai: iris, pos: [0.03, 0.034, 0.038], sombra: false });
    const palpebra = malha(new THREE.SphereGeometry(0.175, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2), pele, { pai: olho, esc: [1.01, 1, 0.66] });
    malha(new THREE.TorusGeometry(0.172, 0.02, 14, 48), aro, { pai: olho, pos: [0, 0, 0.108] });
    const sob = grupo(cabeca, [s * 0.2, 0.3, 0.38]); malha(capsula(0.03, 0.15, 10), escuro, { pai: sob, rot: [0, 0, Math.PI / 2 + s * 0.12], esc: [1, 1, 0.8] });
    olhos.push({ iris, palpebra, olho, sob, s });
  }
  const bocaG = grupo(cabeca, [0, -0.19, 0.4]);                    // boca: abre pela fala
  const bocaM = malha(esfera(0.085, 24, 16), boca, { pai: bocaG, esc: [1.5, 0.35, 0.45] });
  const antena = grupo(cabeca, [0, 0.42, 0]);                       // antena com bolinha
  malha(cilindro(0.014, 0.014, 0.22, 8), escuro, { pai: antena, pos: [0, 0.1, 0] });
  malha(esfera(0.05, 16, 12), destaque, { pai: antena, pos: [0, 0.23, 0] });
  const asas = [1, -1].map((s) => {                                 // bracinhos (mesma interface de "asas" do contrato)
    const om = grupo(corpo, [s * 0.47, 0.12, 0]);
    malha(esfera(0.2, 28, 22), escuro, { pai: om, pos: [s * 0.04, -0.24, 0], esc: [0.42, 1.2, 0.85] });
    return om;
  });
  for (const s of [-1, 1]) { const pe = grupo(raiz, [s * 0.18, 0.06, 0.08]);
    malha(esfera(0.11, 18, 12), destaque, { pai: pe, pos: [0, 0.03, 0.03], esc: [1, 0.55, 1.35] }); }
  // figurino: acessórios genéricos de época
  if (o.figurino === "explorador") { const c = mat(0xd8c491, { rug: 0.8 }); const g = grupo(cabeca, [0, 0.38, 0]); g.rotation.x = -0.1;
    malha(new THREE.SphereGeometry(0.31, 32, 18, 0, Math.PI * 2, 0, Math.PI / 2), c, { pai: g }); malha(cilindro(0.4, 0.43, 0.035, 36), c, { pai: g }); malha(cilindro(0.312, 0.312, 0.05, 32), mat(0x6b5134), { pai: g, pos: [0, 0.04, 0] }); }
  if (o.figurino === "cartola") { const c = mat(0x1b1b26, { rug: 0.4 }); const g = grupo(cabeca, [0.07, 0.42, 0]); g.rotation.z = -0.16;
    malha(cilindro(0.31, 0.31, 0.03, 36), c, { pai: g }); malha(cilindro(0.2, 0.19, 0.34, 32), c, { pai: g, pos: [0, 0.18, 0] }); malha(cilindro(0.195, 0.195, 0.06, 32), mat(0xb3261e), { pai: g, pos: [0, 0.06, 0] }); }
  if (o.figurino === "corredor") { const c = mat(0xd8271c); malha(new THREE.TorusGeometry(0.455, 0.045, 12, 48), c, { pai: cabeca, pos: [0, 0.25, 0], rot: [Math.PI / 2 - 0.18, 0, 0], esc: [1.02, 0.9, 1] }); }
  sombraContato(raiz, 0.48, 0.34);

  /** e = { t, fala 0..1, asaE, asaD, bate 0..1, olharX, olharY, arregalo 0..1, fecha 0..1, bravo -1..1, cabY, cabZ, inclina } */
  function animar(e) {
    const t = e.t, fala = e.fala ?? 0, bate = e.bate ?? 0, arr = e.arregalo ?? 0;
    corpo.position.y = 0.62 + Math.sin(t * 2.4) * 0.015 + fala * 0.025;
    corpo.scale.set(1 - Math.sin(t * 2.4) * 0.008, 1 + Math.sin(t * 2.4) * 0.012 + fala * 0.02, 1);
    corpo.rotation.set(e.inclina ?? 0, Math.sin(t * 0.9) * 0.05, Math.sin(t * 1.1) * 0.025);
    cabeca.rotation.set(-fala * 0.09 * Math.sin(t * 13), (e.cabY ?? 0) + Math.sin(t * 0.8) * 0.07, (e.cabZ ?? 0) + Math.sin(t * 1.7) * 0.032);
    bocaM.scale.set(1.5, 0.35 + fala * 1.6, 0.45);
    antena.rotation.set(Math.sin(t * 3.1) * 0.12 - arr * 0.2, 0, Math.sin(t * 2.3) * 0.18);
    const bat = Math.sin(t * 19) * 0.8 * bate;
    asas[0].rotation.set(0, 0, (e.asaE ?? 0.1) + bate * 1.2 + bat + fala * 0.28 * Math.max(0, Math.sin(t * 6)));
    asas[1].rotation.set(0, 0, -((e.asaD ?? 0.1) + bate * 1.2 + bat + fala * 0.28 * Math.max(0, Math.sin(t * 6 + 2))));
    const ciclo = (t * 0.31 + 0.5) % 1.0, pisca = ciclo < 0.055 && arr < 0.3;
    const fecha = pisca ? 1 - Math.abs(ciclo - 0.0275) / 0.0275 : (e.fecha ?? 0);
    for (const q of olhos) {
      q.palpebra.rotation.x = lerp(-1.35 - arr * 0.2, 1.5, fecha);
      q.iris.position.set((e.olharX ?? 0) * 0.052, (e.olharY ?? 0) * 0.052, 0.087);
      q.iris.scale.setScalar(1 - arr * 0.3); q.olho.scale.setScalar(1 + arr * 0.14);
      q.sob.position.y = 0.3 + arr * 0.08 + fala * 0.015; q.sob.rotation.z = q.s * (e.bravo ?? 0) * 0.4;
    }
  }
  animar({ t: 0 });
  return { raiz, cabeca, corpo, animar, altura: 1.5, tipo: "mascote" };
}
