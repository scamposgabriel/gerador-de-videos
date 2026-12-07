// "Orbi": robô de exemplo ORIGINAL deste repositório, gerado por código (determinístico) e exportado como GLB.
// Demonstra o que um personagem importado precisa ter: esqueleto, malhas com pele (skinning), morph targets de rosto
// e clipes de animação nomeados. Nomes de materiais (pintura, destaque, junta, tela, luz) permitem recolorir por marca.
import * as THREE from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

const mats = {
  pintura: new THREE.MeshStandardMaterial({ name: "pintura", color: "#eef2f7", roughness: 0.32, metalness: 0.15 }),
  destaque: new THREE.MeshStandardMaterial({ name: "destaque", color: "#f26b4e", roughness: 0.38, metalness: 0.2 }),
  junta: new THREE.MeshStandardMaterial({ name: "junta", color: "#27324a", roughness: 0.55, metalness: 0.45 }),
  tela: new THREE.MeshStandardMaterial({ name: "tela", color: "#0b1226", roughness: 0.12, metalness: 0.3 }),
  luz: new THREE.MeshStandardMaterial({ name: "luz", color: "#0a2a33", emissive: "#5cf2e0", emissiveIntensity: 2.2, roughness: 0.4, side: THREE.DoubleSide }),
};

// ---------------------------------------------------------------- esqueleto
const bones = {};
const bone = (nome, x, y, z, pai) => {
  const b = new THREE.Bone();
  b.name = nome;
  b.userData.mundo = new THREE.Vector3(x, y, z);
  b.position.set(x, y, z);
  if (pai) { b.position.sub(pai.userData.mundo); pai.add(b); }
  bones[nome] = b;
  return b;
};
const raiz = bone("raiz", 0, 0, 0);
const quadril = bone("quadril", 0, 0.82, 0, raiz);
const tronco = bone("tronco", 0, 1.02, 0, quadril);
const pescoco = bone("pescoco", 0, 1.56, 0, tronco);
const cabeca = bone("cabeca", 0, 1.68, 0, pescoco);
bone("antena", 0, 2.4, 0, cabeca);
for (const [lado, s] of [["E", 1], ["D", -1]]) {      // E = esquerda do robô (+x)
  const ombro = bone(`braco_${lado}`, s * 0.42, 1.42, 0, tronco);
  const cotovelo = bone(`antebraco_${lado}`, s * 0.47, 1.08, 0, ombro);
  bone(`mao_${lado}`, s * 0.5, 0.76, 0, cotovelo);
  const coxa = bone(`coxa_${lado}`, s * 0.17, 0.8, 0, quadril);
  const canela = bone(`canela_${lado}`, s * 0.18, 0.46, 0, coxa);
  bone(`pe_${lado}`, s * 0.19, 0.13, 0, canela);
}
const lista = Object.values(bones);
const skeleton = new THREE.Skeleton(lista);
const grupo = new THREE.Group();
grupo.name = "orbi";
grupo.add(raiz);

// peça rígida presa a um osso (posição dada em coordenadas do personagem)
const peca = (osso, geo, mat, pos, nome) => {
  if (!geo.morphAttributes.position) { geo.deleteAttribute("uv"); geo = mergeVertices(geo, 1e-4); }   // arquivo menor
  const m = new THREE.Mesh(geo, mats[mat]);
  m.position.copy(new THREE.Vector3(...pos).sub(bones[osso].userData.mundo));
  m.name = nome;
  bones[osso].add(m);
  return m;
};

peca("quadril", new RoundedBoxGeometry(0.52, 0.2, 0.36, 3, 0.09), "junta", [0, 0.85, 0], "bacia");
peca("tronco", new RoundedBoxGeometry(0.7, 0.58, 0.46, 5, 0.2), "pintura", [0, 1.27, 0], "torso");
peca("tronco", new RoundedBoxGeometry(0.36, 0.22, 0.04, 2, 0.018), "destaque", [0, 1.31, 0.232], "peito");
peca("tronco", new THREE.SphereGeometry(0.035, 20, 14), "luz", [0, 1.31, 0.258], "led");
peca("pescoco", new THREE.CylinderGeometry(0.11, 0.13, 0.14, 24), "junta", [0, 1.61, 0], "gola");
peca("cabeca", new RoundedBoxGeometry(0.86, 0.66, 0.62, 6, 0.26), "pintura", [0, 2.02, 0], "cranio");
peca("cabeca", new RoundedBoxGeometry(0.68, 0.44, 0.08, 3, 0.038), "tela", [0, 2.0, 0.3], "visor");
for (const s of [1, -1]) {
  peca("cabeca", new THREE.CylinderGeometry(0.13, 0.13, 0.09, 28).rotateZ(Math.PI / 2), "destaque", [s * 0.45, 2.02, 0], `fone_${s > 0 ? "E" : "D"}`);
  peca(`mao_${s > 0 ? "E" : "D"}`, new THREE.SphereGeometry(0.105, 24, 18).scale(1, 1.1, 0.85), "destaque", [s * 0.505, 0.69, 0], `palma_${s > 0 ? "E" : "D"}`);
  peca(`mao_${s > 0 ? "E" : "D"}`, new THREE.CapsuleGeometry(0.034, 0.07, 6, 12).rotateZ(s * 0.9), "destaque", [s * 0.42, 0.7, 0.04], `polegar_${s > 0 ? "E" : "D"}`);
  peca(`pe_${s > 0 ? "E" : "D"}`, new RoundedBoxGeometry(0.25, 0.14, 0.36, 3, 0.065), "destaque", [s * 0.19, 0.075, 0.06], `bota_${s > 0 ? "E" : "D"}`);
}
peca("antena", new THREE.CylinderGeometry(0.016, 0.02, 0.18, 12), "junta", [0, 2.43, 0], "haste");
peca("antena", new THREE.SphereGeometry(0.058, 20, 14), "luz", [0, 2.54, 0], "bulbo");

// ---------------------------------------------------------------- braços e pernas com pele (mistura de pesos nas juntas)
function membro(nome, cadeia, raios, mat) {
  const pts = cadeia.map((n) => bones[n].userData.mundo);
  const curva = new THREE.CatmullRomCurve3([pts[0], pts[0].clone().lerp(pts[1], 0.5), pts[1], pts[1].clone().lerp(pts[2], 0.5), pts[2]], false, "catmullrom", 0.05);
  const nu = 32, nv = 20;
  const geo = new THREE.TubeGeometry(curva, nu, 1, nv, false);
  const p = geo.attributes.position, idx = [], peso = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, c = curva.getPointAt(u);
    const r = THREE.MathUtils.lerp(raios[0], raios[1], u) * (1 + 0.16 * Math.exp(-(((u - 0.5) / 0.07) ** 2)));
    const k = THREE.MathUtils.smoothstep(u, 0.36, 0.64);
    for (let j = 0; j <= nv; j++) {
      const v = i * (nv + 1) + j;
      const q = new THREE.Vector3().fromBufferAttribute(p, v).sub(c).setLength(r).add(c);
      p.setXYZ(v, q.x, q.y, q.z);
      idx.push(lista.indexOf(bones[cadeia[0]]), lista.indexOf(bones[cadeia[1]]), 0, 0);
      peso.push(1 - k, k, 0, 0);
    }
  }
  geo.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(idx, 4));
  geo.setAttribute("skinWeight", new THREE.Float32BufferAttribute(peso, 4));
  geo.computeVertexNormals();
  const m = new THREE.SkinnedMesh(geo, mats[mat]);
  m.name = nome;
  grupo.add(m);
  grupo.updateMatrixWorld(true);
  m.bind(skeleton);
}
for (const L of ["E", "D"]) {
  membro(`braco_malha_${L}`, [`braco_${L}`, `antebraco_${L}`, `mao_${L}`], [0.09, 0.07], "junta");
  membro(`perna_malha_${L}`, [`coxa_${L}`, `canela_${L}`, `pe_${L}`], [0.11, 0.085], "junta");
}

// ---------------------------------------------------------------- rosto com morph targets
const N = 40;
/** Malha em leque cujo contorno é dado por função(ângulo) → [x, y]; cada morph é outra função. */
function formaMorfavel(nome, osso, base, morfos, pos) {
  const pontos = (fn) => {
    const out = [0, 0, 0];
    let cx = 0, cy = 0;
    const borda = [];
    for (let i = 0; i < N; i++) { const q = fn((i / N) * Math.PI * 2); borda.push(q); cx += q[0] / N; cy += q[1] / N; }
    out[0] = cx; out[1] = cy;
    for (const [x, y] of borda) out.push(x, y, 0);
    return out;
  };
  const geo = new THREE.BufferGeometry();
  const b = pontos(base);
  geo.setAttribute("position", new THREE.Float32BufferAttribute(b, 3));
  const tri = [];
  for (let i = 0; i < N; i++) tri.push(0, 1 + i, 1 + ((i + 1) % N));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [];
  const nomes = Object.keys(morfos);
  nomes.forEach((n) => {
    const alvo = pontos(morfos[n]).map((v, i) => v - b[i]);
    const att = new THREE.Float32BufferAttribute(alvo, 3);
    att.name = n;
    geo.morphAttributes.position.push(att);
  });
  const m = peca(osso, geo, "luz", pos, nome);
  m.updateMorphTargets();
  m.morphTargetDictionary = Object.fromEntries(nomes.map((n, i) => [n, i]));
  return m;
}
const elipse = (rx, ry, dy = 0) => (a) => [rx * Math.cos(a), ry * Math.sin(a) + dy];
const arco = (rx, esp, curva) => (a) => [rx * Math.cos(a), esp * Math.sin(a) + curva * (Math.cos(a) ** 2 - 0.5)];
formaMorfavel("boca", "cabeca", arco(0.11, 0.012, 0.05), {
  abre: (a) => [0.1 * Math.cos(a), Math.sin(a) > 0 ? 0.018 * Math.sin(a) + 0.012 : 0.085 * Math.sin(a) + 0.012],
  larga: arco(0.15, 0.014, 0.06),
  redonda: elipse(0.045, 0.058),
}, [0, 1.895, 0.343]);
for (const [L, s] of [["E", 1], ["D", -1]]) {
  formaMorfavel(`olho_${L}`, "cabeca", elipse(0.062, 0.082), {
    pisca: elipse(0.07, 0.008),
    feliz: (a) => [0.07 * Math.cos(a), (Math.sin(a) > 0 ? 0.062 : 0.022) * Math.sin(a) + 0.035 * (1 - Math.cos(a) ** 2) - 0.01],
    surpresa: elipse(0.078, 0.102),
  }, [s * 0.15, 2.055, 0.343]);
  formaMorfavel(`sobrancelha_${L}`, "cabeca", arco(0.07, 0.009, -0.006), {
    levanta: (a) => [0.07 * Math.cos(a), 0.009 * Math.sin(a) - 0.014 * (Math.cos(a) ** 2 - 0.5) + 0.035],
    franze: (a) => [0.07 * Math.cos(a), 0.009 * Math.sin(a) - s * 0.35 * 0.07 * Math.cos(a)],
  }, [s * 0.15, 2.17, 0.343]);
}

// ---------------------------------------------------------------- clipes
const rad = THREE.MathUtils.degToRad;
const q = (x = 0, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(rad(x), rad(y), rad(z))).toArray();
/** poses: {osso: [[t, x, y, z], ...]} (graus); alturas: [[t, dy]] para o quadril. */
function clipe(nome, dur, poses, alturas = null) {
  const tracks = Object.entries(poses).map(([osso, k]) => new THREE.QuaternionKeyframeTrack(`${osso}.quaternion`, k.map((x) => x[0]), k.flatMap(([, x, y, z]) => q(x, y, z))));
  const h = alturas || [[0, 0], [dur, 0]];
  const p = bones.quadril.position;
  tracks.push(new THREE.VectorKeyframeTrack("quadril.position", h.map((x) => x[0]), h.flatMap(([, dy]) => [p.x, p.y + dy, p.z])));
  return new THREE.AnimationClip(nome, dur, tracks);
}
const OSSOS = ["tronco", "cabeca", "antena", "braco_E", "braco_D", "antebraco_E", "antebraco_D", "mao_E", "mao_D", "coxa_E", "coxa_D", "canela_E", "canela_D"];
/** Completa com a pose neutra os ossos que o clipe não anima (para a mistura entre clipes ficar correta). */
const completo = (dur, poses) => Object.fromEntries(OSSOS.map((o) => [o, poses[o] || [[0, 0, 0, 0], [dur, 0, 0, 0]]]));
const ciclo = (dur, fn, n = 24) => Array.from({ length: n + 1 }, (_, i) => [(i / n) * dur, ...fn((i / n) * Math.PI * 2)]);

const clips = [
  clipe("parado", 3, completo(3, {
    tronco: ciclo(3, (a) => [1.2 * Math.sin(a), 2 * Math.sin(a / 1), 0]),
    cabeca: ciclo(3, (a) => [-1.5 * Math.sin(a + 0.6), 4 * Math.sin(a), 0]),
    antena: ciclo(3, (a) => [0, 0, 7 * Math.sin(2 * a)]),
    braco_E: ciclo(3, (a) => [0, 0, 7 + 2.5 * Math.sin(a)]),
    braco_D: ciclo(3, (a) => [0, 0, -7 - 2.5 * Math.sin(a)]),
  }), ciclo(3, (a) => [0.012 * Math.sin(a)]).map(([t, v]) => [t, v])),
  clipe("fala", 2.4, completo(2.4, {
    tronco: ciclo(2.4, (a) => [3 * Math.sin(2 * a), 6 * Math.sin(a), 0]),
    cabeca: ciclo(2.4, (a) => [4 * Math.sin(3 * a), -7 * Math.sin(a), 3 * Math.sin(2 * a)]),
    braco_E: ciclo(2.4, (a) => [-24 - 14 * Math.sin(2 * a), 0, 20 + 6 * Math.sin(a)]),
    antebraco_E: ciclo(2.4, (a) => [-52 - 18 * Math.sin(2 * a + 1), 0, 0]),
    braco_D: ciclo(2.4, (a) => [-16 - 12 * Math.sin(2 * a + 2.4), 0, -18]),
    antebraco_D: ciclo(2.4, (a) => [-40 - 16 * Math.sin(2 * a + 3), 0, 0]),
    antena: ciclo(2.4, (a) => [0, 0, 12 * Math.sin(3 * a)]),
  })),
  clipe("acena", 1.6, completo(1.6, {
    braco_E: ciclo(1.6, () => [0, 0, 128]),
    antebraco_E: ciclo(1.6, (a) => [0, 0, 36 + 28 * Math.sin(2 * a)]),
    mao_E: ciclo(1.6, (a) => [0, 0, 14 * Math.sin(2 * a + 0.8)]),
    braco_D: ciclo(1.6, () => [0, 0, -12]),
    cabeca: ciclo(1.6, (a) => [0, 0, -7 + 2 * Math.sin(2 * a)]),
    tronco: ciclo(1.6, (a) => [0, 0, -3 + Math.sin(2 * a)]),
  })),
  clipe("aponta", 2, completo(2, {
    braco_E: ciclo(2, (a) => [-12, 0, 96 + 2 * Math.sin(a)]),
    antebraco_E: ciclo(2, () => [-6, 0, 6]),
    braco_D: ciclo(2, () => [0, 0, -22]),
    antebraco_D: ciclo(2, () => [-30, 0, 24]),
    cabeca: ciclo(2, (a) => [0, 24 + 2 * Math.sin(a), 0]),
    tronco: ciclo(2, () => [0, 10, 0]),
  })),
  clipe("pensa", 2.4, completo(2.4, {
    braco_E: ciclo(2.4, () => [-48, 0, -4]),
    antebraco_E: ciclo(2.4, (a) => [-112 + 3 * Math.sin(2 * a), 0, -30]),
    braco_D: ciclo(2.4, () => [-22, 0, 10]),
    antebraco_D: ciclo(2.4, () => [-62, 0, 46]),
    cabeca: ciclo(2.4, (a) => [-8, -10 + 3 * Math.sin(a), 9]),
  })),
  clipe("comemora", 1.2, completo(1.2, {
    braco_E: ciclo(1.2, (a) => [0, 0, 142 + 14 * Math.sin(2 * a)]),
    braco_D: ciclo(1.2, (a) => [0, 0, -142 - 14 * Math.sin(2 * a)]),
    cabeca: ciclo(1.2, (a) => [-9 + 5 * Math.sin(2 * a), 0, 0]),
    coxa_E: ciclo(1.2, (a) => [-26 * Math.max(0, Math.sin(a)), 0, 0]),
    canela_E: ciclo(1.2, (a) => [48 * Math.max(0, Math.sin(a)), 0, 0]),
    coxa_D: ciclo(1.2, (a) => [-26 * Math.max(0, Math.sin(a)), 0, 0]),
    canela_D: ciclo(1.2, (a) => [48 * Math.max(0, Math.sin(a)), 0, 0]),
  }), ciclo(1.2, (a) => [0.17 * Math.max(0, Math.sin(a))]).map(([t, v]) => [t, v])),
];

window.gerar = async () => {
  grupo.updateMatrixWorld(true);
  const buf = await new GLTFExporter().parseAsync(grupo, { binary: true, animations: clips, onlyVisible: false });
  let s = "";
  const b = new Uint8Array(buf);
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return { base64: btoa(s), bytes: b.length, ossos: lista.length, clipes: clips.map((c) => c.name) };
};
