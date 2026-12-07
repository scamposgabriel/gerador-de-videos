// Importação local de GLB/glTF e reprodução determinística de animações (AnimationMixer posicionado por t).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { clamp, ease } from "../lib/anim.js";

const cache = new Map();
export async function loadModel(url) {
  if (!cache.has(url)) cache.set(url, new GLTFLoader().loadAsync(url));
  const gltf = await cache.get(url);
  const root = cloneSkinned(gltf.scene);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  return { root, animations: gltf.animations };
}

/**
 * Toca clipes por uma agenda [{t, clip, fade, loop}] — a pose em t depende só de t (inclui a transição entre clipes).
 */
export function clipPlayer(root, animations, schedule) {
  const mixer = new THREE.AnimationMixer(root);
  const actions = {};
  for (const clip of animations) {
    actions[clip.name] = mixer.clipAction(clip);
    actions[clip.name].play();
    actions[clip.name].setEffectiveWeight(0);
  }
  const plan = schedule.slice().sort((a, b) => a.t - b.t);
  for (const s of plan) if (!actions[s.clip]) throw new Error(`animação '${s.clip}' não existe no modelo (há: ${Object.keys(actions).join(", ")})`);
  return {
    names: Object.keys(actions),
    update(t) {
      const weight = {}, time = {};
      let i = 0;
      plan.forEach((s, j) => { if (t >= s.t) i = j; });
      const cur = plan[i], prev = i > 0 ? plan[i - 1] : null;
      const p = prev ? ease.smooth(clamp((t - cur.t) / (cur.fade ?? 0.35))) : 1;
      const local = (s) => {
        const clip = actions[s.clip].getClip(), x = Math.max(0, t - s.t);
        return s.loop === false ? Math.min(x, clip.duration - 1e-4) : x % clip.duration;
      };
      weight[cur.clip] = p; time[cur.clip] = local(cur);
      if (prev && p < 1) {
        weight[prev.clip] = (weight[prev.clip] || 0) + (1 - p);
        if (prev.clip !== cur.clip) time[prev.clip] = local(prev);
      }
      for (const name in actions) {
        const a = actions[name];
        a.enabled = true;
        a.setEffectiveWeight(weight[name] || 0);
        a.time = time[name] || 0;
      }
      mixer.update(0);
    },
  };
}

/** Define morph targets por nome em todas as malhas do modelo; devolve quantas malhas foram afetadas. */
export function setMorph(root, name, value) {
  let n = 0;
  root.traverse((o) => {
    const i = o.morphTargetDictionary?.[name];
    if (i !== undefined) { o.morphTargetInfluences[i] = value; n++; }
  });
  return n;
}
