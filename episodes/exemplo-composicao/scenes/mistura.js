// Híbrido: robô 3D aponta para um painel 2D que desenha a onda da PRÓPRIA narração (dado real do áudio, não decoração).
import { actor3d } from "/engine/web/characters/actor3d.js";
import { director } from "/engine/web/three/camera.js";
import { screenRect } from "/engine/web/lib/framing.js";
import { el, svg, title, chip, clamp } from "/engine/web/lib/d2.js";
import { cenario, CORPO } from "./cenario.js";

export default async function (ctx) {
  const { W, H, vertical } = ctx.layout;
  const set = cenario(ctx.root, { W, H });
  const ator = await actor3d(ctx, {
    parent: set.stage.scene,
    schedule: [{ t: ctx.ini - 0.4, clip: "aponta" }, { t: ctx.cue("camera", 1, 0.4), clip: "fala" }, { t: ctx.cue("palavra", 1, 0.8), clip: "comemora" }],
    emotions: [[0, "feliz"]],
    look: [{ t: ctx.ini, v: [0, 0] }],
  });
  const safe = vertical ? { x: 150, y: 830, w: 700, h: 440 } : { x: 90, y: 210, w: 640, h: 620 };
  const cam = director([
    { t: ctx.ini - 0.3, points: CORPO, az: -14, el: 9, fill: 0.9, safe },
    { t: ctx.fim, points: CORPO, az: 10, el: 6, fill: 0.95, safe },
  ], { W, H, safe });

  const box = vertical ? [70, 420, 860, 340] : [800, 270, 1010, 460];
  const painel = el("div", `left:${box[0]}px;top:${box[1]}px;width:${box[2]}px;height:${box[3]}px`, "", ctx.root, "cartao");
  ctx.subject("painel", painel);
  const head = title(ctx.root, "TUDO SEGUE A FALA", { x: vertical ? 40 : box[0], y: vertical ? 300 : 130, w: vertical ? W - 80 : box[2], size: vertical ? 82 : 80, color: "#fff", t0: ctx.ini + 0.1 });
  ctx.subject("título", head.el);
  const s = svg("svg", { width: box[2], height: box[3] }, painel);
  const amp = ctx.cena.amp, N = 56, larg = (box[2] - 80) / N, meio = box[3] * 0.46;
  const passo = Math.max(1, Math.floor(amp.length / N));
  const barras = Array.from({ length: N }, (_, i) => {
    const v = Math.max(...amp.slice(i * passo, (i + 1) * passo), 0.02);
    return { r: svg("rect", { x: 40 + i * larg, width: larg * 0.66, rx: larg * 0.3, y: meio - v * box[3] * 0.34, height: v * box[3] * 0.68, fill: "var(--azul)" }, s), t: ctx.cena.voz_ini + (i * passo) / ctx.cena.ampFps };
  });
  const cursor = svg("rect", { y: 40, width: 6, height: box[3] * 0.82 - 40, rx: 3, fill: "var(--destaque)" }, s);
  const marcas = ["legenda", "camera", "som"].map((p, i) => chip(ctx.root, { legenda: "legenda", camera: "câmera", som: "som" }[p],
    { x: box[0] + box[2] * (0.2 + 0.3 * i), y: box[1] + box[3], size: 42, bg: ["var(--azul)", "var(--destaque)", "var(--verde)"][i], t0: ctx.cue(p, 1, 0.2 + i * 0.2), border: "#fff" }));
  for (const p of ["legenda", "camera", "som"]) ctx.sfx(ctx.cue(p, 1, 0.3), "clique", { vol: 0.35 });
  let atual = cam(ctx.ini);
  return {
    render(t) {
      set.update(t);
      ator.update(t);
      atual = cam(t);
      set.stage.setCamera(atual);
      set.stage.render({ bloom: 0.5, ao: 0.6, vignette: 0.35 });
      head.update(t);
      const x = clamp((t - ctx.cena.voz_ini) / ctx.cena.dur);
      cursor.setAttribute("x", (40 + x * (box[2] - 86)).toFixed(2));
      for (const b of barras) b.r.setAttribute("opacity", b.t <= t ? 1 : 0.25);
      for (const m of marcas) m.update(t);
    },
    subjects: () => [{ name: "robô", rect: screenRect(CORPO, atual, W, H), bleed: 0 }],
  };
}
