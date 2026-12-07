// Palco 3D: renderizador PBR com pós-processamento próprio (oclusão de ambiente, bloom seletivo por HDR,
// profundidade de campo, tone mapping ACES, correção de cor e vinheta). Sem acumulação entre quadros: determinístico.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";

export { THREE };

const QUAD_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
const pass = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({ vertexShader: QUAD_VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

const LINEAR = `
uniform sampler2D tDepth; uniform float near; uniform float far;
float linDepth(vec2 uv){ float d = texture2D(tDepth, uv).x; float z = d * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }`;

const AO_FS = `varying vec2 vUv; uniform vec2 texel; uniform float radius; uniform float projScale; ${LINEAR}
void main(){
  float d = linDepth(vUv);
  if (d >= far * 0.98) { gl_FragColor = vec4(1.0); return; }
  float r = clamp(radius * projScale / d, 2.0, 90.0);
  float occ = 0.0; const int N = 16;
  float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + 0.5) / float(N);
    float a = ang + f * 6.2831 * 3.0;
    vec2 off = vec2(cos(a), sin(a)) * r * f * texel;
    float a1 = linDepth(vUv + off), a2 = linDepth(vUv - off);
    float curve = d - 0.5 * (a1 + a2);                       // concavidade: não escurece planos inclinados
    occ += smoothstep(0.0, radius * 0.35, curve) * (1.0 - smoothstep(radius * 0.6, radius * 2.0, curve));
  }
  gl_FragColor = vec4(vec3(1.0 - clamp(occ / float(N), 0.0, 1.0)), 1.0);
}`;

const BRIGHT_FS = `varying vec2 vUv; uniform sampler2D tColor; uniform float threshold;
void main(){ vec3 c = texture2D(tColor, vUv).rgb; float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.6, l), 1.0); }`;

const BLUR_FS = `varying vec2 vUv; uniform sampler2D tColor; uniform vec2 dir;
void main(){
  vec3 s = texture2D(tColor, vUv).rgb * 0.227027;
  s += (texture2D(tColor, vUv + dir * 1.3846153).rgb + texture2D(tColor, vUv - dir * 1.3846153).rgb) * 0.3162162;
  s += (texture2D(tColor, vUv + dir * 3.2307692).rgb + texture2D(tColor, vUv - dir * 3.2307692).rgb) * 0.0702703;
  gl_FragColor = vec4(s, 1.0);
}`;

// Profundidade de campo: coleta em disco (espiral áurea); amostras atrás não vazam sobre objetos em foco.
const DOF_FS = `varying vec2 vUv; uniform sampler2D tColor; uniform vec2 texel; uniform float focus; uniform float aperture; uniform float maxBlur; ${LINEAR}
float coc(float d){ return clamp(abs(d - focus) / d * aperture, 0.0, maxBlur); }
void main(){
  float d0 = linDepth(vUv); float c0 = coc(d0);
  vec4 base = texture2D(tColor, vUv); vec4 acc = base; float w = 1.0;
  for (int i = 1; i < 48; i++) {
    float f = sqrt(float(i) / 48.0); float a = float(i) * 2.399963;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * f * maxBlur * texel;
    float d = linDepth(uv); float c = coc(d);
    if (d > d0) c = min(c, c0);
    float k = smoothstep(-1.0, 1.0, c - f * maxBlur);
    acc += texture2D(tColor, uv) * k; w += k;
  }
  gl_FragColor = acc / w;
}`;

const FINAL_FS = `varying vec2 vUv;
uniform sampler2D tColor; uniform sampler2D tAO; uniform sampler2D tBloom1; uniform sampler2D tBloom2;
uniform float aoAmount; uniform float bloom; uniform float exposure; uniform float saturation; uniform float contrast;
uniform vec3 tint; uniform float vignette; uniform float opaque; uniform vec3 bgTop; uniform vec3 bgBottom; uniform vec2 glow; uniform vec3 glowColor;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec4 src = texture2D(tColor, vUv);
  float alpha = clamp(src.a, 0.0, 1.0);
  vec3 c = src.rgb * mix(1.0, texture2D(tAO, vUv).r, aoAmount);
  vec3 b = texture2D(tBloom1, vUv).rgb * 0.6 + texture2D(tBloom2, vUv).rgb * 0.8;
  c += b * bloom;
  c = aces(c * exposure) * tint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = toSRGB(clamp(c, 0.0, 1.0));
  c = clamp((c - 0.5) * contrast + 0.5, 0.0, 1.0);
  if (opaque > 0.5) {                                  // fundo de estúdio em degradê, já em sRGB (cor exata da direção de arte)
    vec3 bg = mix(bgBottom, bgTop, smoothstep(0.0, 1.0, vUv.y));
    bg += glowColor * exp(-pow(distance(vUv, glow) * 2.6, 2.0));
    bg += toSRGB(b * bloom * 0.35) * 0.5;
    c = mix(bg, c, alpha); alpha = 1.0;
  }
  float v = smoothstep(1.05, 0.35, distance(vUv, vec2(0.5)));
  c *= mix(1.0, v, vignette);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(41.3, 289.1))) * 43758.5453) - 0.5) / 255.0;   // dithering fixo (evita faixas)
  gl_FragColor = vec4(c * alpha, alpha);
}`;

const hex = (h) => { const n = parseInt(String(h).replace("#", ""), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };

export function createStage(root, { W, H, background = ["#101a3a", "#070b1c"], glow = null, scale = 1, shadows = true, samples = 4 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.dataset.webgl = "1";                           // o compositor usa a marca para liberar o contexto
  root.appendChild(canvas);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true, premultipliedAlpha: true });
  const w = Math.round(W * scale), h = Math.round(H * scale);
  renderer.setPixelRatio(1);
  renderer.setSize(w, h, false);
  renderer.shadowMap.enabled = shadows;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.05, 200);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const depthTexture = new THREE.DepthTexture(w, h);
  depthTexture.type = THREE.UnsignedIntType;
  const hdr = (tw, th, extra = {}) => new THREE.WebGLRenderTarget(tw, th, { type: THREE.HalfFloatType, ...extra });
  const main = hdr(w, h, { samples, depthTexture });
  const half = [w >> 1, h >> 1], quarter = [w >> 2, h >> 2];
  const ao = hdr(...half), aoBlur = hdr(...half);
  const b1 = hdr(...half), b1b = hdr(...half), b2 = hdr(...quarter), b2b = hdr(...quarter);
  const dofRT = hdr(w, h);

  const u = (v) => ({ value: v });
  const depthU = () => ({ tDepth: u(depthTexture), near: u(camera.near), far: u(camera.far) });
  const aoMat = pass(AO_FS, { ...depthU(), texel: u(new THREE.Vector2(1 / w, 1 / h)), radius: u(0.18), projScale: u(1) });
  const brightMat = pass(BRIGHT_FS, { tColor: u(null), threshold: u(1.0) });
  const blurMat = pass(BLUR_FS, { tColor: u(null), dir: u(new THREE.Vector2()) });
  const dofMat = pass(DOF_FS, { ...depthU(), tColor: u(main.texture), texel: u(new THREE.Vector2(1 / w, 1 / h)), focus: u(5), aperture: u(0), maxBlur: u(14) });
  const finalMat = pass(FINAL_FS, {
    tColor: u(main.texture), tAO: u(aoBlur.texture), tBloom1: u(b1.texture), tBloom2: u(b2.texture), aoAmount: u(0.7), bloom: u(0.8),
    exposure: u(1), saturation: u(1.04), contrast: u(1.03), tint: u(new THREE.Vector3(1, 1, 1)), vignette: u(0.35), opaque: u(background ? 1 : 0),
    bgTop: u(background ? hex(background[0]) : new THREE.Vector3()), bgBottom: u(background ? hex(background[1]) : new THREE.Vector3()),
    glow: u(new THREE.Vector2(...(glow?.at || [0.5, 0.55]))), glowColor: u(glow ? hex(glow.color).multiplyScalar(glow.amount ?? 0.4) : new THREE.Vector3()),
  });
  const quad = new FullScreenQuad(aoMat);
  const draw = (mat, target) => { quad.material = mat; renderer.setRenderTarget(target); quad.render(renderer); };
  const blur = (src, a, b, radius) => {
    blurMat.uniforms.tColor.value = src.texture; blurMat.uniforms.dir.value.set(radius / a.width, 0); draw(blurMat, b);
    blurMat.uniforms.tColor.value = b.texture; blurMat.uniforms.dir.value.set(0, radius / a.height); draw(blurMat, a);
  };

  /** Aplica o resultado de framing.frame()/director: posição, alvo, campo de visão e deslocamento do centro óptico. */
  function setCamera(c) {
    camera.position.fromArray(c.pos);
    camera.up.fromArray(c.up || [0, 1, 0]);
    camera.lookAt(...c.target);
    camera.fov = c.fov;
    camera.aspect = W / H;
    const [sx, sy] = c.shift || [0, 0];
    camera.setViewOffset(W, H, -sx, -sy, W, H);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
  }

  /** look: {focus, aperture, bloom, ao, aoRadius, exposure, saturation, contrast, vignette} */
  function render(look = {}) {
    renderer.setRenderTarget(main);
    renderer.clear();
    renderer.render(scene, camera);
    const aoAmount = look.ao ?? 0.7;
    aoMat.uniforms.radius.value = look.aoRadius ?? 0.18;
    aoMat.uniforms.projScale.value = h / (2 * Math.tan((camera.fov * Math.PI) / 360));
    draw(aoMat, ao);
    blur(ao, ao, aoBlur, 1);
    finalMat.uniforms.tAO.value = ao.texture;
    let color = main;
    if (look.aperture > 0) {
      dofMat.uniforms.focus.value = look.focus ?? camera.position.length();
      dofMat.uniforms.aperture.value = look.aperture * (h / 1920);
      dofMat.uniforms.maxBlur.value = (look.maxBlur ?? 16) * (h / 1920);
      draw(dofMat, dofRT);
      color = dofRT;
    }
    brightMat.uniforms.tColor.value = color.texture;
    brightMat.uniforms.threshold.value = look.threshold ?? 1.1;
    draw(brightMat, b1);
    blur(b1, b1, b1b, 2);
    brightMat.uniforms.tColor.value = b1.texture;
    brightMat.uniforms.threshold.value = 0;
    draw(brightMat, b2);
    blur(b2, b2, b2b, 2.5);
    blur(b2, b2, b2b, 4);
    const U = finalMat.uniforms;
    U.tColor.value = color.texture;
    U.aoAmount.value = aoAmount;
    U.bloom.value = look.bloom ?? 0.8;
    U.exposure.value = look.exposure ?? 1;
    U.saturation.value = look.saturation ?? 1.05;
    U.contrast.value = look.contrast ?? 1.03;
    U.vignette.value = look.vignette ?? 0.35;
    draw(finalMat, null);
  }

  return { renderer, scene, camera, canvas, setCamera, render, W, H };
}

/** Três pontos de luz: principal quente com sombra suave, contorno frio e preenchimento. */
export function studioLights(scene, { key = 2.6, rim = 3.2, fill = 0.7, size = 4, keyColor = "#fff1dd", rimColor = "#7fb4ff" } = {}) {
  const hemi = new THREE.HemisphereLight("#dfe8ff", "#3a2a33", fill);
  const k = new THREE.DirectionalLight(keyColor, key);
  k.position.set(3, 5, 4);
  k.castShadow = true;
  k.shadow.mapSize.set(2048, 2048);
  k.shadow.radius = 4;
  k.shadow.bias = -0.0004;
  k.shadow.normalBias = 0.02;
  Object.assign(k.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.5, far: 20 });
  const r = new THREE.DirectionalLight(rimColor, rim);
  r.position.set(-4, 2.5, -4);
  scene.add(hemi, k, r);
  return { hemi, key: k, rim: r };
}

/** Textura desenhada por código (determinística). */
export function canvasTexture(w, h, paint, { srgb = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}
