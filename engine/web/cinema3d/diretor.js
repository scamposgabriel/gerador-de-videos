// Motor 3D — diretor: lista de planos (câmera, foco, tremor, transição), letreiros, e a VALIDAÇÃO de cada plano
// antes de gravar (assunto enquadrado e visível, câmera fora do chão, pés no chão, movimento sem "teleporte", legenda sem
// cobrir rosto). O que dá para corrigir sozinho (enquadramento e altura da câmera) é corrigido e revalidado.
import { THREE, V3, clamp, lerp, seg, suave, sai, volta, ruido2 } from "./base.js";

// ------------------------------------------------------------ câmera
export const caminho = (u, pontos) => {                                   // Catmull-Rom por uma lista de [x,y,z]
  const v = pontos.map((p) => V3(...p));
  if (v.length === 2) return v[0].lerp(v[1], u);
  return new THREE.CatmullRomCurve3(v, false, "centripetal").getPoint(clamp(u));
};

// movimentos de câmera prontos (u = 0..1 dentro do plano)
export const dolly = (u, de, para) => V3(...de).lerp(V3(...para), suave(clamp(u)));
export const orbita = (u, centro, raio, a0, a1, altura) => V3(centro[0] + Math.sin(lerp(a0, a1, suave(u))) * raio, altura, centro[2] + Math.cos(lerp(a0, a1, suave(u))) * raio);

export function criarDiretor({ cena, camera, planos, chao, formato }) {
  const horizontal = formato.larg > formato.alt;
  planos.forEach((p) => { p.ajuste = { recuo: 1, mira: V3(), subir: 0 }; });
  const planoEm = (t) => { let p = planos[0]; for (const q of planos) if (t >= q.de - 1e-6) p = q; return p; };

  function enquadrar(t, impactos = []) {
    const p = planoEm(t), u = clamp((t - p.de) / Math.max(0.001, p.ate - p.de));
    const c = p.cam(u, t, t - p.de);
    const alvo = c.alvo.clone().add(p.ajuste.mira), pos = c.pos.clone().sub(c.alvo).multiplyScalar(p.ajuste.recuo).add(alvo);
    // câmera na mão (sempre viva) + tremor dos impactos
    const mao = (p.mao ?? 0.012) * pos.distanceTo(alvo) * 0.12;
    pos.x += ruido2(t * 0.9, 1) * mao; pos.y += ruido2(t * 1.1, 7) * mao;
    let treme = 0; for (const [ti, forca, queda] of impactos) if (t >= ti) treme += forca * Math.exp(-(t - ti) * (queda ?? 3.2));
    treme += p.tremor ?? 0;
    pos.x += ruido2(t * 31, 3) * treme; pos.y += ruido2(t * 29, 5) * treme; alvo.x += ruido2(t * 27, 9) * treme * 0.6; alvo.y += ruido2(t * 33, 11) * treme * 0.6;
    pos.y = Math.max(pos.y, chao(pos.x, pos.z) + 0.3) + p.ajuste.subir;
    camera.position.copy(pos); camera.lookAt(alvo); camera.rotateZ((c.rolar ?? 0) + ruido2(t * 25, 13) * treme * 0.03);
    const fov = (c.fov ?? 40) * (horizontal && !formato.nativo ? 0.68 : 1);
    if (Math.abs(camera.fov - fov) > 0.001) { camera.fov = fov; camera.updateProjectionMatrix(); }
    const foco = p.foco ? camera.position.distanceTo(p.foco(t)) : camera.position.distanceTo(alvo);
    return { p, u, foco, treme };
  }
  return { planos, planoEm, enquadrar, horizontal };
}

// ------------------------------------------------------------ texto na tela
// Aqui ficam só os letreiros e a etiqueta de quem fala. A legenda palavra por palavra e a marca do canal são do
// compositor (fonte embutida e zonas seguras), então este módulo não as desenha: só sabe onde a legenda fica.
const CSS = `
  .hud3d { position:absolute; inset:0; overflow:hidden; font-family:Padrao,"Arial Black",sans-serif; font-weight:900; pointer-events:none; }
  .hud3d .quem3d { position:absolute; left:0; right:0; text-align:center; }
  .hud3d .quem3d b { display:inline-block; font-size:28px; letter-spacing:2px; padding:6px 20px; border-radius:30px; color:#10152f; font-weight:900; }
  .hud3d .letreiro3d { position:absolute; left:50%; text-align:center; white-space:nowrap; line-height:1.02; padding:18px 38px 22px; border-radius:22px; border:8px solid #fff; box-shadow:0 14px 0 #10152f66; }
  .hud3d .letreiro3d small { display:block; font-size:max(.46em, 27px); letter-spacing:3px; }
  .hud3d .grandao3d { position:absolute; left:0; right:0; text-align:center; color:#fff; -webkit-text-stroke:22px #10152f; paint-order:stroke fill; text-shadow:0 14px 0 #10152f; }`;

export function criarHud(raiz, formato, o = {}) {
  const { larg, alt } = formato, h = larg > alt, escala = h ? alt / 1080 : 1;
  if (!document.getElementById("css-hud3d")) { const st = document.createElement("style"); st.id = "css-hud3d"; st.textContent = CSS; document.head.appendChild(st); }
  const hud = document.createElement("div"); hud.className = "hud3d"; raiz.appendChild(hud);
  const el = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; hud.appendChild(d); return d; };
  const quem = el("quem3d");
  const legY = o.legenda?.y ?? Math.round(alt * 0.7), largura = o.legenda?.largura ?? Math.round(larg * 0.8);
  if (h) quem.style.fontSize = "20px";
  const carimbos = [];
  return {
    legY, el: hud,
    /** letreiro com estalo: {de, ate, html, y, tam, cor, fundo, giro, grandao, x}. y na escala de 1920 de altura. */
    carimbo(c) { const d = el(c.grandao ? "grandao3d" : "letreiro3d", c.html); d.style.fontSize = (c.tam ?? 74) * escala + "px"; d.style.top = (c.y ?? 330) * (h ? alt / 1920 : 1) + "px";
      if (!c.grandao) { d.style.background = c.fundo ?? "#ff5a1f"; d.style.color = c.cor ?? "#fff"; } else d.style.color = c.cor ?? "#fff";
      if (c.x != null) { if (c.grandao) { d.style.left = (c.x - 30) + "%"; d.style.right = (30 - c.x) + "%"; } else d.style.left = c.x + "%"; } d.style.display = "none"; carimbos.push({ ...c, d }); },
    atualizar(t, TL, nomes) {
      for (const c of carimbos) {
        const on = t >= c.de && t < c.ate; c.d.style.display = on ? "block" : "none"; if (!on) continue;
        const u = seg(t, c.de, c.de + 0.22), k = c.de === 0 ? 1 + 0.05 * Math.exp(-t * 5) : lerp(2.4, 1, volta(u, 1.4)), s = seg(t, c.ate - 0.12, c.ate);
        c.d.style.transform = `${c.grandao ? "" : "translateX(-50%) "}scale(${k * (1 - s * 0.3)}) rotate(${c.giro ?? -3}deg)`;
        c.d.style.opacity = c.de === 0 ? 1 - s : Math.min(1, u * 4) * (1 - s);
      }
      let cena = null; for (const c of TL.cenas) if (t >= c.ini - 0.02 && t < c.ini + c.dur + 0.25) cena = c;
      const n = cena ? nomes?.[cena.cena.split("|")[2]] : null;
      const html = n ? `<b style="background:${n[1]}">${n[0]}</b>` : "";
      if (quem.innerHTML !== html) quem.innerHTML = html;
      quem.style.top = legY - 62 + "px";
    },
    /** região (0..1) ocupada pela legenda do compositor e pela etiqueta: o rosto não pode ficar ali. */
    caixaLegenda() { return { x0: (larg - largura) / 2 / larg, x1: (larg + largura) / 2 / larg, y0: (legY - 66) / alt, y1: (legY + 130) / alt }; },
  };
}

// ------------------------------------------------------------ chão: os pés dos bonecos encostam no terreno (correção automática)
const vA = V3(), vB = V3();
export function assentar(h, chao, folga = 0) {
  h.raiz.updateMatrixWorld(true);
  h.E.pe.getWorldPosition(vA); h.D.pe.getWorldPosition(vB);
  const esc = h.raiz.scale.y;
  const dE = vA.y - 0.07 * esc - chao(vA.x, vA.z), dD = vB.y - 0.07 * esc - chao(vB.x, vB.z);
  h.raiz.position.y -= Math.min(dE, dD) - folga;
}

// ------------------------------------------------------------ validação
/** Retângulo na tela (0..1, pode passar das bordas) dos VÉRTICES das malhas visíveis, para o QA do compositor.
 *  retangulo(), usado pelo ajuste de câmera, parte da caixa 3D (conta peças escondidas e sobra nas bordas). */
export function retanguloJusto(obj, camera) {
  const v = V3(); let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, vistos = 0, atras = 0;
  obj.updateWorldMatrix(true, true);
  obj.traverseVisible((m) => {
    const pos = m.isMesh ? m.geometry.attributes.position : null; if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (v.z > -camera.near) { atras++; continue; }
      v.applyMatrix4(camera.projectionMatrix); vistos++;
      const x = (v.x + 1) / 2, y = (1 - v.y) / 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  });
  if (vistos) return { x0, y0, x1, y1, atras: false };
  return atras ? { x0: 0, y0: 0, x1: 0, y1: 0, atras: true } : null;
}

export function retangulo(obj, camera, caixa) {
  caixa.setFromObject(obj);
  if (caixa.isEmpty()) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, atras = 0;
  for (let i = 0; i < 8; i++) {
    vA.set(i & 1 ? caixa.max.x : caixa.min.x, i & 2 ? caixa.max.y : caixa.min.y, i & 4 ? caixa.max.z : caixa.min.z).applyMatrix4(camera.matrixWorldInverse);
    if (vA.z > -camera.near) { atras++; continue; }
    vA.applyMatrix4(camera.projectionMatrix);
    const x = (vA.x + 1) / 2, y = (1 - vA.y) / 2; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (atras === 8) return { dentro: 0, area: 0, x0: 0, y0: 0, x1: 0, y1: 0, centro: caixa.getCenter(V3()) };
  const area = (x1 - x0) * (y1 - y0), ca = Math.max(0, Math.min(1, x1) - Math.max(0, x0)) * Math.max(0, Math.min(1, y1) - Math.max(0, y0));
  return { dentro: atras ? 0.5 : ca / (area || 1), area: ca, x0, y0, x1, y1, centro: caixa.getCenter(V3()) };
}

const visivel = (o) => { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; };
const ehParte = (o, de) => { for (let x = o; x; x = x.parent) if (x === de) return true; return false; };

export function validar({ diretor, cena, camera, atualizar, chao, atores, oclusores, hud, fps = 60 }) {
  const caixa = new THREE.Box3(), raio = new THREE.Raycaster(), rel = [];
  const em = (t) => { atualizar(t); cena.updateMatrixWorld(true); camera.updateMatrixWorld(true); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); };
  for (const p of diretor.planos) {
    const item = { plano: p.id, de: +p.de.toFixed(2), ate: +p.ate.toFixed(2), correcoes: [], problemas: [], medidas: {} };
    for (let tentativa = 0; tentativa < 6; tentativa++) {
      item.problemas = []; let corrigiu = false;
      const amostras = [0.18, 0.55, 0.9].map((u) => p.de + (p.ate - p.de) * u);
      for (const s of p.sujeitos ?? []) {
        let dentro = 0, area = 0, oculto = 0, centroTela = V3(), n = 0, centro = null;
        for (const t of amostras) {
          if (s.desde != null && t < s.desde) continue;
          em(t); const r = retangulo(s.obj, camera, caixa); if (!r) continue; n++;
          dentro += visivel(s.obj) ? r.dentro : 0; area += r.area; centro = r.centro;
          let tapados = 0; const pts = [[0.5, 0.5], [0.5, 0.78], [0.5, 0.25], [0.3, 0.55], [0.7, 0.55]];
          for (const [fx, fy] of pts) {
            const alvo = V3(lerp(caixa.min.x, caixa.max.x, fx), lerp(caixa.min.y, caixa.max.y, fy), lerp(caixa.min.z, caixa.max.z, 0.5));
            const dir = alvo.clone().sub(camera.position), d = dir.length(); raio.set(camera.position, dir.normalize()); raio.far = d * 0.9;
            const hit = raio.intersectObjects(oclusores.filter((o) => o !== s.obj && !ehParte(s.obj, o) && visivel(o)), true).find((h) => visivel(h.object) && !ehParte(h.object, s.obj) && h.object.isMesh && !h.object.material.transparent);
            if (hit) tapados++;
          }
          oculto += tapados / pts.length;
        }
        if (!n) continue;
        dentro /= n; area /= n; oculto /= n;
        item.medidas[s.nome] = { dentro: +dentro.toFixed(2), area: +area.toFixed(3), oculto: +oculto.toFixed(2) };
        const minDentro = s.minDentro ?? 0.8, minArea = s.minArea ?? 0.03;
        if (dentro < minDentro) { item.problemas.push(`${s.nome}: só ${(dentro * 100).toFixed(0)}% dentro do quadro`);
          p.ajuste.recuo = Math.min(1.3, p.ajuste.recuo * 1.12); em(amostras[1]);     // teto: corrigir não pode estragar a composição
          item.correcoes.push(`recuou a câmera para ver ${s.nome}`); corrigiu = true; }
        else if (area < minArea) { item.problemas.push(`${s.nome}: pequeno demais (${(area * 100).toFixed(1)}% da tela)`); p.ajuste.recuo *= 0.86; item.correcoes.push(`aproximou de ${s.nome}`); corrigiu = true; }
        else if (oculto > (s.maxOculto ?? 0.4)) { item.problemas.push(`${s.nome}: ${(oculto * 100).toFixed(0)}% encoberto`); p.ajuste.subir += 0.35; item.correcoes.push(`subiu a câmera para ver ${s.nome}`); corrigiu = true; }
        // legenda por cima do rosto: a legenda do compositor tem lugar fixo, então quem se ajusta é a câmera
        if (s.rosto) { em(amostras[1]); const r = retangulo(s.obj, camera, caixa), l = hud.caixaLegenda();
          if (r && r.y1 > l.y0 + 0.01 && r.y0 < l.y1 && r.x1 > l.x0 && r.x0 < l.x1) {
            item.problemas.push(`legenda cobre o rosto de ${s.nome}`);
            p.ajuste.recuo *= 1.04; p.ajuste.mira.y -= 0.16;          // mirar mais baixo sobe o rosto no quadro
            item.correcoes.push("reenquadrou para a legenda não cobrir o rosto"); corrigiu = true; } }
      }
      if (!corrigiu) break;
    }
    // pés no chão e movimento contínuo (quadro a quadro dentro do plano)
    let pior = 0, salto = 0, quem = "", antes = new Map();
    for (let t = p.de + 1 / fps; t < p.ate - 1 / fps; t += 1 / fps) {
      em(t);
      for (const a of atores) {
        if (!visivel(a.raiz) || a.tipo !== "humano") { antes.delete(a); continue; }
        for (const J of [a.E, a.D]) { J.pe.getWorldPosition(vB); pior = Math.max(pior, chao(vB.x, vB.z) - (vB.y - 0.07)); }
        const q = [a.E.ombro, a.D.ombro, a.E.cot, a.D.cot, a.E.quad, a.D.quad, a.cabeca].map((j) => j.quaternion.clone());
        const ant = antes.get(a); if (ant) q.forEach((x, i) => { const d = x.angleTo(ant[i]); if (d > salto) { salto = d; quem = a.nome; } });
        antes.set(a, q);
      }
    }
    item.medidas.peAfundado = +Math.max(0, pior).toFixed(3); item.medidas.maiorGiroPorQuadro = +salto.toFixed(3);
    if (pior > 0.14) item.problemas.push(`pé afundado ${pior.toFixed(2)} no chão`);
    if (salto > 0.62) item.problemas.push(`movimento brusco (${salto.toFixed(2)} rad num quadro) em ${quem}`);
    em(p.de + (p.ate - p.de) * 0.5);
    if (camera.position.y < chao(camera.position.x, camera.position.z) + 0.1) item.problemas.push("câmera dentro do chão");
    item.ok = item.problemas.length === 0;
    rel.push(item);
  }
  return rel;
}
