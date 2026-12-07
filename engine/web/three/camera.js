// Diretor de câmera: planos descritos pela intenção (o que enquadrar, de onde, quanto ocupar) e movimentos entre eles.
// A distância é calculada para cada proporção de tela, dentro da área segura: o vertical não é um recorte do horizontal.
import { frame, screenRect, inside } from "../lib/framing.js";
import { ease, lerp, clamp } from "../lib/anim.js";

export const SHOTS = {
  geral: { fill: 0.55, fov: 32 },          // plano geral
  medio: { fill: 0.74, fov: 30 },          // plano médio
  close: { fill: 0.94, fov: 26 },          // close-up
  detalhe: { fill: 1.25, fov: 22 },        // extreme close-up (o assunto pode sangrar)
};

const LIMITS = { el: [-80, 89.5], fov: [15, 55] };

/**
 * keys = [{t, shot: "medio", points, az, el, fov?, fill?, safe?, up?, ease?}]
 * Cada key vira uma câmera enquadrada; entre duas keys a câmera interpola em coordenadas esféricas (órbita real, sem
 * atravessar o objeto). O movimento é função só de t.
 */
export function director(keys, { W, H, safe }) {
  const cams = keys.map((k) => {
    const shot = SHOTS[k.shot || "medio"];
    const el = clamp(k.el ?? 0, ...LIMITS.el), az = k.az ?? 0;
    const cam = frame(k.points, { az, el, fov: clamp(k.fov ?? shot.fov, ...LIMITS.fov), fill: k.fill ?? shot.fill, W, H, safe: k.safe || safe, up: k.up });
    const d = [0, 1, 2].map((i) => cam.pos[i] - cam.target[i]);
    return { t: k.t, az, el, dist: Math.hypot(...d), target: cam.target, fov: cam.fov, shift: cam.shift, up: k.up || [0, 1, 0], ease: k.ease || "inOut" };
  });
  const build = (c) => {
    const a = (c.az * Math.PI) / 180, e = (c.el * Math.PI) / 180;
    const pos = [c.target[0] + c.dist * Math.cos(e) * Math.sin(a), c.target[1] + c.dist * Math.sin(e), c.target[2] + c.dist * Math.cos(e) * Math.cos(a)];
    // perto da vista de cima, o "para cima" acompanha o azimute (evita giro brusco)
    const topness = clamp((c.el - 55) / 34);
    const up = [lerp(0, -Math.sin(a), topness), lerp(1, 0.001, topness), lerp(0, -Math.cos(a), topness)];
    return { pos, target: c.target, fov: c.fov, shift: c.shift, up, dist: c.dist };
  };
  return (t) => {
    if (t <= cams[0].t) return build(cams[0]);
    const last = cams[cams.length - 1];
    if (t >= last.t) return build(last);
    let i = 0;
    while (t >= cams[i + 1].t) i++;
    const a = cams[i], b = cams[i + 1], p = ease[b.ease]((t - a.t) / (b.t - a.t));
    const mix = (k) => lerp(a[k], b[k], p);
    const mixv = (k) => a[k].map((v, j) => lerp(v, b[k][j], p));
    return build({ az: mix("az"), el: mix("el"), dist: Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), p)), fov: mix("fov"),
      target: mixv("target"), shift: mixv("shift") });
  };
}

/** Verificação de enquadramento usada pelo QA: o conjunto de pontos está inteiro dentro da área segura? */
export function framingReport(name, points, cam, { W, H, safe }) {
  const rect = screenRect(points, cam, W, H);
  return { name, rect, ok: inside(rect, safe) };
}
