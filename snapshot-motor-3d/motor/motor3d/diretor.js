// Motor 3D — diretor: lista de planos (câmera, foco, tremor, transição), legendas e letreiros, e a VALIDAÇÃO de cada plano
// antes de gravar (assunto enquadrado e visível, câmera fora do chão, pés no chão, movimento sem "teleporte", legenda sem
// cobrir rosto). O que dá para corrigir sozinho (enquadramento, altura da câmera, posição da legenda) é corrigido e revalidado.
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
  planos.forEach((p) => { p.ajuste = { recuo: 1, mira: V3(), subir: 0, legendaY: null }; });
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
const CSS = `
  #hud { position:absolute; inset:0; overflow:hidden; font-family:"Arial Black","Segoe UI Black",sans-serif; pointer-events:none; }
  .marca { position:absolute; left:40px; top:70px; display:flex; align-items:center; gap:14px; background:#17214ad9; color:#fff; border-radius:60px; padding:10px 28px 10px 10px; font-size:30px; }
  .marca img { width:62px; height:62px; border-radius:50%; }
  .leg { position:absolute; left:50px; right:50px; text-align:center; line-height:1.12; font-size:76px; color:#fff; text-transform:uppercase; }
  .leg span { display:inline-block; margin:0 .13em; -webkit-text-stroke:14px #10152f; paint-order:stroke fill; text-shadow:0 8px 0 #10152f; }
  .leg span.agora { color:#ffd23f; }
  .quem { position:absolute; left:0; right:0; text-align:center; }
  .quem b { display:inline-block; font-size:28px; letter-spacing:2px; padding:6px 20px; border-radius:30px; color:#10152f; }
  .carimbo { position:absolute; left:50%; text-align:center; white-space:nowrap; line-height:1.02; padding:18px 38px 22px; border-radius:22px; border:8px solid #fff; box-shadow:0 14px 0 #10152f66; }
  .carimbo small { display:block; font-size:max(.46em, 27px); letter-spacing:3px; }
  .grandao { position:absolute; left:0; right:0; text-align:center; color:#fff; -webkit-text-stroke:22px #10152f; paint-order:stroke fill; text-shadow:0 14px 0 #10152f; }`;

// Legendas: a pontuação vem do texto do roteiro; a quebra respeita frases e não deixa artigo ou preposição no fim da linha.
const FRACAS = new Set("a an the to of in on at and or but with his her their its my your for from into by as that was is are".split(" "));
const limpa = (s) => s.toLowerCase().replace(/[^a-z0-9']/g, "");
const cacheGrupos = new Map();
export function gruposDe(cena, horizontal) {
  const chave = cena.id + cena.fala + horizontal; if (cacheGrupos.has(chave)) return cacheGrupos.get(chave);
  const fichas = cena.fala.replace(/\|/g, " ").split(/\s+/).filter(Boolean);
  let j = 0;
  const palavras = cena.palavras.map((w) => {
    let mostra = w.w, fim = "";
    for (let k = j; k < Math.min(fichas.length, j + 4); k++) if (limpa(fichas[k]) === limpa(w.w) || limpa(fichas[k]).startsWith(limpa(w.w))) {
      const f = fichas[k]; fim = (f.match(/(\.\.\.|[.,!?;:…])["']?$/) || [""])[0].replace(/["']/g, "");
      mostra = f.replace(/[.,;:"]+$/g, "").replace(/\.\.\.|…/g, ""); j = k + 1; break; }
    if (fim === "..." || fim === "…") mostra += "…";
    return { ...w, mostra, fim };
  });
  const maxN = horizontal ? 7 : 3, maxL = horizontal ? 36 : 16;
  const frases = [[]];
  for (const w of palavras) { frases[frases.length - 1].push(w); if (w.fim) frases.push([]); }
  const grupos = [];
  for (const f of frases.filter((x) => x.length)) {
    const total = f.reduce((n, w) => n + w.mostra.length + 1, 0);
    const alvoN = Math.max(1, Math.ceil(Math.max(f.length / maxN, total / (maxL + 1))));
    let i = 0;
    for (let g = 0; g < alvoN && i < f.length; g++) {
      let fim = Math.min(f.length, i + Math.max(1, Math.round((f.length - i) / (alvoN - g))));
      while (fim > i + 1 && f.slice(i, fim).reduce((n, w) => n + w.mostra.length + 1, -1) > maxL + 2) fim--;
      while (fim < f.length && fim > i + 1 && FRACAS.has(limpa(f[fim - 1].mostra))) fim--;
      if (fim < f.length && FRACAS.has(limpa(f[fim - 1].mostra))) fim++;
      grupos.push(f.slice(i, fim)); i = fim;
    }
    if (i < f.length) grupos.push(f.slice(i));
  }
  cacheGrupos.set(chave, grupos); return grupos;
}

export function criarHud(raiz, formato, o = {}) {
  const { larg, alt } = formato, h = larg > alt, escala = h ? alt / 1080 : 1;
  const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  const hud = document.createElement("div"); hud.id = "hud"; raiz.appendChild(hud);
  const el = (cls, html = "") => { const d = document.createElement("div"); d.className = cls; d.innerHTML = html; hud.appendChild(d); return d; };
  const marca = el("marca", `${o.avatar ? `<img src="${o.avatar}" alt="">` : ""}<span>${o.marca ?? "SEU CANAL"}</span>`);
  if (h) { marca.style.top = "40px"; marca.style.transform = "scale(.85)"; marca.style.transformOrigin = "left top"; }
  const quem = el("quem"), leg = el("leg");
  if (h) { leg.style.fontSize = Math.round(alt * 0.052) + "px"; quem.style.fontSize = "20px"; }
  const legY = h ? alt - Math.round(alt * 0.17) : 1330;
  let carimbos = [], ultimo = "";
  return {
    legY, el: hud,
    /** letreiro com estalo: {de, ate, html, y, tam, cor, fundo, giro, grandao} */
    carimbo(c) { const d = el(c.grandao ? "grandao" : "carimbo", c.html); d.style.fontSize = (c.tam ?? 74) * escala + "px"; d.style.top = (c.y ?? 330) * (h ? alt / 1920 : 1) + "px";
      if (!c.grandao) { d.style.background = c.fundo ?? "#ff5a1f"; d.style.color = c.cor ?? "#fff"; } else d.style.color = c.cor ?? "#fff";
      if (c.x != null) { if (c.grandao) { d.style.left = (c.x - 30) + "%"; d.style.right = (30 - c.x) + "%"; } else d.style.left = c.x + "%"; } d.style.display = "none"; carimbos.push({ ...c, d }); },
    atualizar(t, TL, nomes, yPlano) {
      for (const c of carimbos) {
        const on = t >= c.de && t < c.ate; c.d.style.display = on ? "block" : "none"; if (!on) continue;
        const u = seg(t, c.de, c.de + 0.22), k = c.de === 0 ? 1 + 0.05 * Math.exp(-t * 5) : lerp(2.4, 1, volta(u, 1.4)), s = seg(t, c.ate - 0.12, c.ate);
        c.d.style.transform = `${c.grandao ? "" : "translateX(-50%) "}scale(${k * (1 - s * 0.3)}) rotate(${c.giro ?? -3}deg)`;
        c.d.style.opacity = c.de === 0 ? 1 - s : Math.min(1, u * 4) * (1 - s);
      }
      let cena = null; for (const c of TL.cenas) if (t >= c.ini - 0.02 && t < c.ini + c.dur + 0.25) cena = c;
      const y = yPlano ?? legY;
      if (!cena || o.semLegenda?.includes(cena.id)) { leg.innerHTML = ""; quem.innerHTML = ""; ultimo = ""; return; }
      const rel = t - cena.ini, grupos = gruposDe(cena, h);
      let atual = grupos[0] ?? []; for (const x of grupos) if (rel >= x[0].t - 0.05) atual = x;
      const html = atual.map((w, i) => `<span class="${rel >= w.t - 0.03 && (i === atual.length - 1 || rel < atual[i + 1].t - 0.03) ? "agora" : ""}">${w.mostra}</span>`).join(" ");
      if (html !== ultimo) { leg.innerHTML = html; ultimo = html; }
      const pop = seg(rel, (atual[0]?.t ?? 0) - 0.05, (atual[0]?.t ?? 0) + 0.12);
      leg.style.top = y + "px"; leg.style.transform = `scale(${lerp(0.86, 1, volta(pop))})`;
      const n = nomes?.[cena.cena.split("|")[2]];
      quem.innerHTML = n ? `<b style="background:${n[1]}">${n[0]}</b>` : ""; quem.style.top = y - 62 + "px";
    },
    caixaLegenda(y) { const t = (y ?? legY) - 60; return { x0: 60 / larg, x1: 1 - 60 / larg, y0: t / alt, y1: (t + 60 + (h ? 80 : 190)) / alt }; },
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
function retangulo(obj, camera, caixa) {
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
          p.ajuste.recuo = Math.min(1.3, p.ajuste.recuo * 1.12); em(amostras[1]);     // teto: corrigir não pode estragar a composição const c = p.cam(0.55, amostras[1], amostras[1] - p.de); if (centro) p.ajuste.mira.addScaledVector(centro.clone().sub(c.alvo.clone().add(p.ajuste.mira)), 0.3);
          item.correcoes.push(`recuou a câmera e centralizou ${s.nome}`); corrigiu = true; }
        else if (area < minArea) { item.problemas.push(`${s.nome}: pequeno demais (${(area * 100).toFixed(1)}% da tela)`); p.ajuste.recuo *= 0.86; item.correcoes.push(`aproximou de ${s.nome}`); corrigiu = true; }
        else if (oculto > (s.maxOculto ?? 0.4)) { item.problemas.push(`${s.nome}: ${(oculto * 100).toFixed(0)}% encoberto`); p.ajuste.subir += 0.35; item.correcoes.push(`subiu a câmera para ver ${s.nome}`); corrigiu = true; }
        // legenda por cima do rosto
        if (s.rosto) { em(amostras[1]); const r = retangulo(s.obj, camera, caixa), y = p.ajuste.legendaY ?? hud.legY, l = hud.caixaLegenda(y);
          if (r && r.y1 > l.y0 + 0.01 && r.y0 < l.y1 && r.x1 > l.x0 && r.x0 < l.x1) {
            item.problemas.push(`legenda cobre o rosto de ${s.nome}`);
            const livre = (yy) => { const k = hud.caixaLegenda(yy); return !(r.y1 > k.y0 + 0.01 && r.y0 < k.y1); };
            const novo = diretor.horizontal ? null : [1330, 1500, 330, 180].find((yy) => yy !== y && livre(yy));
            if (novo != null) { p.ajuste.legendaY = novo; item.correcoes.push("moveu a legenda"); } else { p.ajuste.recuo *= 1.06; if (diretor.horizontal) p.ajuste.mira.y -= 0.14; item.correcoes.push("reenquadrou para a legenda não cobrir o rosto"); }
            corrigiu = true; } }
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
