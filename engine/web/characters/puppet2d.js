// Personagem 2D por poses (arte oficial da marca) com atuação determinística: troca de pose com antecipação, gestos,
// respiração, reação à energia da voz e, SE a marca declarar camadas de boca/olhos, sincronia labial e piscadas.
// As imagens originais nunca são alteradas: boca e pálpebras são desenhadas em camadas separadas, por cima.
import { clamp, lerp, ease, prog, pulse } from "../lib/anim.js";
import { blinkAt } from "../lib/speech.js";
import { el, svg } from "../lib/d2.js";

export const GESTURES = {
  pulo: { dur: 0.45, f: (p) => ({ dy: -0.045 * Math.sin(Math.PI * p), sy: 1 + 0.045 * Math.sin(Math.PI * p) }) },
  enfase: { dur: 0.36, f: (p) => ({ sx: 1 + 0.05 * Math.sin(Math.PI * p), sy: 1 + 0.05 * Math.sin(Math.PI * p) }) },
  inclina: { dur: 0.9, f: (p) => ({ rot: -5.5 * Math.sin(Math.PI * p) }) },
  nega: { dur: 0.7, f: (p) => ({ rot: 4 * Math.sin(6 * Math.PI * p) * (1 - p) }) },
  concorda: { dur: 0.55, f: (p) => ({ dy: 0.01 * Math.abs(Math.sin(3 * Math.PI * p)) * (1 - p), sy: 1 - 0.018 * Math.sin(3 * Math.PI * p) }) },
  convida: { dur: 0.8, f: (p) => ({ rot: 3.5 * Math.sin(Math.PI * p), sx: 1 + 0.025 * Math.sin(Math.PI * p), sy: 1 + 0.025 * Math.sin(Math.PI * p) }) },
};

/** Energia média da voz em torno de t (suaviza a reação corporal). */
function voiceEnergy(cena, t) {
  if (!cena.amp) return 0;
  const fps = cena.ampFps || 60, c = Math.round((t - cena.voz_ini) * fps);
  let s = 0;
  for (let i = c - 5; i <= c + 5; i++) s += cena.amp[i] || 0;
  return clamp(s / 11);
}

const f = (v) => v.toFixed(2);

/** Caminho da boca aberta (coordenadas locais, centro 0,0). */
export function mouthPath(shape, base) {
  const w = base * shape.wide * (1 - 0.14 * shape.round);
  const h = base * (0.05 + 0.5 * shape.open);
  const x = w / 2;
  const corner = lerp(-h * 0.28, 0, shape.round);       // cantos sobem no sorriso, centralizam no "o"
  const top = lerp(-h * 0.22, -h * 0.68, shape.round);
  const bot = lerp(h * 1.0, h * 0.68, shape.round);
  const k = lerp(0.27, 0.46, shape.round);              // quão "redondo" é o contorno
  return { w, h, corner, top, bot,
    d: `M ${f(-x)} ${f(corner)} C ${f(-x * (1 - k))} ${f(top)} ${f(x * (1 - k))} ${f(top)} ${f(x)} ${f(corner)}`
      + ` C ${f(x * (1 - k * 0.6))} ${f(bot)} ${f(-x * (1 - k * 0.6))} ${f(bot)} ${f(-x)} ${f(corner)} Z` };
}

let uid = 0;
function mouthLayer(root, cfg, colors) {
  const g = svg("g", { transform: `translate(${cfg.centro[0]},${cfg.centro[1]}) rotate(${cfg.angulo || 0})` }, root);
  const id = `boca${uid++}`;
  const defs = svg("defs", {}, g);
  const blur = svg("filter", { id: `${id}b`, x: "-30%", y: "-30%", width: "160%", height: "160%" }, defs);
  svg("feGaussianBlur", { stdDeviation: cfg.suavizar ?? 5 }, blur);
  const clip = svg("clipPath", { id: `${id}c` }, defs), clipPath = svg("path", {}, clip);
  // "tampão" opcional de pele (personagens sem camada `fundo` gerada)
  if (cfg.tampao) {
    const p = cfg.tampao;                                // {dx, dy, rx, ry}
    svg("ellipse", { cx: p.dx || 0, cy: p.dy || 0, rx: p.rx, ry: p.ry, fill: cfg.pele, filter: `url(#${id}b)` }, g);
  }
  const move = svg("g", { transform: `translate(0,${cfg.dy || 0})` }, g);
  const hole = svg("path", { fill: colors.interior, stroke: colors.traco, "stroke-width": cfg.traco || 7, "stroke-linejoin": "round" }, move);
  const inner = svg("g", { "clip-path": `url(#${id}c)` }, move);
  const tongue = svg("ellipse", { fill: colors.lingua }, inner);
  const teeth = svg("rect", { fill: "#fff" }, inner);
  const rim = svg("path", { fill: "none", stroke: colors.traco, "stroke-width": cfg.traco || 7, "stroke-linejoin": "round" }, move);
  const closed = svg("path", { fill: "none", stroke: colors.traco, "stroke-width": (cfg.traco || 7) * 1.25, "stroke-linecap": "round" }, move);
  return (shape) => {
    const open = shape.open > 0.06;
    for (const e of [hole, inner, rim]) e.style.display = open ? "" : "none";
    closed.style.display = open ? "none" : "";
    const x = (cfg.largura * shape.wide * (1 - 0.14 * shape.round)) / 2;
    if (!open) {
      const s = lerp(cfg.largura * 0.16, 4, shape.round);
      closed.setAttribute("d", `M ${f(-x * 0.92)} ${f(-s * 0.45)} Q 0 ${f(s)} ${f(x * 0.92)} ${f(-s * 0.45)}`);
      return;
    }
    const m = mouthPath(shape, cfg.largura);
    hole.setAttribute("d", m.d); rim.setAttribute("d", m.d); clipPath.setAttribute("d", m.d);
    const th = m.h * 0.34 * shape.teeth;
    teeth.setAttribute("x", f(-m.w / 2)); teeth.setAttribute("width", f(m.w));
    teeth.setAttribute("y", f(Math.min(m.corner, m.top * 0.75) - 4)); teeth.setAttribute("height", f(Math.max(0, th - Math.min(0, m.corner) + 4)));
    tongue.setAttribute("cx", 0); tongue.setAttribute("cy", f(m.bot * 0.78));
    tongue.setAttribute("rx", f(m.w * 0.3)); tongue.setAttribute("ry", f(Math.max(1, m.h * 0.34 * (0.4 + shape.tongue))));
  };
}

/** Pálpebras: cada olho é uma elipse [cx, cy, rx, ry, ângulo] ou um contorno {path, box: [x0, y0, x1, y1]}. */
function eyelids(root, eyes, skin, line) {
  const parts = eyes.map((eye) => {
    const ellipse = Array.isArray(eye);
    const [cx, cy, rx, ry, ang = 0] = ellipse ? eye : [0, 0, 0, 0];
    const box = ellipse ? [-rx, -ry, rx, ry] : eye.box;
    const g = svg("g", ellipse ? { transform: `translate(${cx},${cy}) rotate(${ang})` } : {}, root);
    const id = `olho${uid++}`;
    const clip = svg("clipPath", { id }, svg("defs", {}, g));
    if (ellipse) svg("ellipse", { rx, ry }, clip); else svg("path", { d: eye.path }, clip);
    const inner = svg("g", { "clip-path": `url(#${id})` }, g);
    const lid = svg("rect", { x: box[0] - 4, width: box[2] - box[0] + 8, fill: skin }, inner);
    const edge = svg("path", { fill: "none", stroke: line, "stroke-width": 7, "stroke-linecap": "round" }, inner);
    return { g, lid, edge, box };
  });
  return (k) => parts.forEach(({ g, lid, edge, box: [x0, y0, x1, y1] }) => {
    g.style.display = k > 0.03 ? "" : "none";
    const h = y1 - y0, y = y0 + h * k;
    lid.setAttribute("y", f(y0 - 6)); lid.setAttribute("height", f(Math.max(0, y - y0 + 6)));
    const ye = Math.min(y, y1 - h * 0.28);                 // olho fechado: cílio visível dentro do contorno
    edge.setAttribute("d", `M ${f(x0 + 6)} ${f(ye)} Q ${f((x0 + x1) / 2)} ${f(ye + h * 0.2)} ${f(x1 - 6)} ${f(ye)}`);
    lid.setAttribute("height", f(Math.max(0, (k > 0.92 ? y1 + 6 : y) - y0 + 6)));
  });
}

/**
 * ator = puppet(ctx, {x, y (pés), height, flip, poses: [[t, nome]], gestures: [[t, nome]], enter: {t, from}, mouth, blink})
 */
export function puppet(ctx, o) {
  const brand = ctx.brand, rig = brand.personagem || {};
  const [PW, PH] = rig.tamanho_pose || brand.tamanho_pose || [941, 1672];
  const height = o.height, width = (height * PW) / PH, k = height / PH;
  const root = el("div", `position:absolute;left:0;top:0;width:${width}px;height:${height}px;transform-origin:50% 100%`, "", o.parent || ctx.root);
  const shadow = o.shadow === false ? null : el("div", `position:absolute;left:${o.x - width * 0.36}px;top:${o.y - height * 0.028}px;width:${width * 0.72}px;height:${height * 0.05}px;border-radius:50%;background:radial-gradient(closest-side,rgba(10,14,40,.34),rgba(10,14,40,0))`, "", o.parent || ctx.root);
  if (shadow) (o.parent || ctx.root).insertBefore(shadow, root);
  const seq = o.poses.slice().sort((a, b) => a[0] - b[0]);
  const wantMouth = (o.mouth ?? ctx.params.boca ?? false) && rig.boca;
  const wantBlink = (o.blink ?? ctx.params.piscar ?? false) && rig.olhos;
  const layers = {};
  for (const [, name] of seq) {
    if (layers[name]) continue;
    const box = el("div", "position:absolute;inset:0;opacity:0", "", root);
    const img = el("img", "position:absolute;width:100%;height:100%", null, box);
    img.src = `${brand.poses_url}/${brand.prefixo_pose || ""}${name}.${brand.extensao_pose || "png"}`;
    const layer = { box, mouth: null, lids: null };
    const mc = wantMouth && rig.boca.poses?.[name], eyes = wantBlink && rig.olhos.poses?.[name];
    if (mc || eyes) {
      const overlay = (src) => {
        const im = el("img", "position:absolute;left:0;top:0;width:100%;height:100%", null, box);
        im.src = `${brand.base_url}/${src}`;
      };
      if (mc?.fundo) overlay(mc.fundo);                  // pele que cobre a boca desenhada na pose original
      const s = svg("svg", { viewBox: `0 0 ${PW} ${PH}`, width: "100%", height: "100%" }, box);
      s.style.cssText = "position:absolute;left:0;top:0";
      if (eyes) layer.lids = eyelids(s, eyes, rig.olhos.pele, rig.olhos.traco || "#3a1c0e");
      if (mc) {
        layer.mouth = mouthLayer(s, { pele: rig.boca.pele, traco: rig.boca.traco_px, ...mc }, rig.boca.cores);
        if (mc.sobrepor) overlay(mc.sobrepor);          // recorte do próprio desenho à frente da boca (bigode, nariz)
      }
    }
    layers[name] = layer;
  }
  const gestures = o.gestures || [];
  const state = (t) => {
    let i = 0;
    seq.forEach(([t0], j) => { if (t >= t0) i = j; });
    const [t0, pose] = seq[i];
    const hop = i > 0 ? pulse(t, t0, 0.3) : 0;
    const anticip = i + 1 < seq.length ? clamp(1 - (seq[i + 1][0] - t) / 0.1) : 0;
    const g = { dx: 0, dy: 0, rot: 0, sx: 1, sy: 1 };
    for (const [tg, name] of gestures) {
      const G = GESTURES[name], p = (t - tg) / G.dur;
      if (p <= 0 || p >= 1) continue;
      const r = G.f(p);
      g.dy += r.dy || 0; g.rot += r.rot || 0; g.sx *= r.sx || 1; g.sy *= r.sy || 1;
    }
    const e = voiceEnergy(ctx.cena, t);
    const breath = Math.sin(t * 2.3);
    let x = o.x, y = o.y, scale = 1, op = 1;
    if (o.enter) {
      const p = prog(t, o.enter.t, o.enter.dur ?? 0.55), q = ease.back(p);
      if (o.enter.from === "baixo") y += (1 - q) * height * 0.7;
      if (o.enter.from === "esquerda") x -= (1 - q) * ctx.layout.W * 0.7;
      if (o.enter.from === "direita") x += (1 - q) * ctx.layout.W * 0.7;
      if (o.enter.from === "pop") scale = 0.4 + 0.6 * q;
      op = clamp(p * 3);
    }
    return { pose, x, y: y + g.dy * height - hop * height * 0.022 - e * height * 0.006, scale, op,
      rot: g.rot + 0.7 * Math.sin(t * 1.1) + e * 0.8 * Math.sin(t * 5.2),
      sx: g.sx * (1 + 0.032 * hop + 0.003 * breath - 0.004 * e),
      sy: g.sy * (1 - 0.018 * hop + 0.009 * breath + 0.012 * e - 0.025 * anticip) };
  };
  return {
    el: root, state, width, height, scaleToPose: k,
    update(t) {
      const s = state(t);
      for (const name in layers) {
        const l = layers[name], on = name === s.pose;
        l.box.style.opacity = on ? "1" : "0";
        if (!on) continue;
        l.mouth?.(ctx.mouth(t));
        l.lids?.(blinkAt(t));
      }
      root.style.opacity = s.op.toFixed(3);
      root.style.transform = `translate(${(s.x - width / 2).toFixed(2)}px,${(s.y - height).toFixed(2)}px) rotate(${s.rot.toFixed(3)}deg) scale(${((o.flip ? -1 : 1) * s.scale * s.sx).toFixed(5)},${(s.scale * s.sy).toFixed(5)})`;
      if (shadow) shadow.style.opacity = s.op.toFixed(3);
    },
  };
}
