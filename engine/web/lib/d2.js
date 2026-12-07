// Componentes de motion design 2D (DOM + SVG). Cada componente devolve um objeto com update(t) puro em t.
import { clamp, ease, prog, lerp, pulse } from "./anim.js";

const NS = "http://www.w3.org/2000/svg";
export function el(tag, style, html, parent, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (style) e.style.cssText = style;
  if (html != null) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
}
export function svg(tag, attrs = {}, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
export function canvasSvg(parent, W, H) {
  const s = svg("svg", { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, parent);
  s.style.cssText = "position:absolute;left:0;top:0;overflow:visible";
  return s;
}

export function baseStyle(brand, layout) {
  const c = { fundo: "#FFD21A", tinta: "#1C2A6B", destaque: "#F27A1A", alerta: "#E8322B", azul: "#2F6FE0", verde: "#2E9B3E", ...(brand.cores || {}) };
  el("style", "", `
  :root{--fundo:${c.fundo};--tinta:${c.tinta};--destaque:${c.destaque};--alerta:${c.alerta};--azul:${c.azul};--verde:${c.verde}}
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${layout.W}px;height:${layout.H}px;overflow:hidden;background:#000;font-family:Marca,"Baloo 2",system-ui,sans-serif;color:var(--tinta);-webkit-font-smoothing:antialiased}
  #palco,#cenas,#overlay,#capa,.cena{position:absolute;inset:0;overflow:hidden}
  #overlay{z-index:30;pointer-events:none}#capa{z-index:60;display:none}
  .cena canvas{position:absolute;left:0;top:0;width:100%;height:100%}
  .titulo{position:absolute;font-weight:800;line-height:.98;letter-spacing:-.01em;text-align:center}
  .titulo .w{display:inline-block;white-space:nowrap;margin:0 .12em}
  .cartao{position:absolute;border-radius:40px;overflow:hidden;background:#fff;box-shadow:0 26px 60px rgba(10,16,50,.22),0 0 0 6px var(--tinta)}
  .chip{position:absolute;display:inline-block;padding:10px 28px 6px;border-radius:999px;font-weight:800;white-space:nowrap;line-height:1.15}
  .legenda{display:inline-block;padding:6px 26px 2px;border-radius:28px;background:var(--tinta);box-shadow:0 10px 30px rgba(8,12,40,.35);white-space:nowrap}
  .legenda span{display:inline-block;margin:0 .18em;font-weight:800;line-height:1.38;text-transform:uppercase}
  .selo{position:absolute;display:flex;align-items:center;gap:14px;padding:7px 26px 7px 7px;border-radius:999px;background:var(--tinta);color:#fff;font-weight:800;font-size:32px;box-shadow:0 8px 24px rgba(8,12,40,.3)}
  .selo img{width:58px;height:58px;border-radius:50%;object-fit:cover;background:var(--fundo)}.selo b{padding-top:4px}
  `, document.head);
}

/** Tipografia cinética: palavras entram em cascata. */
export function title(parent, text, { x = 0, y, w, size = 100, color = "var(--tinta)", t0 = 0, stagger = 0.07, shadow = "", highlight = {} } = {}) {
  const box = el("div", `left:${x}px;top:${y}px;width:${w}px;font-size:${size}px;color:${color};${shadow ? `text-shadow:${shadow}` : ""}`, "", parent, "titulo");
  const words = [];
  text.split("\n").forEach((line) => {
    const row = el("div", "", "", box);
    for (const word of line.split(" ")) {
      const s = el("span", "", word, row, "w");
      if (highlight[word]) s.style.color = highlight[word];
      words.push(s);
    }
  });
  return {
    el: box,
    update(t, tOut = Infinity) {
      words.forEach((s, i) => {
        const p = prog(t, t0 + i * stagger, 0.34), q = prog(t, tOut + i * 0.02, 0.2);
        s.style.opacity = (clamp(p * 2) * (1 - q)).toFixed(3);
        s.style.transform = `translateY(${((1 - ease.back(p)) * size * 0.45 - q * size * 0.3).toFixed(2)}px) rotate(${((1 - ease.out(p)) * (i % 2 ? 6 : -6)).toFixed(2)}deg)`;
      });
    },
  };
}

export function chip(parent, html, { x, y, size = 40, bg = "var(--tinta)", color = "#fff", t0 = 0, anchor = "center", border = "" } = {}) {
  const e = el("div", `left:${x}px;top:${y}px;font-size:${size}px;background:${bg};color:${color};${border ? `box-shadow:0 0 0 5px ${border}` : ""}`, html, parent, "chip");
  const tx = anchor === "center" ? "-50%" : anchor === "right" ? "-100%" : "0";
  return {
    el: e,
    update(t, tOut = Infinity) {
      const p = prog(t, t0, 0.32), q = prog(t, tOut, 0.2);
      e.style.visibility = p > 0 && q < 1 ? "" : "hidden";
      e.style.opacity = (clamp(p * 2.5) * (1 - q)).toFixed(3);
      e.style.transform = `translate(${tx},-50%) scale(${(0.6 + 0.4 * ease.back(p)).toFixed(4)})`;
    },
  };
}

/** Traço que se desenha (setas, chamadas, destaques). d = caminho SVG. */
export function drawPath(layer, d, { color = "#fff", width = 8, t0 = 0, dur = 0.45, head = false, dash = "", halo = "" } = {}) {
  const g = svg("g", {}, layer);
  const under = halo ? svg("path", { d, fill: "none", stroke: halo, "stroke-width": width + 8, "stroke-linecap": "round", "stroke-linejoin": "round" }, g) : null;
  const path = svg("path", { d, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" }, g);
  const L = path.getTotalLength();
  const tip = head ? svg("path", { d: `M${-width * 3} ${-width * 2} L0 0 L${-width * 3} ${width * 2}`, fill: "none", stroke: color, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" }, g) : null;
  return {
    el: g,
    update(t, tOut = Infinity) {
      const p = ease.inOut(prog(t, t0, dur));
      g.style.visibility = p > 0.001 ? "" : "hidden";
      g.style.opacity = (1 - prog(t, tOut, 0.2)).toFixed(3);
      for (const e of [under, path]) {
        if (!e) continue;
        if (dash && p >= 1) { e.setAttribute("stroke-dasharray", dash); e.setAttribute("stroke-dashoffset", "0"); continue; }
        e.setAttribute("stroke-dasharray", `${(L * p).toFixed(2)} ${L + 1}`);
      }
      if (tip) {
        const a = path.getPointAtLength(Math.max(0, L * p - 1)), b = path.getPointAtLength(L * p);
        tip.setAttribute("transform", `translate(${b.x},${b.y}) rotate(${(Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI})`);
      }
    },
  };
}

/** Gráfico de barras animado (dados reais passados pela cena; nunca invente números). */
export function bars(layer, data, { x, y, w, h, t0 = 0, color = "var(--azul)", label = "var(--tinta)", size = 40, max = null } = {}) {
  const top = max ?? Math.max(...data.map((d) => d.value));
  const g = svg("g", {}, layer), bw = w / data.length;
  const items = data.map((d, i) => {
    const rect = svg("rect", { x: x + i * bw + bw * 0.16, width: bw * 0.68, rx: 14, fill: d.color || color }, g);
    const name = svg("text", { x: x + i * bw + bw / 2, y: y + h + size * 1.3, "text-anchor": "middle", fill: label, "font-size": size, "font-weight": 800 }, g);
    name.textContent = d.label;
    const value = svg("text", { x: x + i * bw + bw / 2, "text-anchor": "middle", fill: label, "font-size": size, "font-weight": 800 }, g);
    return { rect, value, d, i };
  });
  svg("rect", { x, y: y + h, width: w, height: 6, rx: 3, fill: label }, g);
  return {
    el: g,
    update(t) {
      for (const it of items) {
        const p = ease.out(prog(t, t0 + it.i * 0.12, 0.6));
        const bh = Math.max(0.5, (h * it.d.value * p) / top);
        it.rect.setAttribute("y", (y + h - bh).toFixed(2));
        it.rect.setAttribute("height", bh.toFixed(2));
        it.value.setAttribute("y", (y + h - bh - 18).toFixed(2));
        it.value.textContent = it.d.text ?? Math.round(it.d.value * p);
        it.value.setAttribute("opacity", p > 0.05 ? 1 : 0);
      }
    },
  };
}

/** Anel de destaque pulsante. */
export function ring(layer, { cx, cy, r, color = "#fff", width = 9, t0 = 0 } = {}) {
  const c = svg("circle", { cx, cy, r, fill: "none", stroke: color, "stroke-width": width }, layer);
  const echo = svg("circle", { cx, cy, r, fill: "none", stroke: color, "stroke-width": width / 2 }, layer);
  return {
    el: c,
    update(t, tOut = Infinity) {
      const p = prog(t, t0, 0.4), on = p > 0 && t < tOut;
      c.style.visibility = echo.style.visibility = on ? "" : "hidden";
      c.setAttribute("r", (r * (1.6 - 0.6 * ease.back(p))).toFixed(2));
      const k = ((t - t0) % 0.9) / 0.9;
      echo.setAttribute("r", (r * (1 + 0.5 * k)).toFixed(2));
      echo.setAttribute("opacity", on && p >= 1 ? (0.7 * (1 - k)).toFixed(3) : 0);
    },
  };
}

export { clamp, ease, prog, lerp, pulse };
