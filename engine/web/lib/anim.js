// Matemática de animação pura (sem DOM): testável com `node --test`. Tudo depende só dos argumentos.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, p) => a + (b - a) * p;
export const prog = (t, t0, dur) => (dur <= 0 ? (t >= t0 ? 1 : 0) : clamp((t - t0) / dur));
export const ease = {
  linear: (p) => clamp(p),
  in: (p) => clamp(p) ** 3,
  out: (p) => 1 - (1 - clamp(p)) ** 3,
  inOut: (p) => { p = clamp(p); return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2; },
  smooth: (p) => { p = clamp(p); return p * p * (3 - 2 * p); },
  smoother: (p) => { p = clamp(p); return p * p * p * (p * (p * 6 - 15) + 10); },
  back: (p) => { p = clamp(p); if (p === 0 || p === 1) return p; const c = 1.55; return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2; },
  elasticSoft: (p) => { p = clamp(p); if (p === 0 || p === 1) return p; return 1 - Math.exp(-6 * p) * Math.cos(9 * p); },
};
/** Progresso suavizado de t entre t0 e t0+dur. */
export const at = (t, t0, dur, fn = ease.out) => fn(prog(t, t0, dur));
/** Entra em t0 e sai em t1 (0..1). */
export const window01 = (t, t0, t1, dIn = 0.3, dOut = 0.25) => Math.min(ease.out(prog(t, t0, dIn)), 1 - ease.in(prog(t, t1 - dOut, dOut)));
/** Pulso 0→1→0 durante dur. */
export const pulse = (t, t0, dur) => { const p = (t - t0) / dur; return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p); };

/** Gerador pseudoaleatório com semente (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const catmull = (p0, p1, p2, p3, u) => {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
};
/**
 * Trilha de quadros-chave: keys = [{t, v: número|array, e?: nome da curva}]. Fora do intervalo mantém a ponta.
 * spline=true usa Catmull-Rom (movimento de câmera sem "quinas").
 */
export function track(keys, t, { spline = false } = {}) {
  if (!keys.length) throw new Error("trilha sem quadros-chave");
  const arr = Array.isArray(keys[0].v);
  const copy = (v) => (arr ? v.slice() : v);
  if (t <= keys[0].t) return copy(keys[0].v);
  const last = keys[keys.length - 1];
  if (t >= last.t) return copy(last.v);
  let i = 0;
  while (t >= keys[i + 1].t) i++;
  const a = keys[i], b = keys[i + 1];
  const u = (ease[b.e || "inOut"])((t - a.t) / (b.t - a.t));
  const mix = (pick) => {
    if (!spline) return lerp(pick(a.v), pick(b.v), u);
    const p0 = keys[Math.max(0, i - 1)], p3 = keys[Math.min(keys.length - 1, i + 2)];
    return catmull(pick(p0.v), pick(a.v), pick(b.v), pick(p3.v), u);
  };
  return arr ? a.v.map((_, k) => mix((v) => v[k])) : mix((v) => v);
}

export const norm = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
