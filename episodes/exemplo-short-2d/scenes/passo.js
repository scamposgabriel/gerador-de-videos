// Um passo: título em cascata, número grande (objeto principal, conferido pelo QA) e um traço que se desenha.
// Para ver o QA reprovar: python -m engine episodio episodes/exemplo-short-2d --param empurrar=900 --variante defeito
import { el, title, canvasSvg, drawPath } from "/engine/web/lib/d2.js";

export default async function (ctx) {
  const { W, vertical, contentBottom } = ctx.layout;
  el("div", "position:absolute;inset:0;background:var(--fundo)", "", ctx.root);
  const faixas = el("div", "position:absolute;left:-320px;top:-320px;right:-320px;bottom:-320px;background:repeating-linear-gradient(45deg,transparent 0 80px,rgba(255,255,255,.07) 80px 160px)", "", ctx.root);
  const topo = vertical ? 330 : 110;
  const head = title(ctx.root, ctx.params.titulo, { x: 60, y: topo, w: W - 120, size: vertical ? 104 : 84, color: "#fff", t0: ctx.ini });

  const lado = vertical ? 430 : 280;
  const x = W / 2 - lado / 2 + Number(ctx.params.empurrar || 0), y = Math.min(vertical ? 760 : 380, contentBottom - lado - 80);
  const numero = el("div", `position:absolute;left:${x}px;top:${y}px;width:${lado}px;height:${lado}px;border-radius:50%;background:var(--destaque);color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${lado * 0.6}px`, ctx.params.marca_do_passo, ctx.root);
  ctx.subject("numero", numero);

  const camada = canvasSvg(ctx.root, W, ctx.layout.H);
  const traco = drawPath(camada, `M${W / 2 - lado * 0.7} ${y + lado + 45} Q${W / 2} ${y + lado + 80} ${W / 2 + lado * 0.7} ${y + lado + 45}`, { color: "#fff", width: 12, t0: ctx.ini + 0.35, dur: 0.6 });
  ctx.sfx(ctx.ini + 0.1, "pop", { vol: 0.9 });

  return { render(t) {
    head.update(t);
    traco.update(t);
    faixas.style.transform = `translateX(${((t * 60) % 226).toFixed(2)}px)`;
    numero.style.transform = `translateY(${(14 * Math.sin(t * 2.4)).toFixed(2)}px) rotate(${(3 * Math.sin(t * 1.7)).toFixed(2)}deg)`;
  } };
}
