// Compositor por cena: cada cena do episódio escolhe a própria técnica (2D, 3D ou híbrida) num módulo ES.
// Contrato do módulo:  export default async function (ctx) -> { render(t), subjects?(t) }
// REGRA: render(t) depende só de t (qualquer quadro pode ser desenhado em qualquer ordem).
import { clamp, ease, prog, norm } from "./lib/anim.js";
import { wordTime, captionBlocks, mouthAt } from "./lib/speech.js";
import { el, svg, baseStyle } from "./lib/d2.js";

let TL, LAYOUT, EVENTS = [], SCENES = [], CAPS = [], CAPA = null, lastT = 0, relogio = 0, CAPTION_ACTIVE = "#FFD84A";

function layoutFor(plat) {
  const W = plat.largura, H = plat.altura, z = plat.zonas_seguras || {}, vertical = H > W;
  const top = z.titulo_y ? z.titulo_y[0] : Math.round(H * 0.06);
  const bottom = z.inferior_max || Math.round(H * 0.94);
  const side = Math.round(W * 0.05);
  const right = z.botoes_direita ? z.botoes_direita.x : W - side;
  const captionY = z.legenda_y || Math.round(H * 0.82);
  return { W, H, vertical, u: Math.min(W, H) / 1080, captionY, contentBottom: captionY - 24,
    captionW: z.legenda_largura_max || Math.round(W * 0.8), buttons: z.botoes_direita || null,
    safe: { x: side, y: top, w: W - 2 * side, h: bottom - top }, safeRight: right, bottom, zones: z };
}

// Fonte padrão (Inter, SIL OFL) servida do node_modules: a largura do texto é a mesma em qualquer sistema.
// Sem ela cada máquina usava a própria fonte e a legenda cobria objetos em umas e não em outras.
const INTER = "/node_modules/@fontsource-variable/inter/files/inter-";
const DEFAULT_FONT = [
  ["latin", "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"],
  ["latin-ext", "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF"],
];

async function loadFont(brand) {
  const faces = DEFAULT_FONT.map(([set, unicodeRange]) => new FontFace("Padrao", `url("${INTER}${set}-wght-normal.woff2")`, { weight: "100 900", unicodeRange }));
  if (brand.fonte_url) faces.push(new FontFace("Marca", `url("${brand.fonte_url}")`, { weight: "400 800" }));
  for (const f of faces) { await f.load(); document.fonts.add(f); }
}

// Grupo contínuo: cenas seguidas com `continua: true` e o mesmo módulo são montadas uma vez só (um mundo, várias falas).
// A mesma regra existe em engine/composition.py (grupos), que a usa na chave do cache.
function agrupar(cenas) {
  const out = [];
  for (const c of cenas) {
    const antes = out.length ? out[out.length - 1].at(-1) : null;
    if (antes && c.continua && antes.continua && antes.modulo === c.modulo) out[out.length - 1].push(c);
    else out.push([c]);
  }
  return out;
}

/** A fala do grupo que está valendo no instante t. */
const falaEm = (falas, t) => falas.reduce((atual, c) => (t >= c.ini ? c : atual), falas[0]);

function sceneContext(cena, root, falas = [cena]) {
  const brand = TL.dados.marca || {};
  const subjects = [];
  return {
    root, cena, falas, brand, layout: LAYOUT, params: cena.params || {}, el, svg, TL,
    ini: cena.ini, fim: cena.fim, dur: cena.fim - cena.ini,
    cue(palavra, n = 1, fallback = 0.5) {
      for (const f of falas) { const t = wordTime(f, palavra, n); if (t != null) return t; }
      return cena.ini + fallback * (cena.fim - cena.ini);
    },
    sfx(t, som, extra = {}) { EVENTS.push({ t: +Math.max(0, t).toFixed(3), som, ...extra }); },
    mouth: (t) => mouthAt(falaEm(falas, t), t),
    asset: (p) => `/episode/${p}`,
    /** Declara um objeto principal que precisa ficar enquadrado (verificado pelo QA visual). */
    subject(name, element, opts = {}) { subjects.push({ name, element, ...opts }); return element; },
    _subjects: subjects,
  };
}

const TRANSITIONS = {
  corte: () => ({ in: {}, out: {} }),
  fade: (p) => ({ in: { opacity: ease.smooth(p) }, out: {} }),
  zoom: (p, k) => ({ in: { opacity: ease.smooth(clamp(p * 1.5 - 0.35)), scale: 0.82 + 0.18 * ease.out(p), origin: k },
    out: { scale: 1 + 0.9 * ease.in(p), opacity: 1 - ease.smooth(clamp((p - 0.45) * 2)), blur: 14 * ease.in(p), origin: k } }),
  deslizar: (p) => ({ in: { x: (1 - ease.inOut(p)) * LAYOUT.W, blur: 18 * Math.sin(Math.PI * p) },
    out: { x: -ease.inOut(p) * LAYOUT.W, blur: 18 * Math.sin(Math.PI * p) } }),
  iris: (p, k) => ({ in: { clip: `circle(${(ease.inOut(p) * 1.25 * Math.hypot(LAYOUT.W, LAYOUT.H)).toFixed(1)}px at ${k})` },
    out: { scale: 1 + 0.5 * ease.in(p), origin: k } }),
};

function applyFx(node, fx) {
  node.style.opacity = fx.opacity ?? 1;
  node.style.transformOrigin = fx.origin || "50% 50%";
  node.style.transform = fx.scale != null || fx.x != null ? `translateX(${(fx.x || 0).toFixed(2)}px) scale(${(fx.scale ?? 1).toFixed(5)})` : "none";
  node.style.filter = fx.blur > 0.3 ? `blur(${fx.blur.toFixed(2)}px)` : "none";
  node.style.clipPath = fx.clip || "none";
}

function transitionOf(i) {
  const t = SCENES[i]?.cena.transicao;
  if (i <= 0 || !t || t.tipo === "corte") return { tipo: "corte", dur: 0, foco: "50% 50%" };
  const f = (!LAYOUT.vertical && t.foco_horizontal) || t.foco || [0.5, 0.5];
  return { tipo: t.tipo, dur: t.dur ?? 0.45, foco: `${f[0] * 100}% ${f[1] * 100}%` };
}

/** Cor da palavra que está sendo dita: a cor de fundo da marca, se for clara o bastante sobre a tarja escura. */
function activeColor(brand, cfg) {
  if (cfg.cor_ativa) return cfg.cor_ativa;
  const hex = String(brand.cores?.fundo || "").replace("#", "");
  const n = parseInt(hex, 16);
  const lum = hex.length === 6 ? (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255 : 0;
  return lum > 0.45 ? "var(--fundo)" : "#FFD84A";
}

function buildCaptions(parent) {
  const cfg = TL.dados.storyboard?.legendas || {};
  if (cfg.ativas === false) return;
  CAPTION_ACTIVE = activeColor(TL.dados.marca || {}, cfg);
  const colors = Object.fromEntries(Object.entries(cfg.cores_palavras || {}).map(([k, v]) => [norm(k), v]));
  const size = Math.round((cfg.tamanho || (LAYOUT.vertical ? 68 : 58)) * (LAYOUT.vertical ? 1 : 1));
  for (const cena of TL.cenas) {
    if (cena.params?.legendas === false) continue;     // cenas em que o próprio texto de tela repete a fala
    for (const b of captionBlocks(cena, { maxChars: cfg.max_letras || (LAYOUT.vertical ? 16 : 28), maxWords: cfg.max_palavras || (LAYOUT.vertical ? 3 : 5) })) {
      const g = el("div", `position:absolute;left:0;right:0;top:${LAYOUT.captionY}px;text-align:center;visibility:hidden`, "", parent);
      const box = el("div", "", "", g, "legenda");
      const spans = b.words.map((w) => {
        const s = el("span", `font-size:${size}px`, w.text, box);
        s.dataset.cor = colors[w.n] || "";
        return { s, w };
      });
      const width = box.getBoundingClientRect().width;
      if (width > LAYOUT.captionW) spans.forEach(({ s }) => { s.style.fontSize = `${(size * LAYOUT.captionW / width).toFixed(1)}px`; });
      CAPS.push({ g, box, spans, ini: b.ini, fim: b.fim, cena: cena.cena });
    }
  }
}

function renderCaptions(t) {
  for (const c of CAPS) {
    const on = t >= c.ini && t < c.fim;
    c.g.style.visibility = on ? "visible" : "hidden";
    if (!on) continue;
    c.box.style.transform = `scale(${(0.9 + 0.1 * ease.back(prog(t, c.ini, 0.2))).toFixed(4)})`;
    let active = -1;
    c.spans.forEach(({ w }, i) => { if (w.t <= t + 0.03) active = i; });
    c.spans.forEach(({ s }, i) => {
      const color = s.dataset.cor;
      s.style.color = color || (i === active ? CAPTION_ACTIVE : "#fff");
      s.style.opacity = i <= active ? "1" : "0.55";
    });
  }
}

// O navegador mantém poucos contextos WebGL (cerca de 16) e descarta os mais antigos: com muitas cenas 3D os quadros
// saíam brancos. Acima do limite, cada cena 3D é montada quando vai ser desenhada e liberada depois.
const MAX_VIVAS_3D = 2;                              // basta para uma transição (duas cenas no quadro)
const tem3d = (s) => s.root.querySelector("canvas[data-webgl]") != null;

function liberar(s) {
  for (const c of s.root.querySelectorAll("canvas[data-webgl]")) c.getContext("webgl2")?.getExtension("WEBGL_lose_context")?.loseContext();
  s.root.textContent = "";
  s.api = null;
}

async function montar(s) {
  const antes = EVENTS.length, display = s.root.style.display;
  s.root.style.display = "block";
  s.ctx = sceneContext(s.cena, s.root, s.falas);
  const mod = await import(`/episode/${s.cena.modulo}`);
  s.api = await mod.default(s.ctx);
  if (!s.api || typeof s.api.render !== "function") throw new Error(`o módulo ${s.cena.modulo} não devolveu render(t)`);
  if (s.api.relatorio) s.relatorio = s.api.relatorio();   // guardado: a cena pode ser liberada depois
  await Promise.all([...s.root.querySelectorAll("img")].map((im) => im.decode().catch(() => { throw new Error("imagem não carregou: " + im.src); })));
  if (s.montada) EVENTS.length = antes;               // os efeitos sonoros já foram agendados na primeira montagem
  s.montada = true;
  s.root.style.display = display;
}

window.iniciar = async (tl) => {
  TL = tl;
  EVENTS = []; SCENES = []; CAPS = [];
  LAYOUT = layoutFor(tl.dados.plataforma);
  const brand = tl.dados.marca || {};
  await loadFont(brand);
  baseStyle(brand, LAYOUT);
  document.body.innerHTML = "";
  const stage = el("div", "", "", document.body); stage.id = "palco";
  const layer = el("div", "", "", stage); layer.id = "cenas";
  const overlay = el("div", "", "", stage); overlay.id = "overlay";
  const cover = el("div", "", "", stage); cover.id = "capa";

  let cenas3d = 0;
  for (const falas of agrupar(tl.cenas)) {
    const cena = falas.length === 1 ? falas[0] : { ...falas[0], fim: falas.at(-1).fim };
    const s = { cena, falas, root: el("div", "", "", layer, "cena"), ctx: null, api: null, vis: 0, montada: false, usada: 0 };
    await montar(s);
    if (tem3d(s)) { s.e3d = true; if (++cenas3d > MAX_VIVAS_3D) liberar(s); }
    SCENES.push(s);
  }
  SCENES.forEach((s, i) => {
    const tr = transitionOf(i);
    if (tr.dur) EVENTS.push({ t: +(s.cena.ini - tr.dur / 2).toFixed(3), som: s.cena.transicao.som || "whoosh", dur: tr.dur, vol: s.cena.transicao.vol ?? 0.3 });
  });

  const badge = tl.dados.storyboard?.selo;
  if (badge !== false && brand.nome) {
    const b = el("div", `top:${LAYOUT.vertical ? LAYOUT.safe.y : 40}px;left:${LAYOUT.safe.x}px`, "", overlay, "selo");
    if (brand.retrato_url) { const im = el("img", "", null, b); im.src = brand.retrato_url; }
    else b.style.padding = "12px 26px 8px";
    el("b", "", brand.nome.toUpperCase(), b);
    overlay._badge = b;
  }
  buildCaptions(overlay);
  if (tl.dados.storyboard?.capa?.modulo) {
    const mod = await import(`/episode/${tl.dados.storyboard.capa.modulo}`);
    const montarCapa = () => mod.default(sceneContext({ ...tl.cenas[0], params: tl.dados.storyboard.capa }, cover));
    await montarCapa();
    CAPA = null;
    if (cover.querySelector("canvas[data-webgl]")) {      // capa 3D: libera a memória e remonta só quando for fotografada
      liberar({ root: cover });
      CAPA = async () => {
        const antes = EVENTS.length;
        await montarCapa();
        EVENTS.length = antes;
        await Promise.all([...cover.querySelectorAll("img")].map((im) => im.decode().catch(() => {})));
      };
    }
  }
  await document.fonts.ready;
  await Promise.all([...document.images].map((im) => im.decode().catch(() => { throw new Error("imagem não carregou: " + im.src); })));
  EVENTS.sort((a, b) => a.t - b.t);
  await window.render(0);
  return EVENTS;
};

/** Espera o navegador terminar de pintar. Sem isso, o contorno de texto em movimento mudava entre gravações iguais. */
const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

window.render = async (t) => {
  await draw(t);
  await painted();
};

async function draw(t) {
  lastT = t;
  const cover = document.getElementById("capa"), layer = document.getElementById("cenas"), overlay = document.getElementById("overlay");
  const isCover = t < 0;
  cover.style.display = isCover ? "block" : "none";
  layer.style.display = isCover ? "none" : "";
  overlay.style.display = isCover ? "none" : "";
  if (isCover) {
    if (CAPA && !cover.firstChild) await CAPA();
    return;
  }
  for (let i = 0; i < SCENES.length; i++) {
    const s = SCENES[i];
    const trIn = transitionOf(i), trOut = i + 1 < SCENES.length ? transitionOf(i + 1) : null;
    const start = i === 0 ? -Infinity : s.cena.ini - trIn.dur / 2;
    const end = trOut ? s.cena.fim + trOut.dur / 2 : Infinity;
    const on = t >= start && t < end;
    s.vis = on ? 1 : 0;
    s.root.style.display = on ? "block" : "none";
    if (!on) continue;
    let fx = {};
    if (trIn.dur && t < s.cena.ini + trIn.dur / 2) { fx = TRANSITIONS[trIn.tipo](prog(t, start, trIn.dur), trIn.foco).in; s.vis = 0.5; }
    if (trOut && trOut.dur && t >= s.cena.fim - trOut.dur / 2) { fx = TRANSITIONS[trOut.tipo](prog(t, s.cena.fim - trOut.dur / 2, trOut.dur), trOut.foco).out; s.vis = 0.5; }
    applyFx(s.root, fx);
    s.root.style.zIndex = String(i + 1);
    if (!s.api) await montar(s);
    s.usada = ++relogio;
    await s.api.render(t);
  }
  // libera as cenas 3D usadas há mais tempo (nunca as que estão no quadro atual)
  const vivas = SCENES.filter((s) => s.e3d && s.api);
  vivas.sort((a, b) => b.usada - a.usada);
  for (const s of vivas.slice(MAX_VIVAS_3D)) if (!s.vis) liberar(s);
  const badge = overlay._badge;
  if (badge) {
    const cur = TL.cenas.find((c) => t >= c.ini && t < c.fim);
    badge.style.display = cur?.params?.selo === false ? "none" : "";
  }
  renderCaptions(t);
}

/** Retângulos dos objetos principais no último quadro desenhado (para o QA de enquadramento). */
window.__qa = () => {
  const out = [];
  for (const s of SCENES) {
    if (s.vis < 1) continue;                       // durante transições os objetos saem de quadro de propósito
    const found = [];
    for (const sub of s.ctx._subjects) {
      const node = sub.element;
      const cs = getComputedStyle(node);
      if (cs.display === "none" || cs.visibility === "hidden" || +cs.opacity < 0.5) continue;
      const r = node.getBoundingClientRect();
      found.push({ name: sub.name, rect: { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }, bleed: sub.bleed || 0 });
    }
    for (const x of s.api.subjects ? s.api.subjects(lastT) : []) found.push(x);
    for (const f of found) out.push({ scene: falaEm(s.falas, lastT).cena, t: lastT, ...f });
  }
  const captions = [];
  for (const c of CAPS) {
    if (c.g.style.visibility !== "visible") continue;
    const r = c.box.getBoundingClientRect();
    captions.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom });
  }
  return { subjects: out, captions, safe: LAYOUT.safe, W: LAYOUT.W, H: LAYOUT.H, buttons: LAYOUT.buttons, bottom: LAYOUT.bottom };
};
/** Relatórios que as cenas fornecem (câmera, planos, validação) para o QA e o manifesto. */
window.__relatorios = () => SCENES.filter((s) => s.relatorio).map((s) => ({ cenas: s.falas.map((c) => c.cena), ini: s.cena.ini, fim: s.cena.fim, ...s.relatorio }));
window.__info = () => {
  const c = document.createElement("canvas").getContext("webgl2");
  if (!c) return { webgl: null };
  const d = c.getExtension("WEBGL_debug_renderer_info");
  return { webgl: d ? c.getParameter(d.UNMASKED_RENDERER_WEBGL) : "webgl2" };
};
