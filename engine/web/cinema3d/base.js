// Motor 3D (Three.js) — base: renderizador, pipeline cinematográfico (desfoque de movimento, profundidade de campo,
// bloom, cor), utilidades de tempo, ruído com semente e materiais. Tudo depende SÓ de t: render(t) é determinístico.
import * as THREE from "three";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export { THREE };
export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------ matemática
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;
export const seg = (t, a, b) => clamp((t - a) / (b - a || 1e-6));            // 0..1 entre a e b
export const suave = (u) => u * u * (3 - 2 * u);
export const suave5 = (u) => u * u * u * (u * (u * 6 - 15) + 10);
export const sai = (u) => 1 - Math.pow(1 - u, 3);                            // ease out
export const entra = (u) => u * u * u;
export const volta = (u, s = 1.9) => 1 + (s + 1) * Math.pow(u - 1, 3) + s * Math.pow(u - 1, 2);   // passa do ponto e volta
export const mola = (u, f = 3.2, d = 5) => u >= 1 ? 1 : 1 - Math.exp(-d * u) * Math.cos(f * Math.PI * u);
export const pulso = (t, t0, dur) => (t < t0 || t > t0 + dur) ? 0 : Math.sin(Math.PI * (t - t0) / dur);

export function rng(semente) {                                               // mulberry32
  let a = semente >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function ruido2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = suave(x - xi), yf = suave(y - yi);
  return lerp(lerp(hash2(xi, yi), hash2(xi + 1, yi), xf), lerp(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), xf), yf) * 2 - 1;
}
export const fbm = (x, y, o = 4) => { let v = 0, a = 0.5; for (let i = 0; i < o; i++) { v += a * ruido2(x, y); x *= 2.03; y *= 1.97; a *= 0.5; } return v; };

// ------------------------------------------------------------ materiais
// Padrão do canal: material fosco com "luz de contorno" (fresnel), que separa o personagem do fundo.
export function mat(cor, o = {}) {
  const m = new THREE.MeshStandardMaterial({ color: cor, roughness: o.rug ?? 0.78, metalness: o.metal ?? 0.0,
    flatShading: !!o.facetado, emissive: o.emissivo ?? 0x000000, emissiveIntensity: o.forcaEm ?? 1,
    transparent: o.opac != null, opacity: o.opac ?? 1, side: o.lados ?? THREE.FrontSide, vertexColors: !!o.vcores });
  const rim = o.rim ?? 0.35, corRim = new THREE.Color(o.corRim ?? 0xbfe3ff);
  if (rim > 0) m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: rim }; s.uniforms.uRimCor = { value: corRim };
    s.fragmentShader = "uniform float uRim; uniform vec3 uRimCor;\n" + s.fragmentShader.replace("#include <opaque_fragment>",
      "float f = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 3.0);\n outgoingLight += uRimCor * f * uRim;\n#include <opaque_fragment>");
  };
  m.customProgramCacheKey = () => "rim" + (rim > 0);
  return m;
}
export function malha(geo, material, o = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = o.sombra ?? true; m.receiveShadow = o.recebe ?? true;
  if (o.pos) m.position.set(...o.pos); if (o.rot) m.rotation.set(...o.rot); if (o.esc) m.scale.set(...o.esc);
  if (o.pai) o.pai.add(m);
  return m;
}
export const esfera = (r, a = 28, b = 20) => new THREE.SphereGeometry(r, a, b);
export const capsula = (r, c, s = 12) => new THREE.CapsuleGeometry(r, c, 6, s);
export const cilindro = (r1, r2, h, s = 20) => new THREE.CylinderGeometry(r1, r2, h, s);
export const grupo = (pai, pos) => { const g = new THREE.Group(); if (pos) g.position.set(...pos); if (pai) pai.add(g); return g; };

export function texturaCanvas(w, h, desenhar) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const g = c.getContext("2d"); if (desenhar) desenhar(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return { c, g, t };
}

// ------------------------------------------------------------ pipeline
const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const shader = (frag, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: "varying vec2 vUv;\n" + frag, uniforms, depthTest: false, depthWrite: false, ...o });

export function criarPipeline(canvas, larg, alt) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(larg, alt, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const flo = { type: THREE.HalfFloatType };
  const rtCena = new THREE.WebGLRenderTarget(larg, alt, { ...flo, samples: 4, depthTexture: new THREE.DepthTexture(larg, alt, THREE.FloatType) });
  const rtAcum = new THREE.WebGLRenderTarget(larg, alt, { ...flo, depthBuffer: false });
  const rtDof = new THREE.WebGLRenderTarget(larg, alt, { ...flo, depthBuffer: false });
  // reflexos suaves de estúdio nos materiais (volume e acabamento)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const ambiente = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const rtAO = new THREE.WebGLRenderTarget(larg, alt, { ...flo, depthBuffer: false });
  // oclusão de ambiente (sombrinha nos cantos e contatos), calculada pela profundidade
  const ao = shader(`
    uniform sampler2D tIn, tProf; uniform float perto, longe, raio, forca, fovY, aspecto; uniform vec2 px;
    float dist(vec2 uv){ float d = texture2D(tProf, uv).x; return (perto * longe) / (longe - d * (longe - perto)); }
    vec3 posView(vec2 uv){ float z = dist(uv); float h = tan(fovY * 0.5); return vec3((uv.x * 2.0 - 1.0) * h * aspecto * z, (uv.y * 2.0 - 1.0) * h * z, -z); }
    void main(){
      vec3 cor = texture2D(tIn, vUv).rgb; vec3 p = posView(vUv);
      if (forca < 0.001 || -p.z > 90.0) { gl_FragColor = vec4(cor, 1.0); return; }
      vec3 dx1 = posView(vUv + vec2(px.x, 0.0)) - p, dx2 = p - posView(vUv - vec2(px.x, 0.0));
      vec3 dy1 = posView(vUv + vec2(0.0, px.y)) - p, dy2 = p - posView(vUv - vec2(0.0, px.y));
      vec3 n = normalize(cross(abs(dx1.z) < abs(dx2.z) ? dx1 : dx2, abs(dy1.z) < abs(dy2.z) ? dy1 : dy2));
      float rpx = clamp(raio / (-p.z * tan(fovY * 0.5) * 2.0) / px.y, 3.0, 90.0);
      float giro = fract(sin(dot(vUv, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831, soma = 0.0;
      for (int i = 0; i < 20; i++) {
        float fi = float(i) + 0.5, a = fi * 2.39996 + giro, r = sqrt(fi / 20.0) * rpx;
        vec3 v = posView(vUv + vec2(cos(a), sin(a)) * r * px) - p;
        float d = length(v);
        soma += max(0.0, dot(n, v / (d + 1e-4)) - 0.08) * smoothstep(raio * 1.6, raio * 0.2, d);
      }
      float k = clamp(1.0 - soma / 20.0 * forca * 2.4, 0.35, 1.0);
      gl_FragColor = vec4(cor * mix(k, 1.0, smoothstep(40.0, 90.0, -p.z)), 1.0);
    }`, { tIn: { value: null }, tProf: { value: null }, perto: { value: 0.1 }, longe: { value: 900 }, raio: { value: 0.45 }, forca: { value: 1 },
      fovY: { value: 0.7 }, aspecto: { value: larg / alt }, px: { value: new THREE.Vector2(1 / larg, 1 / alt) } });
  const bloom = new UnrealBloomPass(new THREE.Vector2(larg / 2, alt / 2), 0.5, 0.55, 0.92);

  const soma = shader("uniform sampler2D tIn; uniform float peso; void main(){ gl_FragColor = vec4(texture2D(tIn, vUv).rgb * peso, 1.0); }",
    { tIn: { value: null }, peso: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });

  // profundidade de campo: disco de amostras em espiral; o raio vem da distância até o plano de foco
  const dof = shader(`
    uniform sampler2D tIn, tProf; uniform float foco, abertura, perto, longe, maxPx; uniform vec2 px;
    float dist(vec2 uv){ float d = texture2D(tProf, uv).x; return (perto * longe) / (longe - d * (longe - perto)); }
    float coc(float z){ return clamp(abs(z - foco) / z * abertura, 0.0, 1.0) * maxPx; }
    void main(){
      float z0 = dist(vUv), r0 = coc(z0);
      vec3 cor = texture2D(tIn, vUv).rgb; float peso = 1.0;
      if (abertura > 0.001) for (int i = 1; i < 40; i++) {
        float fi = float(i), a = fi * 2.39996, r = sqrt(fi / 40.0) * maxPx;
        vec2 uv = vUv + vec2(cos(a), sin(a)) * r * px;
        float z = dist(uv), rr = coc(z);
        if (z > z0) rr = min(rr, r0 * 1.6);
        float w = smoothstep(r - 1.5, r + 1.5, rr);
        cor += mix(cor / peso, texture2D(tIn, uv).rgb, w); peso += 1.0;
      }
      gl_FragColor = vec4(cor / peso, 1.0);
    }`, { tIn: { value: null }, tProf: { value: null }, foco: { value: 10 }, abertura: { value: 0 }, perto: { value: 0.1 },
      longe: { value: 900 }, maxPx: { value: 16 }, px: { value: new THREE.Vector2(1 / larg, 1 / alt) } });

  const final = shader(`
    uniform sampler2D tIn; uniform float exposicao, saturacao, contraste, vinheta, aberracao, clarao, escuro, tempo, zoomBorrao, letterbox;
    uniform vec3 tingeSombra, tingeLuz, corClarao;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }
    vec3 amostra(vec2 uv){
      vec2 d = uv - 0.5; float k = aberracao * dot(d, d) * 0.12;
      return vec3(texture2D(tIn, uv - d * k).r, texture2D(tIn, uv).g, texture2D(tIn, uv + d * k).b);
    }
    void main(){
      vec3 c = amostra(vUv);
      if (zoomBorrao > 0.001) { vec2 d = vUv - 0.5; for (int i = 1; i < 12; i++) c += amostra(vUv - d * zoomBorrao * float(i) / 12.0); c /= 12.0; }
      c = aces(c * exposicao);
      c = pow(c, vec3(1.0 / 2.2));
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, saturacao);
      c = (c - 0.5) * contraste + 0.5;
      c += tingeSombra * (1.0 - smoothstep(0.0, 0.55, l)) + tingeLuz * smoothstep(0.45, 1.0, l);
      vec2 d = vUv - 0.5; c *= 1.0 - vinheta * smoothstep(0.25, 0.85, length(d * vec2(1.15, 1.0)));
      c += (fract(sin(dot(vUv * 913.7 + tempo, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.018;
      c = mix(c, corClarao, clarao);
      c *= 1.0 - escuro;
      if (abs(d.y) > 0.5 - letterbox) c = vec3(0.0);
      gl_FragColor = vec4(c, 1.0);
    }`, { tIn: { value: null }, exposicao: { value: 1 }, saturacao: { value: 1.1 }, contraste: { value: 1.05 }, vinheta: { value: 0.28 },
      aberracao: { value: 0.06 }, clarao: { value: 0 }, escuro: { value: 0 }, tempo: { value: 0 }, zoomBorrao: { value: 0 }, letterbox: { value: 0 },
      tingeSombra: { value: new THREE.Vector3(-0.01, 0.0, 0.035) }, tingeLuz: { value: new THREE.Vector3(0.035, 0.012, -0.02) },
      corClarao: { value: new THREE.Vector3(1, 0.97, 0.9) } });

  const quad = new FullScreenQuad(null);
  const passe = (m, alvo, limpar = true) => { quad.material = m; renderer.setRenderTarget(alvo); if (limpar) renderer.clear(); quad.render(renderer); };

  // atualiza(t) posiciona o mundo e a câmera no instante t e devolve o "visual" do instante {amostras, obturador, foco, ...}
  function desenhar(cena, camera, t, atualiza) {
    const v = atualiza(t);
    const n = Math.max(1, v.amostras || 1), obt = v.obturador ?? 1 / 90;
    renderer.setRenderTarget(rtAcum); renderer.clear();
    renderer.autoClear = false;
    for (let i = 0; i < n; i++) {
      // as amostras do desfoque nunca atravessam um corte (senão os dois planos se misturam)
      if (n > 1) atualiza(Math.min(Math.max(t + ((i + 0.5) / n - 0.5) * obt, v.de ?? -1e9), (v.ate ?? 1e9) - 1e-4));
      renderer.setRenderTarget(rtCena); renderer.clear(); renderer.render(cena, camera);
      soma.uniforms.tIn.value = rtCena.texture; soma.uniforms.peso.value = 1 / n; passe(soma, rtAcum, false);
    }
    renderer.autoClear = true;
    const a = ao.uniforms; a.tIn.value = rtAcum.texture; a.tProf.value = rtCena.depthTexture; a.perto.value = camera.near; a.longe.value = camera.far;
    a.fovY.value = camera.fov * Math.PI / 180; a.forca.value = v.ao ?? 0.85; a.raio.value = v.aoRaio ?? 0.45; passe(ao, rtAO);
    const u = dof.uniforms;
    u.tIn.value = rtAO.texture; u.tProf.value = rtCena.depthTexture; u.foco.value = v.foco ?? 10; u.abertura.value = v.abertura ?? 0;
    u.perto.value = camera.near; u.longe.value = camera.far;
    passe(dof, rtDof);
    bloom.strength = v.bloom ?? 0.28; bloom.threshold = v.limiarBloom ?? 1.05;
    bloom.render(renderer, null, rtDof, 0, false);
    const f = final.uniforms;
    f.tIn.value = rtDof.texture; f.tempo.value = t % 7;
    for (const k of ["exposicao", "saturacao", "contraste", "vinheta", "aberracao", "clarao", "escuro", "zoomBorrao", "letterbox"])
      f[k].value = v[k] ?? ({ exposicao: 1, saturacao: 1.12, contraste: 1.06, vinheta: 0.28, aberracao: 0.06 }[k] ?? 0);
    passe(final, null);
    return v;
  }
  const vestir = (cena, forca = 0.28) => { cena.environment = ambiente; cena.environmentIntensity = forca; };
  return { renderer, desenhar, larg, alt, vestir };
}
