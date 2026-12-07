// Efeitos determinísticos: a posição de cada partícula é função fechada de t (nada é simulado quadro a quadro).
import * as THREE from "three";
import { rng, clamp } from "../lib/anim.js";

function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** Poeira em suspensão: dá escala e profundidade ao ambiente (use com parcimônia). */
export function dust({ count = 140, box = [8, 8, 8], size = 0.03, color = "#a8c4ff", opacity = 0.35, seed = 7, drift = 0.06 } = {}) {
  const r = rng(seed);
  const base = Array.from({ length: count }, () => [(r() - 0.5) * box[0], (r() - 0.5) * box[1], (r() - 0.5) * box[2], r() * 6.28]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dotTexture(), transparent: true, opacity, depthWrite: false }));
  pts.frustumCulled = false;
  return {
    object: pts,
    update(t) {
      const a = geo.attributes.position.array;
      base.forEach(([x, y, z, ph], i) => {
        a[3 * i] = x + Math.sin(t * 0.4 + ph) * drift;
        a[3 * i + 1] = y + Math.cos(t * 0.3 + ph * 1.7) * drift;
        a[3 * i + 2] = z + Math.sin(t * 0.25 + ph * 0.6) * drift;
      });
      geo.attributes.position.needsUpdate = true;
    },
  };
}

/** Pulso de luz que percorre uma curva (explica um trajeto: luz, sinal, fluxo). */
export function beam(curve, { color = "#fff2c0", radius = 0.012, intensity = 2.6 } = {}) {
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false });
  const full = new THREE.TubeGeometry(curve, 120, radius, 10, false);
  const mesh = new THREE.Mesh(full, mat);
  const head = new THREE.Mesh(new THREE.SphereGeometry(radius * 2.6, 20, 14), mat);
  const group = new THREE.Group();
  group.add(mesh, head);
  const perSegment = full.index.count / 120;
  return {
    object: group,
    /** p = fração percorrida (0..1) */
    update(p) {
      p = clamp(p);
      group.visible = p > 0.001;
      full.setDrawRange(0, Math.floor(p * 120) * perSegment);
      head.position.copy(curve.getPointAt(p));
    },
  };
}
