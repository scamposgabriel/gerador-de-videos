// Dados de fala (puro, sem DOM): gatilhos por palavra, legendas, boca por visemas ou por amplitude.
import { clamp, lerp, norm } from "./anim.js";

/** Instante absoluto em que a n-ésima ocorrência de `palavra` é falada na cena; null se não existir. */
export function wordTime(cena, palavra, n = 1) {
  const alvo = norm(palavra);
  let k = 0;
  for (const w of cena.palavras || []) if (norm(w.w).startsWith(alvo) && ++k === n) return cena.voz_ini + w.t;
  return null;
}

/** Agrupa as palavras em blocos de legenda curtos; respeita a pontuação do texto original. */
export function captionBlocks(cena, { maxChars = 16, maxWords = 3 } = {}) {
  const toks = String(cena.fala || "").split(/\s+/).filter(Boolean);
  let j = 0;
  const words = [];
  for (const p of cena.palavras || []) {
    const n = norm(p.w);
    if (!n) continue;
    let k = j;
    while (k < toks.length && k < j + 4 && norm(toks[k]) !== n && !norm(toks[k]).startsWith(n)) k++;
    let text = p.w, brk = false;
    if (k < toks.length && k < j + 4) { text = toks[k]; brk = /[,.?!;:…]$/.test(text); j = k + 1; }
    words.push({ t: cena.voz_ini + p.t, d: p.d, text: text.replace(/[,;:.]+$/, ""), n, brk });
  }
  const blocks = [];
  let cur = [];
  const chars = (a) => a.reduce((s, x) => s + x.text.length + 1, -1);
  const flush = () => { if (cur.length) blocks.push(cur); cur = []; };
  for (const w of words) {
    if (cur.length && chars(cur) + 1 + w.text.length > maxChars) flush();
    cur.push(w);
    if (w.brk || cur.length >= maxWords) flush();
  }
  flush();
  return blocks.map((ws, i) => {
    const last = ws[ws.length - 1];
    const next = blocks[i + 1];
    return { words: ws, ini: ws[0].t - 0.06, fim: Math.min(next ? next[0].t - 0.06 : last.t + last.d + 0.5, cena.fim) };
  });
}

// Formas de boca (visemas). open = abertura vertical, wide = largura (1 = neutra), teeth/tongue = o que aparece.
export const VISEMES = {
  X: { open: 0.0, wide: 1.0, round: 0.0, teeth: 0.0, tongue: 0.0 },   // repouso
  P: { open: 0.0, wide: 0.92, round: 0.0, teeth: 0.0, tongue: 0.0 },  // p b m: lábios fechados
  F: { open: 0.16, wide: 0.96, round: 0.0, teeth: 1.0, tongue: 0.0 }, // f v: dentes no lábio
  T: { open: 0.26, wide: 1.02, round: 0.0, teeth: 0.7, tongue: 0.5 }, // t d n l: língua atrás dos dentes
  S: { open: 0.18, wide: 1.1, round: 0.0, teeth: 1.0, tongue: 0.0 },  // s z c(e) x ch j
  K: { open: 0.34, wide: 1.0, round: 0.0, teeth: 0.4, tongue: 0.2 },  // k g r(forte)
  A: { open: 1.0, wide: 1.04, round: 0.0, teeth: 0.6, tongue: 0.8 },  // a á ã
  E: { open: 0.6, wide: 1.16, round: 0.0, teeth: 0.8, tongue: 0.4 },  // e é ê
  I: { open: 0.3, wide: 1.2, round: 0.0, teeth: 1.0, tongue: 0.0 },   // i
  O: { open: 0.72, wide: 0.78, round: 1.0, teeth: 0.2, tongue: 0.3 }, // o ó ô
  U: { open: 0.38, wide: 0.62, round: 1.0, teeth: 0.0, tongue: 0.0 }, // u
};

const mixShape = (a, b, p) => Object.fromEntries(Object.keys(a).map((k) => [k, lerp(a[k], b[k], p)]));

/**
 * Boca no instante t a partir da trilha de visemas [[t0, codigo, forca]] (tempos absolutos, ordenados).
 * A transição começa um pouco antes de cada visema (coarticulação) e é função só de t.
 */
export function mouthFromVisemes(track, t, blend = 0.055) {
  if (!track || !track.length) return { ...VISEMES.X, code: "X" };
  let lo = 0, hi = track.length - 1, i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (track[m][0] <= t) { i = m; lo = m + 1; } else hi = m - 1; }
  const shape = (k) => {
    if (k < 0 || k >= track.length) return { ...VISEMES.X };
    const [, code, gain = 1] = track[k];
    const s = VISEMES[code] || VISEMES.X;
    return { ...s, open: s.open * gain };
  };
  const cur = shape(i);
  const code = i >= 0 ? track[i][1] : "X";
  const nextStart = i + 1 < track.length ? track[i + 1][0] : Infinity;
  if (nextStart - t < blend) return { ...mixShape(cur, shape(i + 1), clamp(1 - (nextStart - t) / blend)), code };
  return { ...cur, code };
}

/** FALLBACK declarado: boca só pela amplitude do áudio. Não é sincronia fonética. */
export function mouthFromAmplitude(amp, fps, voiceStart, t) {
  const x = (t - voiceStart) * fps;
  const i = Math.floor(x);
  const a = amp?.[i] || 0, b = amp?.[i + 1] || 0;
  const v = i < 0 ? 0 : clamp(lerp(a, b, x - i));
  return { open: v, wide: 1, round: 0, teeth: 0.4, tongue: v * 0.5, code: "amp" };
}

/** Boca de uma cena: usa visemas quando houver; senão a amplitude. */
export function mouthAt(cena, t) {
  if (cena.visemas?.length) return mouthFromVisemes(cena.visemas, t);
  return mouthFromAmplitude(cena.amp, cena.ampFps || 60, cena.voz_ini, t);
}

/** Piscadas determinísticas: 0 (aberto) a 1 (fechado). */
export function blinkAt(t, seed = 1) {
  const period = 2.9;
  const k = Math.floor(t / period);
  const jitter = ((Math.sin((k + seed) * 91.7) + 1) / 2) * 1.5;
  const t0 = k * period + 0.5 + jitter;
  const p = (t - t0) / 0.16;
  return p <= 0 || p >= 1 ? 0 : Math.sin(Math.PI * p);
}
