// Personagem 3D: entra acenando, fala com gestos (visemas nos morph targets) e a câmera aproxima no rosto.
import { actor3d } from "/engine/web/characters/actor3d.js";
import { director } from "/engine/web/three/camera.js";
import { screenRect } from "/engine/web/lib/framing.js";
import { el, chip, ease, prog } from "/engine/web/lib/d2.js";
import { cenario, CORPO, CABECA } from "./cenario.js";

export default async function (ctx) {
  const { W, H, vertical } = ctx.layout;
  const set = cenario(ctx.root, { W, H });
  const tNome = ctx.cue("orbi", 1, 0.2), tEsq = ctx.cue("esqueleto", 1, 0.45), tRosto = ctx.cue("rosto", 1, 0.75);
  const ator = await actor3d(ctx, {
    parent: set.stage.scene,
    schedule: [{ t: ctx.ini - 0.4, clip: "acena" }, { t: tNome + 0.5, clip: "fala" }, { t: tEsq - 0.15, clip: "aponta" }, { t: tRosto - 0.3, clip: "fala" }, { t: ctx.fim - 0.7, clip: "comemora" }],
    emotions: [[0, "feliz"], [tEsq - 0.15, "curioso"], [tRosto, "feliz"]],
    look: [{ t: ctx.ini, v: [0, 0] }, { t: tEsq, v: [-12, -3] }, { t: tRosto, v: [0, 0] }],
  });
  const safe = vertical ? { x: 90, y: 470, w: 820, h: 780 } : { x: 460, y: 170, w: 1000, h: 700 };
  const cam = director([
    { t: ctx.ini - 0.3, points: CORPO, az: -22, el: 6, shot: "medio", fill: 0.86, safe },
    { t: tEsq - 0.2, points: CORPO, az: 6, el: 8, fill: 0.95, safe },
    { t: tRosto - 0.35, points: CORPO, az: 14, el: 7, fill: 0.97, safe },
    { t: tRosto + 0.4, points: CABECA, az: 4, el: 2, shot: "close", fill: 0.86, safe },
    { t: ctx.fim, points: CABECA, az: -6, el: 1, shot: "close", fill: 0.9, safe },
  ], { W, H, safe });
  const ui = el("div", "position:absolute;inset:0", "", ctx.root);
  const nome = chip(ui, "ORBI", { x: W / 2, y: vertical ? 340 : 100, size: vertical ? 92 : 72, bg: "#fff", color: "var(--tinta)", t0: tNome });
  const tags = chip(ui, "esqueleto · gestos · morph targets", { x: W / 2, y: vertical ? 440 : 200, size: vertical ? 38 : 34, bg: "var(--destaque)", t0: tEsq });
  ctx.subject("nome", nome.el);
  ctx.sfx(ctx.ini + 0.05, "brilho", { vol: 0.18 });
  ctx.sfx(tNome, "pop", { vol: 0.3 });
  ctx.sfx(tRosto - 0.3, "whoosh", { vol: 0.22, dur: 0.6 });
  let atual = cam(ctx.ini);
  return {
    render(t) {
      set.update(t);
      ator.update(t);
      atual = cam(t);
      set.stage.setCamera(atual);
      const dist = Math.hypot(...atual.pos.map((v, i) => v - atual.target[i]));
      set.stage.render({ focus: dist - 0.3, aperture: 26 * ease.inOut(prog(t, tRosto - 0.3, 0.7)) + 6, bloom: 0.5, ao: 0.6, vignette: 0.35 });
      nome.update(t, tRosto - 0.2);
      tags.update(t, tRosto - 0.2);
    },
    subjects(t) {
      if (t > tRosto - 0.35 && t < tRosto + 0.4) return [];
      return [{ name: t < tRosto ? "robô inteiro" : "cabeça do robô", rect: screenRect(t < tRosto ? CORPO : CABECA, atual, W, H), bleed: 0 }];
    },
  };
}
