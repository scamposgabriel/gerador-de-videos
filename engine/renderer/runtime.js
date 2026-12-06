// Runtime comum das páginas de episódio (Gerador de Vídeos — motor multiplataforma genérico).
// A página do episódio inclui este arquivo e define window.EPISODIO = { cenas: {nome: fn(raiz, c)}, fim: fn(f), capa: fn(k),
// coresPalavras: {palavra: cor} }. O motor chama iniciar(TL) uma vez e render(t) a cada quadro.
// REGRA DE OURO: render(t) depende SÓ de t (nada guardado do quadro anterior). Assim qualquer quadro pode ser refeito sozinho,
// em qualquer ordem e em qualquer navegador paralelo, e o resultado é sempre o mesmo.
"use strict";
const NS = "http://www.w3.org/2000/svg";
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOut = (p) => 1 - Math.pow(1 - clamp(p), 3);
const easeIO = (p) => { p = clamp(p); return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; };
const volta = (p) => { if (p <= 0) return 0; if (p >= 1) return 1; const c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
const frac = (x) => x - Math.floor(x);
function sorte(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function norm(s) { return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, ""); }
function h(tag, estilo, html, pai, cls) { const e = document.createElement(tag); if (cls) e.className = cls; if (estilo) e.style.cssText = estilo;
  if (html != null) e.innerHTML = html; if (pai) pai.appendChild(e); return e; }
function svg(tag, at, pai) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (pai) pai.appendChild(e); return e; }

let TL = null, C = {}, EVENTOS = [], A = [], CENAS = [], LEG = [], T = {}, DADOS = {};
const L = "#22160F";                       // traço dos desenhos (combina com o contorno da arte vetorial)
let COR = { fundo: "#FFD21A", tinta: "#1C2A6B", destaque: "#F27A1A", alerta: "#E8322B", azul: "#2F6FE0", verde: "#2E9B3E" };

function quando(nome, palavra, n = 1, fr = 0.5) { const c = C[nome]; if (!c) return 0; const alvo = norm(palavra); let k = 0;
  for (const w of c.palavras) if (norm(w.w).startsWith(alvo) && ++k === n) return c.ini + w.t; return c.ini + fr * c.dur; }
function som(t, nome, extra) { EVENTOS.push(Object.assign({ t: +Math.max(0, t).toFixed(3), som: nome }, extra || {})); }
function anim(f) { A.push(f); }
function entra(el, t0, o = {}) {
  const d = o.dur ?? 0.45, dy = o.dy ?? 34, dx = o.dx ?? 0, s0 = o.s0 ?? 0.96, rot = o.rot ?? 0, ease = o.ease ?? easeOut, base = o.base || "";
  anim((t) => { const p = clamp((t - t0) / d), e = ease(p);
    el.style.opacity = p <= 0 ? "0" : Math.min(1, p * 1.8).toFixed(3);
    el.style.transform = `${base} translate(${(dx * (1 - e)).toFixed(1)}px,${(dy * (1 - e)).toFixed(1)}px) scale(${(s0 + (1 - s0) * e).toFixed(4)}) rotate(${(rot * (1 - e)).toFixed(2)}deg)`; });
  if (o.som) som(t0, o.som, { vol: o.vol ?? 0.45, nota: o.nota });
}
function sai(el, t1, d = 0.25) { anim((t) => { const q = clamp((t - t1) / d); if (q > 0) el.style.opacity = (parseFloat(el.style.opacity || 1) * (1 - q)).toFixed(3); }); }
function camera(els, cx, cy, k, dx = 0, dy = 0) { const tr = `translate(${(cx + dx).toFixed(1)},${(cy + dy).toFixed(1)}) scale(${k.toFixed(4)}) translate(${-cx},${-cy})`; els.forEach((e) => e.setAttribute("transform", tr)); }
function carimbo(pai, texto, top, t0, o = {}) {
  const st = h("div", `left:0; right:0; top:${top}px; text-align:center`, `<span class="carimbo" style="${o.estilo || ""}">${texto}</span>`, pai, "peca");
  entra(st, t0, { dy: 0, s0: 1.9, ease: volta, base: `rotate(${o.rot ?? -5}deg)`, dur: 0.3, som: "carimbo", vol: 0.6 });
  return st;
}

// ---- personagem (poses SVG ou PNG da marca, 941 x 1672): troca de pose num instante com pulinho, respira e balança
const POSE_W = 941, POSE_H = 1672;
function personagem(pai, x, y, alt, seq, o = {}) {
  const w = alt * POSE_W / POSE_H, s = alt / POSE_H;
  const caixa = h("div", `left:${x}px; top:${y}px; width:${w.toFixed(1)}px; height:${alt}px`, "", pai, "pers");
  const corpo = h("div", "", "", caixa, "corpo"), imgs = {};
  const base = (DADOS.marca || {}).poses_url, pref = (DADOS.marca || {}).prefixo_pose || "";
  seq.forEach(([, p]) => { if (!imgs[p]) { const im = h("img", "opacity:0", null, corpo); im.src = `${base}/${pref}${p}.${(DADOS.marca || {}).extensao_pose || "png"}`; imgs[p] = im; } });
  const extra = h("div", "position:absolute; inset:0", "", corpo), fase = o.fase ?? 0;
  const atual = (t) => { let k = 0; seq.forEach(([t0], i) => { if (t >= t0) k = i; }); return k; };
  anim((t) => { const k = atual(t);
    for (const p in imgs) imgs[p].style.opacity = p === seq[k][1] ? "1" : "0";
    const pulo = k > 0 ? Math.sin(Math.PI * clamp((t - seq[k][0]) / 0.3)) : 0, resp = Math.sin(t * 2.4 + fase);
    corpo.style.transform = `translateY(${(-22 * pulo).toFixed(1)}px) rotate(${(1.4 * Math.sin(t * 1.15 + fase)).toFixed(2)}deg) scale(${(1 + 0.045 * pulo + 0.005 * resp).toFixed(4)}, ${(1 - 0.025 * pulo + 0.012 * resp).toFixed(4)})`; });
  seq.forEach(([t0], i) => { if (i > 0) som(t0, "pop", { vol: 0.32 }); });
  return { caixa, corpo, extra, s, w };
}

// ======================================================================= ATOR (v0.2): personagem com trilhas de animação
// Tudo é calculado a partir de t (determinístico). O ator é posicionado pelos PÉS (x, y = ponto de apoio no chão do pai).
//   const z = ator(pai, {x, y, alt, pose, esc, flip, visivel})
//   z.pose(t, "rindo")                     troca de pose com antecipação e pulinho
//   z.mover(t, dur, {x, y, esc, rot, op}, ease)     interpola até o alvo (rel: true → alvo relativo ao valor atual)
//   z.entrar(t, "direita"|"esquerda"|"baixo"|"pop")  /  z.sair(t, "direita"|"esquerda"|"baixo"|"pop")
//   z.virar(t)                             espelha (olhar para o outro lado)
//   z.sumir(t) / z.aparecer(t, {x, y})     troca instantânea (use junto com nuvemPoof nas transformações)
//   z.gesto(t, "pulo"|"comemora"|"nega"|"concorda"|"inclina"|"tremer"|"enfase"|"susto")
//   z.falar("cena")                        micro-movimento em cada palavra falada na cena (vida na fala)
//   z.passosDePombo(t, n, dist, periodo)   anda em "trava e avança" (imitação do pombo)
//   z.segurar(el, "apresentando_direita")  prende um elemento numa âncora (mão) da pose
//   z.estado(t)                            estado calculado (usado nos testes)
const GESTOS = {
  pulo: { dur: 0.45, f: (p) => ({ dy: -70 * Math.sin(Math.PI * p), sy: 1 + 0.05 * Math.sin(Math.PI * p) }) },
  comemora: { dur: 0.9, f: (p) => ({ dy: -55 * Math.abs(Math.sin(2 * Math.PI * p)), rot: 4 * Math.sin(4 * Math.PI * p) }) },
  nega: { dur: 0.7, f: (p) => ({ rot: 5 * Math.sin(6 * Math.PI * p) * (1 - p) }) },
  concorda: { dur: 0.55, f: (p) => ({ dy: 12 * Math.abs(Math.sin(3 * Math.PI * p)) * (1 - p), sy: 1 - 0.02 * Math.sin(3 * Math.PI * p) }) },
  inclina: { dur: 0.8, f: (p) => ({ rot: -7 * Math.sin(Math.PI * p) }) },
  tremer: { dur: 0.5, f: (p) => ({ dx: 9 * Math.sin(48 * p) * (1 - p) }) },
  enfase: { dur: 0.35, f: (p) => ({ sx: 1 + 0.06 * Math.sin(Math.PI * p), sy: 1 + 0.06 * Math.sin(Math.PI * p) }) },
  susto: { dur: 0.5, f: (p) => ({ dy: -40 * Math.sin(Math.PI * clamp(p * 1.6)), sy: 1 + 0.08 * Math.sin(Math.PI * clamp(p * 1.6)) }) },
  bica: { dur: 0.3, f: (p) => ({ rot: -6 * Math.sin(Math.PI * p), dx: -16 * Math.sin(Math.PI * p) }) },   // inclina para a frente e volta (imitar o pombo)
};
const ENTRADAS = { direita: { x: 700 }, esquerda: { x: -700 }, baixo: { y: 900 }, pop: { esc: 0.001 } };

function ator(pai, o = {}) {
  const alt = o.alt ?? 900, w = alt * POSE_W / POSE_H, s = alt / POSE_H;
  const raiz = h("div", `left:0; top:0; width:${w.toFixed(1)}px; height:${alt}px; transform-origin:50% 100%`, "", pai, "pers ator");
  const corpo = h("div", "", "", raiz, "corpo"), imgs = {};
  const m = DADOS.marca || {}, maos = m.maos || {};
  const usar = (p) => { if (!imgs[p]) { const im = h("img", "opacity:0", null, corpo); im.src = `${m.poses_url}/${m.prefixo_pose || ""}${p}.${m.extensao_pose || "png"}`; imgs[p] = im; } };
  const extra = h("div", "position:absolute; inset:0", "", corpo);
  const ini = { x: o.x ?? 0, y: o.y ?? 0, esc: o.esc ?? 1, rot: o.rot ?? 0, op: o.visivel === false ? 0 : 1, flip: o.flip ? -1 : 1 };
  const poses = [[-1e9, o.pose || "apresentando"]]; usar(poses[0][1]);
  const movs = [], gestos = [], falas = [], fase = o.fase ?? 0;
  let resolvido = false;
  const resolver = () => {                     // valor de partida de cada movimento = estado no instante em que ele começa
    movs.sort((a, b) => a.t0 - b.t0);
    movs.forEach((mv, i) => { const v = avaliar(mv.t0, i); mv.de = v;
      mv.alvo = {}; for (const k in mv.para) mv.alvo[k] = mv.rel && k !== "flip" ? v[k] + mv.para[k] : mv.para[k]; });
    poses.sort((a, b) => a[0] - b[0]); resolvido = true;
  };
  const avaliar = (t, ate = movs.length) => { const v = Object.assign({}, ini);
    for (let i = 0; i < ate; i++) { const mv = movs[i]; if (t < mv.t0) continue;
      const p = mv.dur > 0 ? clamp((t - mv.t0) / mv.dur) : 1, e = mv.ease(p);
      for (const k in mv.alvo) v[k] = k === "flip" ? (p >= 0.5 ? mv.alvo[k] : mv.de[k]) : lerp(mv.de[k], mv.alvo[k], e); }
    return v; };
  const API = {
    raiz, corpo, extra, s, w, alt,
    pose(t0, nome) { usar(nome); poses.push([t0, nome]); som(t0, "pop", { vol: 0.25 }); return API; },
    mover(t0, dur, para, ease = easeIO, rel = false) { movs.push({ t0, dur, para, ease, rel }); return API; },
    entrar(t0, de = "direita", dur = 0.5) {
      const off = ENTRADAS[de]; for (const k in off) ini[k] = k === "esc" ? off[k] : ini[k] + off[k];
      const alvo = {}; for (const k in off) alvo[k] = k === "esc" ? (o.esc ?? 1) : (k === "x" ? (o.x ?? 0) : (o.y ?? 0));
      ini.op = 0; movs.push({ t0, dur: 0, para: { op: 1 }, ease: (p) => p, rel: false });     // invisível até entrar
      movs.push({ t0, dur, para: alvo, ease: de === "pop" ? volta : easeOut, rel: false });
      som(t0, de === "pop" ? "pop" : "whoosh", { vol: 0.28, dur: 0.35 }); return API; },
    sair(t0, para = "direita", dur = 0.4) {
      const off = ENTRADAS[para]; movs.push({ t0, dur, para: Object.assign({}, off, para === "pop" ? { op: 0 } : {}), ease: (p) => p * p, rel: para !== "pop" });
      som(t0, "whoosh", { vol: 0.25, dur: 0.3 }); return API; },
    virar(t0) { movs.push({ t0, dur: 0.12, para: { flip: -1 }, ease: (p) => p, rel: false, virar: true }); return API; },
    sumir(t0) { movs.push({ t0, dur: 0, para: { op: 0 }, ease: (p) => p, rel: false }); return API; },          // some na hora (transformação)
    aparecer(t0, onde = {}) { movs.push({ t0, dur: 0, para: Object.assign({ op: 1 }, onde), ease: (p) => p, rel: false }); return API; },
    gesto(t0, nome, dur) { gestos.push({ t0, nome, dur: dur ?? GESTOS[nome].dur }); return API; },
    falar(cena, forca = 1) { const c = C[cena]; if (c) c.palavras.forEach((p) => falas.push([c.ini + p.t, forca])); return API; },
    passosDePombo(t0, n, dist, periodo = 0.5, segura = 0.62) {
      for (let k = 0; k < n; k++) movs.push({ t0: t0 + k * periodo + periodo * segura, dur: periodo * (1 - segura), para: { x: dist }, ease: easeIO, rel: true });
      return API; },
    ancora(nome) { const a = maos[nome] || [POSE_W / 2, POSE_H / 2]; return [a[0] * s, a[1] * s]; },
    segurar(el, nome) { const [ax, ay] = API.ancora(nome); el.style.position = "absolute"; el.style.left = `${ax.toFixed(1)}px`; el.style.top = `${ay.toFixed(1)}px`;
      el.style.transform = "translate(-50%, -100%)"; extra.appendChild(el); return API; },
    estado(t) {
      if (!resolvido) resolver();
      const v = avaliar(t);
      // "virar" alterna o lado a cada chamada (mantém o sinal relativo)
      let flip = ini.flip; movs.forEach((mv) => { if (mv.virar && t >= mv.t0 + 0.06) flip *= -1; }); v.flip = flip;
      let k = 0; poses.forEach(([t0], i) => { if (t >= t0) k = i; });
      const ad = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
      gestos.forEach((g) => { const p = (t - g.t0) / g.dur; if (p <= 0 || p >= 1) return; const r = GESTOS[g.nome].f(p);
        ad.dx += r.dx || 0; ad.dy += r.dy || 0; ad.rot += r.rot || 0; ad.sx *= r.sx || 1; ad.sy *= r.sy || 1; });
      falas.forEach(([tw, f]) => { const q = (t - tw) / 0.16; if (q <= 0 || q >= 1) return; const b = Math.sin(Math.PI * q) * f;
        ad.dy -= 6 * b; ad.sy *= 1 + 0.014 * b; ad.rot += 0.8 * b * Math.sin(tw * 7); });
      const tp = poses[k][0], pp = k > 0 ? clamp((t - tp) / 0.3) : 1, ante = k > 0 ? clamp((tp - t + 0.1) / 0.1) : 0;
      const pulo = k > 0 ? Math.sin(Math.PI * pp) : 0, resp = Math.sin(t * 2.4 + fase);
      return Object.assign(v, { pose: poses[k][1], dy: ad.dy - 22 * pulo, dx: ad.dx, rot: v.rot + ad.rot + 1.2 * Math.sin(t * 1.15 + fase),
        sx: ad.sx * (1 + 0.045 * pulo + 0.004 * resp), sy: ad.sy * (1 - 0.025 * pulo + 0.011 * resp - 0.03 * ante) });
    },
  };
  anim((t) => { const e = API.estado(t);
    for (const p in imgs) imgs[p].style.opacity = p === e.pose ? "1" : "0";
    raiz.style.opacity = clamp(e.op).toFixed(3);
    // "" (herda) e não "visible": um filho com visibility:visible apareceria mesmo com a cena-mãe escondida
    raiz.style.visibility = e.op <= 0.001 || e.esc <= 0.002 ? "hidden" : "";
    raiz.style.transform = `translate(${(e.x - w / 2 + e.dx).toFixed(1)}px, ${(e.y - alt + e.dy).toFixed(1)}px) rotate(${e.rot.toFixed(2)}deg) scale(${(e.flip * e.esc * e.sx).toFixed(4)}, ${(e.esc * e.sy).toFixed(4)})`; });
  return API;
}

// nuvem de "puf" (transformações): partículas determinísticas em volta de (x, y) no pai, no instante t0
// nuvem densa: bolas sobrepostas com contorno + miolo branco (some com as linhas de dentro) → silhueta de nuvem; cresce rápido
// (cobre a troca), sobe um pouco e encolhe até sumir em 0,6 s
function nuvemPoof(pai, x, y, t0, tam = 1) {
  const sv = svg("svg", { width: 700, height: 700, viewBox: "-350 -350 700 700" }, pai);
  sv.style.cssText = `position:absolute; left:${x - 350}px; top:${y - 350}px; overflow:visible; pointer-events:none; z-index:20`;
  const r = sorte(Math.round(x * 7 + y)), bolas = [], g = svg("g", {}, sv);
  for (let i = 0; i < 13; i++) { const a = (i / 13) * 2 * Math.PI + r() * 0.5;
    bolas.push({ c: svg("circle", { r: 1, fill: "#fff", stroke: L, "stroke-width": 6 }, g), a, d: (60 + r() * 70) * tam, rr: (52 + r() * 30) * tam }); }
  const miolo = svg("circle", { r: 1, fill: "#fff" }, g);
  const estrela = svg("polygon", { points: "0,-70 18,-18 70,-14 28,16 42,68 0,38 -42,68 -28,16 -70,-14 -18,-18", fill: COR.fundo, stroke: L, "stroke-width": 6 }, sv);
  anim((t) => { const p = (t - t0) / 0.6; const vis = p > 0 && p < 1; sv.style.visibility = vis ? "" : "hidden"; if (!vis) return;
    const k = volta(clamp(p / 0.28)) * (1 - easeIO(clamp((p - 0.45) / 0.55))), sobe = -40 * p;
    bolas.forEach((b) => { const d = b.d * (0.5 + 0.7 * easeOut(p));
      b.c.setAttribute("cx", (Math.cos(b.a) * d).toFixed(1)); b.c.setAttribute("cy", (Math.sin(b.a) * d * 0.85 + sobe).toFixed(1));
      b.c.setAttribute("r", Math.max(0.1, b.rr * k).toFixed(1)); });
    miolo.setAttribute("cy", sobe.toFixed(1)); miolo.setAttribute("r", Math.max(0.1, 100 * tam * k).toFixed(1));
    estrela.setAttribute("transform", `translate(0,${sobe.toFixed(1)}) scale(${Math.max(0.001, tam * 1.3 * Math.sin(Math.PI * clamp(p * 2.2))).toFixed(3)}) rotate(${(p * 120).toFixed(1)})`); });
  som(t0, "poof", { vol: 0.55 });
  return sv;
}
// aparece/some com pulinho (para qualquer elemento: SVG <g> ou div), entre t0 e t1
function presenca(el, t0, t1 = 1e9, o = {}) {
  const isSvg = el instanceof SVGElement;
  anim((t) => { const a = volta(clamp((t - t0) / (o.dur ?? 0.35))), b = clamp((t - t1) / 0.16), k = a * (1 - b);
    if (isSvg) { el.setAttribute("opacity", k > 0.001 ? 1 : 0); el.style.transformBox = "fill-box"; el.style.transformOrigin = "50% 100%"; el.style.transform = `scale(${Math.max(0.001, k).toFixed(4)})`; }
    else { el.style.opacity = k > 0.001 ? 1 : 0; el.style.scale = Math.max(0.001, k).toFixed(4); } });
}

// ---- estilo base (fonte local, cores da marca, peças comuns)
function estiloBase() {
  const m = DADOS.marca || {}; COR = Object.assign(COR, m.cores || {});
  const fontCSS = m.fonte_url ? `@font-face { font-family: "Baloo 2"; src: url("${m.fonte_url}") format("truetype"); font-weight: 400 800; font-display: block; }` : "";
  const css = `
  ${fontCSS}
  :root { --fundo: ${COR.fundo}; --tinta: ${COR.tinta}; --destaque: ${COR.destaque}; --alerta: ${COR.alerta}; --azul: ${COR.azul}; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${TL.dados.plataforma.largura}px; height: ${TL.dados.plataforma.altura}px; overflow: hidden; background: var(--fundo); font-family: "Baloo 2", Arial, sans-serif; color: var(--tinta); -webkit-font-smoothing: antialiased; }
  #palco { position: absolute; inset: 0; overflow: hidden; background: radial-gradient(1000px 1000px at 50% 42%, ${m.fundo_claro || "#FFE24D"} 0%, var(--fundo) 55%, ${m.fundo_escuro || "#F7C200"} 100%); }
  #pontos { position: absolute; left: -68px; top: -68px; right: -68px; bottom: -68px; z-index: 0; background-image: radial-gradient(rgba(28,42,107,.09) 3.2px, transparent 3.8px); background-size: 34px 34px; }
  #raios { position: absolute; left: 0; top: 0; z-index: 0; }
  #cenas { position: absolute; inset: 0; z-index: 2; }
  .cena { position: absolute; inset: 0; transform-origin: 540px 860px; }
  .titulo { position: absolute; left: 20px; right: 20px; text-align: center; font-weight: 800; line-height: .92; letter-spacing: -1px; color: var(--tinta); white-space: nowrap; }
  .cartao { position: absolute; border-radius: 44px; overflow: hidden; background: #fff; box-shadow: 0 0 0 8px var(--tinta), 14px 18px 0 8px rgba(28,42,107,.22); }
  .chip { display: inline-flex; align-items: center; gap: 12px; padding: 6px 26px 0; height: 64px; border-radius: 999px; font-weight: 800; font-size: 34px; white-space: nowrap; }
  .chip.azul { background: var(--tinta); color: #fff; } .chip.branco { background: #fff; color: var(--tinta); box-shadow: 0 0 0 5px var(--tinta); }
  .chip.laranja { background: var(--destaque); color: #fff; box-shadow: 0 0 0 5px var(--tinta); } .chip.verde { background: ${COR.verde}; color: #fff; box-shadow: 0 0 0 5px var(--tinta); }
  .carimbo { position: relative; display: inline-block; padding: 12px 36px 0; border-radius: 24px; background: var(--alerta); color: #fff; font-weight: 800; font-size: 88px; line-height: 1.05; white-space: nowrap; box-shadow: 0 0 0 8px #fff, 0 0 0 15px var(--tinta), 14px 18px 0 15px rgba(28,42,107,.25); }
  .sombra { text-shadow: 5px 6px 0 var(--tinta); }
  .pers { position: absolute; } .pers .corpo { position: absolute; inset: 0; transform-origin: 50% 100%; } .pers img { position: absolute; left: 0; top: 0; width: 100%; height: 100%; }
  .peca { position: absolute; }
  .tag { position: absolute; padding: 6px 18px 2px; border-radius: 14px; background: rgba(28,42,107,.88); color: #fff; font-weight: 800; font-size: 28px; white-space: nowrap; }
  #marca { position: absolute; z-index: 5; left: 60px; top: 150px; display: flex; align-items: center; gap: 16px; padding: 8px 30px 8px 8px; border-radius: 999px; background: var(--tinta); color: #fff; font-weight: 800; font-size: 36px; box-shadow: 8px 10px 0 rgba(28,42,107,.22); }
  #marca img { width: 64px; height: 64px; border-radius: 50%; object-fit: cover; box-shadow: 0 0 0 4px var(--fundo); } #marca b { padding-top: 5px; }
  #leg { position: absolute; z-index: 6; left: 0; right: 0; top: ${(TL.dados.plataforma.zonas_seguras || {}).legenda_y || 1330}px; height: 130px; }
  #leg .bl { position: absolute; left: 0; right: 0; top: 0; text-align: center; }
  #leg .caixa { display: inline-block; padding: 8px 30px 0; border-radius: 32px; background: var(--tinta); box-shadow: 10px 12px 0 rgba(28,42,107,.25); white-space: nowrap; }
  #leg span { display: inline-block; margin: 0 .2em; font-size: 74px; font-weight: 800; color: #fff; line-height: 108px; text-transform: uppercase; }
  #leg span.agora { color: var(--fundo); }
  #fim { position: absolute; inset: 0; z-index: 7; opacity: 0; } #capa { position: absolute; inset: 0; z-index: 9; display: none; }`;
  h("style", "", css, document.head);
}

function montarPalco() {
  const W = TL.dados.plataforma.largura, H = TL.dados.plataforma.altura;
  document.body.innerHTML = `<div id="palco"><div id="pontos"></div><svg id="raios" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"></svg>
    <div id="cenas"></div><div id="marca"><img id="marcaImg"><b id="marcaNome"></b></div><div id="leg"></div><div id="fim"></div><div id="capa"></div></div>`;
  const m = DADOS.marca || {};
  document.getElementById("marcaImg").src = m.retrato_url || ""; document.getElementById("marcaNome").textContent = (m.nome || "").toUpperCase();
  T.raios = svg("g", {}, document.getElementById("raios"));
  for (let i = 0; i < 18; i++) { const a0 = (i / 18) * 2 * Math.PI, a1 = a0 + Math.PI / 18, cx = W / 2, cy = H * 0.47;
    svg("path", { d: `M${cx} ${cy} L${(cx + 2400 * Math.cos(a0)).toFixed(1)} ${(cy + 2400 * Math.sin(a0)).toFixed(1)} L${(cx + 2400 * Math.cos(a1)).toFixed(1)} ${(cy + 2400 * Math.sin(a1)).toFixed(1)} Z`, fill: "rgba(255,255,255,.16)" }, T.raios); }
  T.pontos = document.getElementById("pontos"); T.marca = document.getElementById("marca");
}

// ---- legenda palavra por palavra: blocos de até ~16 letras, trava de largura (área livre dos botões do Instagram)
function montarLegendas() {
  const pai = document.getElementById("leg"), cores = (window.EPISODIO || {}).coresPalavras || {};
  const largMax = (TL.dados.plataforma.zonas_seguras || {}).legenda_largura_max || 860;
  for (const c of TL.cenas) {
    const toks = c.fala.split(/\s+/); let j = 0; const ws = [];
    for (const p of c.palavras) { const n = norm(p.w); if (!n) continue;
      let k = j; while (k < toks.length && k < j + 4 && norm(toks[k]) !== n && !norm(toks[k]).startsWith(n)) k++;
      let s = p.w, quebra = false; if (k < toks.length && k < j + 4) { s = toks[k]; quebra = /[,.?!;:]$/.test(toks[k]); j = k + 1; }
      ws.push({ t: c.ini + p.t, d: p.d, s: s.replace(/[,;:.]+$/, ""), n, quebra }); }
    const blocos = []; let gr = []; const letras = (a) => a.reduce((s, x) => s + x.s.length + 1, 0);
    ws.forEach((w, i) => { if (gr.length && letras(gr) + w.s.length > 16) { blocos.push(gr); gr = []; }
      gr.push(w); const prox = ws[i + 1];
      if (w.quebra) { blocos.push(gr); gr = []; return; }
      if (gr.length >= 3 || letras(gr) > 15) { if (prox && prox.quebra && prox.s.length <= 5 && letras(gr) + prox.s.length < 19) return; blocos.push(gr); gr = []; } });
    if (gr.length) blocos.push(gr);
    blocos.forEach((b) => { const g = h("div", "opacity:0", "", pai, "bl"), cx = h("div", "", "", g, "caixa");
      const spans = b.map((w) => { const sp = h("span", "", w.s, cx), cor = cores[w.n]; if (cor) sp.style.color = cor; return { sp, w, cor }; });
      const larg = cx.getBoundingClientRect().width;
      if (larg > largMax) spans.forEach((s) => { s.sp.style.fontSize = `${(74 * largMax / larg).toFixed(1)}px`; });
      const ult = b[b.length - 1]; LEG.push({ g, cx, spans, ini: b[0].t - 0.05, fimFala: ult.t + ult.d + 0.45, cena: c.cena }); });
  }
  LEG.forEach((b, i) => { const prox = LEG[i + 1]; b.fim = prox && prox.cena === b.cena ? prox.ini : Math.min(b.fimFala, C[b.cena].fim - 0.08); });
}

async function iniciar(tl) {
  TL = tl; DADOS = tl.dados || {}; TL.cenas.forEach((c) => { C[c.cena] = c; });
  estiloBase(); montarPalco();
  if (DADOS.marca && DADOS.marca.fonte_url) {
    try { await document.fonts.load("800 40px 'Baloo 2'"); await document.fonts.ready; } catch (e) { console.warn("fonte externa indisponível"); }
  }
  const E = window.EPISODIO, pai = document.getElementById("cenas");
  TL.cenas.forEach((c, i) => { const raiz = h("div", "", "", pai, "cena");
    if (!E.cenas[c.cena]) throw new Error(`a página não tem a cena '${c.cena}'`);
    E.cenas[c.cena](raiz, c);
    const tIn = i === 0 ? -10 : c.ini - 0.28; CENAS.push({ c, raiz, tIn }); if (i > 0) som(tIn, "whoosh", { dur: 0.4, vol: 0.24 }); });
  CENAS.forEach((k, i) => { k.tOut = CENAS[i + 1] ? CENAS[i + 1].tIn : 1e9; });
  const ult = TL.cenas[TL.cenas.length - 1]; T.fim = ult.ini + ult.dur + 0.35;
  montarLegendas();
  T.fimBlocos = E.fim ? E.fim(document.getElementById("fim")) || [] : [];
  if (E.capa) E.capa(document.getElementById("capa"));
  som(T.fim + 0.15, "whoosh", { dur: 0.45, vol: 0.3 });
  await Promise.all([...document.images].map((im) => im.decode().catch(() => console.warn("imagem não carregou: " + im.src))));
  EVENTOS.sort((a, b) => a.t - b.t);
  await render(0);
  return EVENTOS;
}

async function render(t) {
  const capa = t < 0;
  document.getElementById("capa").style.display = capa ? "block" : "none";
  ["cenas", "leg", "fim", "marca"].forEach((id) => { document.getElementById(id).style.display = capa ? "none" : ""; });
  const W = TL.dados.plataforma.largura, H = TL.dados.plataforma.altura;
  T.raios.setAttribute("transform", `rotate(${(t * 3.5).toFixed(2)} ${W / 2} ${H * 0.47})`);
  T.pontos.style.transform = `translate(${(frac(t * 0.3) * 34).toFixed(1)}px, ${(frac(t * 0.2) * 34).toFixed(1)}px)`;
  const qf = clamp((t - T.fim) / 0.45);
  CENAS.forEach((k, i) => {
    const ultima = i === CENAS.length - 1;
    const pe = k.tIn < 0 ? 1 : clamp((t - k.tIn) / 0.45), px = ultima ? qf : clamp((t - k.tOut) / 0.34);
    if (capa || pe <= 0 || px >= 1) { k.raiz.style.visibility = "hidden"; return; }
    k.raiz.style.visibility = "visible";
    const ee = easeOut(pe), ex = easeIO(px);
    const kb = 1 + 0.03 * clamp((t - Math.max(0, k.tIn)) / Math.max(3, k.c.dur + 1));      // câmera sempre andando
    k.raiz.style.opacity = (Math.min(1, pe * 1.6) * (1 - ex)).toFixed(3);
    k.raiz.style.transform = `translate(${(6 * Math.sin(t * 0.6 + i) - 90 * ex).toFixed(2)}px, ${(70 * (1 - ee)).toFixed(1)}px) scale(${(kb * (0.96 + 0.04 * ee)).toFixed(4)})`;
    const b = 9 * (1 - ee) + 8 * ex; k.raiz.style.filter = b > 0.2 ? `blur(${b.toFixed(2)}px)` : "none";
  });
  for (const f of A) f(t);
  T.marca.style.opacity = (1 - qf).toFixed(3);
  T.marca.style.transform = `translateY(${(3 * Math.sin(t * 1.3)).toFixed(1)}px)`;
  LEG.forEach((b) => { if (t < b.ini || t >= b.fim || t >= T.fim) { b.g.style.opacity = 0; return; }
    b.g.style.opacity = 1; b.cx.style.transform = `scale(${(0.88 + 0.12 * volta(clamp((t - b.ini) / 0.22))).toFixed(3)})`;
    let ativa = -1; b.spans.forEach((s, i) => { if (s.w.t <= t + 0.03) ativa = i; });
    b.spans.forEach((s, i) => { const q = clamp((t - s.w.t + 0.03) / 0.12); s.sp.style.opacity = (0.45 + 0.55 * q).toFixed(3);
      s.sp.classList.toggle("agora", i === ativa && !s.cor); s.sp.style.transform = i === ativa ? "scale(1.04)" : ""; }); });
  document.getElementById("fim").style.opacity = qf.toFixed(3);
  T.fimBlocos.forEach((b, i) => { const q = easeOut(clamp((t - T.fim - 0.1 - i * 0.12) / 0.45)); b.style.opacity = q.toFixed(3);
    b.style.transform = `translate(${(4 * Math.sin(t * 0.8 + i)).toFixed(2)}px, ${(34 * (1 - q) + 4 * Math.sin(t * 1.2 + i)).toFixed(2)}px)`; });
}
