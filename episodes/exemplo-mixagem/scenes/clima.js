// Um clima de trilha: pede a seção musical da própria cena, toca um efeito na entrada e mostra barras que seguem o clima.
// As barras são ilustração, não um medidor do áudio real.
import { el, title } from "/engine/web/lib/d2.js";

const RITMO = { suspense: 1.6, contagem: 6.28, caos: 11, silencio: 0.7, comico: 6.28 };

export default async function (ctx) {
  const { W, vertical, contentBottom } = ctx.layout;
  el("div", `position:absolute;inset:0;background:${ctx.params.cor}`, "", ctx.root);
  const faixas = el("div", "position:absolute;left:-320px;top:-320px;right:-320px;bottom:-320px;background:repeating-linear-gradient(45deg,transparent 0 80px,rgba(255,255,255,.06) 80px 160px)", "", ctx.root);
  const head = title(ctx.root, ctx.params.nome, { x: 60, y: vertical ? 400 : 130, w: W - 120, size: vertical ? 150 : 110, color: "#fff", t0: ctx.ini });

  const largura = vertical ? 760 : 900, altura = vertical ? 420 : 300;
  const topo = Math.min(vertical ? 760 : 340, contentBottom - altura - 60);
  const caixa = el("div", `position:absolute;left:${W / 2 - largura / 2}px;top:${topo}px;width:${largura}px;height:${altura}px;display:flex;align-items:flex-end;justify-content:space-between`, "", ctx.root);
  const barras = Array.from({ length: 11 }, () => el("div", `width:${largura / 15}px;height:${altura}px;border-radius:24px;background:#fff;transform-origin:bottom`, "", caixa));
  ctx.subject("barras", caixa);

  ctx.sfx(ctx.ini, "__musica", { secoes: [[ctx.ini, ctx.fim, ctx.params.modo]] });
  ctx.sfx(ctx.ini + 0.05, ctx.params.efeito, { vol: 0.55 });

  const w = RITMO[ctx.params.modo], quieto = ctx.params.modo === "silencio";
  return { render(t) {
    head.update(t);
    faixas.style.transform = `translateX(${((t * 60) % 226).toFixed(2)}px)`;
    barras.forEach((b, i) => {
      const onda = Math.abs(Math.sin(t * w + i * 0.9));
      b.style.transform = `scaleY(${(quieto ? 0.08 + 0.05 * onda : 0.18 + 0.82 * onda).toFixed(4)})`;
    });
  } };
}
