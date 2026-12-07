// Matemática de enquadramento (pura, sem Three.js): posiciona a câmera para um conjunto de pontos caber numa área segura.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return scale(a, 1 / l); };

/** Base da câmera (direita, cima, frente) para quem olha de `pos` para `target`. */
export function basis(pos, target, up = [0, 1, 0]) {
  const f = unit(sub(target, pos));
  let r = cross(f, up);
  if (Math.hypot(...r) < 1e-6) r = cross(f, [0, 0, 1]);
  r = unit(r);
  return { r, u: cross(r, f), f };
}

/** Projeta um ponto para pixels (origem no canto superior esquerdo). z = distância à frente da câmera. */
export function project(p, cam, W, H) {
  const { r, u, f } = basis(cam.pos, cam.target, cam.up);
  const d = sub(p, cam.pos);
  const z = dot(d, f);
  const th = Math.tan((cam.fov * Math.PI) / 360);
  const nx = dot(d, r) / (z * th * (W / H)), ny = dot(d, u) / (z * th);
  const sx = cam.shift?.[0] || 0, sy = cam.shift?.[1] || 0; // deslocamento do centro óptico, em pixels
  return { x: ((nx + 1) / 2) * W + sx, y: ((1 - ny) / 2) * H + sy, z };
}

/** Direção da câmera a partir de azimute/elevação em graus (az 0 = +z; el 90 = de cima). */
export function direction(az, el) {
  const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  return [Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)];
}

/**
 * Enquadra `points` dentro do retângulo seguro `safe` {x, y, w, h} (pixels).
 * Devolve {pos, target, up, fov, shift}. fill = fração da área segura ocupada (0..1).
 */
export function frame(points, { az = 0, el = 0, fov = 30, W, H, safe, fill = 0.92, up = [0, 1, 0] }) {
  if (!points.length) throw new Error("enquadramento sem pontos");
  safe ||= { x: 0, y: 0, w: W, h: H };
  const lo = [0, 1, 2].map((i) => Math.min(...points.map((p) => p[i])));
  const hi = [0, 1, 2].map((i) => Math.max(...points.map((p) => p[i])));
  const center = [0, 1, 2].map((i) => (lo[i] + hi[i]) / 2);
  const dir = direction(az, el);
  const camAt = (d, target) => ({ pos: add(target, scale(dir, d)), target, up, fov, shift: [0, 0] });
  const bbox = (cam) => {
    const q = points.map((p) => project(p, cam, W, H));
    if (q.some((v) => v.z <= 0.01)) return null;
    return { x0: Math.min(...q.map((v) => v.x)), x1: Math.max(...q.map((v) => v.x)), y0: Math.min(...q.map((v) => v.y)), y1: Math.max(...q.map((v) => v.y)) };
  };
  let near = 1e-3, far = 1e4;
  for (let i = 0; i < 80; i++) {
    const d = Math.sqrt(near * far);
    const b = bbox(camAt(d, center));
    if (b && b.x1 - b.x0 <= safe.w * fill && b.y1 - b.y0 <= safe.h * fill) far = d; else near = d;
  }
  const cam = camAt(far, center);
  const b = bbox(cam);
  cam.shift = [safe.x + safe.w / 2 - (b.x0 + b.x1) / 2, safe.y + safe.h / 2 - (b.y0 + b.y1) / 2];
  return cam;
}

/** Retângulo ocupado pelos pontos na tela e se está inteiro dentro de `safe`. */
export function screenRect(points, cam, W, H) {
  const q = points.map((p) => project(p, cam, W, H));
  return { x0: Math.min(...q.map((v) => v.x)), y0: Math.min(...q.map((v) => v.y)), x1: Math.max(...q.map((v) => v.x)),
    y1: Math.max(...q.map((v) => v.y)), behind: q.some((v) => v.z <= 0) };
}
export const inside = (rect, safe, tol = 2) =>
  !rect.behind && rect.x0 >= safe.x - tol && rect.y0 >= safe.y - tol && rect.x1 <= safe.x + safe.w + tol && rect.y1 <= safe.y + safe.h + tol;

/** Pontos de uma esfera (para enquadrar objetos redondos). */
export function spherePoints(c, r) {
  const out = [];
  for (let i = -2; i <= 2; i++) {
    const e = (i * Math.PI) / 4;
    for (let j = 0; j < 12; j++) {
      const a = (j * Math.PI) / 6;
      out.push([c[0] + r * Math.cos(e) * Math.cos(a), c[1] + r * Math.sin(e), c[2] + r * Math.cos(e) * Math.sin(a)]);
    }
  }
  return out;
}
