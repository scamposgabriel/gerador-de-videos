// Liga o motor "cinema 3D" (um mundo só, várias câmeras) ao compositor do modo composicao.
//
// No episódio:   scenes/mundo.js
//   import { cena3d } from "/engine/web/cinema3d/adaptador.js";
//   export default (ctx) => cena3d(ctx, (episodio, TL) => {
//     const E = episodio({ chao, nomes });          // monta mundo e atores
//     return E.finalizar({ planos, mundo, ... });   // o retorno de finalizar é obrigatório
//   });
// No storyboard, as cenas seguidas com o mesmo `modulo` e `continua: true` compartilham este mundo.
//
// Dentro do mundo o tempo é LOCAL: 0 é o começo do grupo. TL.cenas[n].ini é o começo da VOZ da fala n (como no motor 3D).
import { episodio } from "./serie.js";

// Quanto a boca arredonda em cada visema do compositor (O/U arredondam; E/I alargam).
const REDONDO = { O: 0.85, U: 0.95, A: 0.35, E: 0.12, I: 0.08 };

/** Curva "redondo" (0..1) na mesma taxa da amplitude, a partir dos visemas (tempo absoluto) da fala. */
function curvaRedondo(c) {
  const v = c.visemas || [], fps = c.ampFps || 60, n = (c.amp || []).length, out = new Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const t = c.voz_ini + i / fps;
    while (k + 1 < v.length && v[k + 1][0] <= t) k++;
    out[i] = REDONDO[v[k]?.[1]] ?? 0.4;
  }
  return out;
}

/** Converte as falas do grupo para a linha do tempo que o motor 3D entende. */
export function linhaDoGrupo(falas, ini, fim) {
  return {
    total: +(fim - ini).toFixed(4),
    cenas: falas.map((c) => ({
      id: c.id, cena: `${c.cena}|${c.id}|${c.quem || c.params?.quem || "nar"}`, nome: c.cena, fala: c.fala,
      ini: +(c.voz_ini - ini).toFixed(4), dur: c.dur, palavras: c.palavras, amp: c.amp, ampFps: c.ampFps || 60, redondo: curvaRedondo(c),
    })),
  };
}

export async function cena3d(ctx, definir) {
  const { W, H, captionY, captionW } = ctx.layout;
  const canvas = document.createElement("canvas");
  canvas.dataset.webgl = "1";
  canvas.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;display:block";
  ctx.root.appendChild(canvas);
  const raiz = ctx.el("div", "position:absolute;inset:0;overflow:hidden", "", ctx.root);
  const TL = linhaDoGrupo(ctx.falas, ctx.ini, ctx.fim);
  const palco = { W, H, canvas, raiz, legenda: { y: captionY, largura: captionW } };
  const feito = await definir((opcoes = {}) => episodio(TL, opcoes, palco), TL, ctx);
  if (!feito || typeof feito.render !== "function") throw new Error("cinema3d: a função da cena precisa devolver E.finalizar(...)");

  for (const { t, som, secoes, ...resto } of feito.sons) {
    if (som === "__musica") ctx.sfx(ctx.ini, som, { secoes: secoes.map(([a, b, modo]) => [+(a + ctx.ini).toFixed(3), +(b + ctx.ini).toFixed(3), modo]) });
    else ctx.sfx(ctx.ini + t, som, resto);
  }
  return {
    render: (t) => feito.render(t - ctx.ini),
    subjects: (t) => feito.subjects(t - ctx.ini),
    relatorio: () => ({ motor: "cinema3d", ...feito.plano }),
  };
}
