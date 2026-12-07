// Motion design 2D: três cartões entram em cascata e um traço liga as técnicas.
import { el, canvasSvg, title, chip, drawPath, ring, ease, prog, clamp } from "/engine/web/lib/d2.js";

export default async function (ctx) {
  const { W, H, vertical } = ctx.layout;
  el("div", `position:absolute;inset:0;background:radial-gradient(circle at 50% 40%, ${ctx.brand.fundo_claro}, ${ctx.brand.fundo_escuro} 80%)`, "", ctx.root);
  const head = title(ctx.root, "UMA TÉCNICA\nPOR CENA", { x: 40, y: vertical ? 270 : 90, w: W - 80, size: vertical ? 112 : 96, color: "#fff", t0: 0, highlight: { CENA: "var(--destaque)" } });
  ctx.subject("título", head.el);
  const cards = [["2D", "motion design", "var(--azul)"], ["3D", "personagem e luz", "var(--destaque)"], ["2D + 3D", "híbrido", "var(--verde)"]];
  const size = vertical ? { w: 600, h: 196 } : { w: 460, h: 320 };
  const pos = vertical ? [[100, 580], [370, 810], [100, 1040]] : [[120, 440], [730, 560], [1340, 440]];
  const layer = canvasSvg(ctx.root, W, H);
  const centers = pos.map(([x, y]) => [x + size.w / 2, y + size.h / 2]);
  const link = drawPath(layer, `M${centers[0]} Q${vertical ? [880, 710] : [640, 420]} ${centers[1]} Q${vertical ? [200, 1000] : [1280, 760]} ${centers[2]}`,
    { color: "#fff", width: 9, t0: ctx.ini + 0.5, dur: 1.2, halo: "rgba(10,16,50,.4)" });
  const items = cards.map(([big, small, color], i) => {
    const t0 = ctx.ini + 0.15 + i * 0.4;
    const box = el("div", `left:${pos[i][0]}px;top:${pos[i][1]}px;width:${size.w}px;height:${size.h}px;display:flex;flex-direction:column;align-items:center;justify-content:center`, "", ctx.root, "cartao");
    el("div", `font-size:${vertical ? 96 : 110}px;font-weight:800;color:${color};line-height:1`, big, box);
    el("div", `font-size:${vertical ? 40 : 42}px;font-weight:700;color:var(--tinta)`, small, box);
    ctx.subject(`cartão ${big}`, box);
    ctx.sfx(t0, "pop", { vol: 0.25, nota: 72 + i * 4 });
    return { box, t0 };
  });
  const mark = ring(layer, { cx: centers[2][0], cy: centers[2][1], r: size.h * 0.72, color: "var(--verde)", width: 8, t0: ctx.cue("tecnica", 1, 0.75) });
  return {
    render(t) {
      head.update(t);
      for (const { box, t0 } of items) {
        const p = prog(t, t0, 0.45);
        box.style.opacity = clamp(p * 2).toFixed(3);
        box.style.transform = `translateY(${((1 - ease.back(p)) * 90).toFixed(2)}px) scale(${(0.9 + 0.1 * ease.out(p)).toFixed(4)})`;
      }
      link.update(t);
      mark.update(t);
    },
  };
}
