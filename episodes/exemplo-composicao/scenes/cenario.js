// Cenário reutilizável das cenas 3D do exemplo: piso, anéis de fundo, luzes e poeira.
import { createStage, studioLights, THREE } from "/engine/web/three/stage.js";
import { dust } from "/engine/web/three/fx.js";

export function cenario(root, { W, H }) {
  const stage = createStage(root, { W, H, background: ["#2b3c7a", "#0b1126"], glow: { at: [0.5, 0.58], color: "#5a78e8", amount: 0.35 } });
  studioLights(stage.scene, { key: 2.4, rim: 3.0, fill: 0.8, size: 3.5 });
  const piso = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.8, 0.12, 96), new THREE.MeshStandardMaterial({ color: "#3a4d8f", roughness: 0.5, metalness: 0.25 }));
  piso.position.y = -0.065; piso.receiveShadow = true;
  const borda = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.018, 12, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color("#6bf0dd").multiplyScalar(1.7) }));
  borda.rotation.x = Math.PI / 2; borda.position.y = 0.004;
  stage.scene.add(piso, borda);
  const aneis = [0, 1, 2].map((i) => {
    const a = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.55, 0.035, 12, 120), new THREE.MeshStandardMaterial({ color: ["#f26b4e", "#4c8dff", "#2fd3b5"][i], roughness: 0.35, metalness: 0.4 }));
    a.position.set(0, 1.4, -2.4 - i * 0.7);
    stage.scene.add(a);
    return a;
  });
  const po = dust({ count: 110, box: [7, 5, 5], size: 0.026, opacity: 0.35, seed: 5 });
  po.object.position.y = 1.5;
  stage.scene.add(po.object);
  return {
    stage,
    update(t) {
      po.update(t);
      aneis.forEach((a, i) => { a.rotation.y = Math.sin(t * 0.35 + i * 2) * 0.5; a.rotation.x = Math.cos(t * 0.27 + i) * 0.25; });
    },
  };
}

/** Caixa de pontos do robô (para o diretor de câmera): corpo inteiro ou só a cabeça. */
export const CORPO = [[-0.75, 0, 0], [0.75, 0, 0], [-0.5, 2.62, 0], [0.5, 2.62, 0], [0, 0, 0.35], [0, 2.4, 0.35]];
export const CABECA = [[-0.55, 1.6, 0.2], [0.55, 1.6, 0.2], [-0.5, 2.6, 0.2], [0.5, 2.6, 0.2]];
