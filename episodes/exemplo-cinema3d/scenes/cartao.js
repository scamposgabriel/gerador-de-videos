// Cartão 2D do exemplo: título e um destaque. Texto e posição vêm de params no storyboard.
import { el, title } from "/engine/web/lib/d2.js";

export default async function (ctx) {
  const { W, H, vertical, contentBottom } = ctx.layout;
  el("div", "position:absolute;inset:0;background:var(--fundo)", "", ctx.root);
  // faixas que deslizam devagar: sem movimento na tela inteira o QA técnico reprova por imagem parada (> 1 s)
  const faixas = el("div", "position:absolute;left:-320px;top:-320px;right:-320px;bottom:-320px;background:repeating-linear-gradient(45deg,transparent 0 80px,rgba(255,255,255,.07) 80px 160px)", "", ctx.root);
  const head = title(ctx.root, ctx.params.titulo, { x: 60, y: vertical ? 480 : 220, w: W - 120, size: vertical ? 96 : 88, color: "#fff", t0: ctx.ini });
  const lado = vertical ? 260 : 190;
  const selo = el("div", `position:absolute;left:${W / 2 - lado / 2}px;top:${Math.min(H * 0.56, contentBottom - lado - 40)}px;width:${lado}px;height:${lado}px;border-radius:50%;background:var(--destaque)`, "", ctx.root);
  ctx.subject("destaque", selo);
  ctx.sfx(ctx.ini + 0.15, "plim", { nota: 76, vol: 0.7 });
  return { render(t) {
    head.update(t);
    faixas.style.transform = `translateX(${((t * 60) % 226).toFixed(2)}px)`;      // 226 px = um período das faixas na horizontal
    selo.style.transform = `translateY(${(26 * Math.sin(t * 2.4)).toFixed(2)}px) scale(${(0.85 + 0.1 * Math.sin(t * 3)).toFixed(4)})`;
  } };
}
