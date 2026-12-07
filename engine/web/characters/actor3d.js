// Personagem 3D importado (GLB local): clipes por agenda com transição, rosto por morph targets (boca pelos visemas,
// piscadas, emoções), olhar da cabeça por cima da animação e recoloração pelos materiais. Tudo é função de t.
import * as THREE from "three";
import { loadModel, clipPlayer, setMorph } from "../three/assets.js";
import { blinkAt } from "../lib/speech.js";
import { clamp, ease, track } from "../lib/anim.js";

/** Nomes padrão; a marca pode trocar em personagem.yaml → modelo3d (para modelos com outras nomenclaturas). */
export const PADRAO_MODELO = {
  clipes: { parado: "parado", fala: "fala", acena: "acena", aponta: "aponta", pensa: "pensa", comemora: "comemora" },
  morfos: { abre: "abre", larga: "larga", redonda: "redonda", pisca: "pisca", feliz: "feliz", surpresa: "surpresa", levanta: "levanta", franze: "franze" },
  cabeca: "cabeca",
};

const EMOCOES = {
  neutro: { feliz: 0, surpresa: 0, levanta: 0, franze: 0, larga: 0 },
  feliz: { feliz: 0.85, surpresa: 0, levanta: 0.4, franze: 0, larga: 0.5 },
  surpreso: { feliz: 0, surpresa: 1, levanta: 1, franze: 0, larga: 0 },
  curioso: { feliz: 0, surpresa: 0.35, levanta: 0.8, franze: 0, larga: 0 },
  serio: { feliz: 0, surpresa: 0, levanta: 0, franze: 0.9, larga: 0 },
};

/** Converte a forma de boca (visemas) nos morph targets do modelo. */
export function mouthWeights(shape) {
  return { abre: clamp(shape.open), larga: clamp((shape.wide - 1) * 3.2), redonda: clamp(shape.round * (0.35 + shape.open)) };
}

/**
 * ator = await actor3d(ctx, {url, parent: stage.scene, schedule: [{t, clip}], emotions: [[t, nome]],
 *                            look: [{t, v: [guinada, inclinação] em graus}], colors: {pintura: "#...", destaque: "#..."}})
 */
export async function actor3d(ctx, o) {
  const cfg = ctx.brand.personagem?.modelo3d || {};
  const nomes = { clipes: { ...PADRAO_MODELO.clipes, ...cfg.clipes }, morfos: { ...PADRAO_MODELO.morfos, ...cfg.morfos }, cabeca: cfg.cabeca || PADRAO_MODELO.cabeca };
  const url = o.url || `${ctx.brand.base_url}/${cfg.arquivo}`;
  const { root, animations } = await loadModel(url);
  const colors = { ...cfg.cores, ...o.colors };
  const feitos = new Map();
  root.traverse((m) => {
    if (!m.isMesh || !colors[m.material.name]) return;
    if (!feitos.has(m.material.name)) {
      const novo = m.material.clone();
      novo.color.set(colors[m.material.name]);
      feitos.set(m.material.name, novo);
    }
    m.material = feitos.get(m.material.name);
  });
  const schedule = (o.schedule || [{ t: 0, clip: "parado" }]).map((s) => ({ ...s, clip: nomes.clipes[s.clip] || s.clip }));
  const player = clipPlayer(root, animations, schedule);
  const head = root.getObjectByName(nomes.cabeca);
  const emotions = (o.emotions || [[0, "neutro"]]).slice().sort((a, b) => a[0] - b[0]);
  for (const [, e] of emotions) if (!EMOCOES[e]) throw new Error(`emoção '${e}' desconhecida (há: ${Object.keys(EMOCOES).join(", ")})`);
  const face = (name, v) => setMorph(root, nomes.morfos[name], v);
  (o.parent || ctx.root).add(root);

  return {
    root, clips: player.names,
    emotionAt(t) {
      let i = 0;
      emotions.forEach(([t0], j) => { if (t >= t0) i = j; });
      const cur = EMOCOES[emotions[i][1]], prev = EMOCOES[emotions[Math.max(0, i - 1)][1]];
      const p = i ? ease.smooth(clamp((t - emotions[i][0]) / 0.22)) : 1;
      return Object.fromEntries(Object.keys(cur).map((k) => [k, prev[k] + (cur[k] - prev[k]) * p]));
    },
    update(t) {
      player.update(t);
      const e = this.emotionAt(t), mouth = mouthWeights(ctx.mouth(t)), blink = blinkAt(t, o.seed ?? 3);
      face("abre", mouth.abre);
      face("larga", clamp(Math.max(mouth.larga, e.larga * (1 - mouth.abre))));
      face("redonda", mouth.redonda);
      face("pisca", blink);
      face("feliz", e.feliz * (1 - blink));
      face("surpresa", e.surpresa * (1 - blink));
      face("levanta", e.levanta);
      face("franze", e.franze);
      if (o.look && head) {
        const [yaw, pitch] = track(o.look, t);
        head.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0)));
      }
      root.updateMatrixWorld(true);
    },
  };
}
