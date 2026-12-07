"""Projeto temporário do modo composicao, sem rede: a narração é um sinal sintético importado (provedor `arquivo`)."""
import json
import shutil
import wave
from pathlib import Path

import numpy as np
import yaml

GLB = Path(__file__).resolve().parents[1] / "brand" / "orbi" / "modelo" / "orbi.glb"

MODULO_2D = """
import { el, title } from "/engine/web/lib/d2.js";
export default async function (ctx) {
  el("div", "position:absolute;inset:0;background:var(--fundo)", "", ctx.root);
  const head = title(ctx.root, "CENA " + ctx.cena.cena.toUpperCase(), { x: 40, y: 400, w: ctx.layout.W - 80, size: 110, t0: ctx.ini });
  const x = ctx.params.fora ? ctx.layout.W - 60 : 300;
  // acima da legenda nos dois formatos; `sobLegenda` força o erro para testar o QA
  const y = ctx.params.sobLegenda ? ctx.layout.captionY - 150 : Math.min(700, ctx.layout.contentBottom - 300);
  const caixa = el("div", `position:absolute;left:${ctx.params.sobLegenda ? ctx.layout.W / 2 - 150 : x}px;top:${y}px;width:300px;height:300px;background:var(--destaque)`, "", ctx.root);
  ctx.subject("caixa", caixa);
  ctx.sfx(ctx.ini + 0.1, "pop");
  return { render(t) { head.update(t); caixa.style.transform = `rotate(${(t * 40) % 360}deg) scale(.7)`; } };
}
"""
MODULO_3D = """
import { createStage, studioLights, THREE } from "/engine/web/three/stage.js";
import { actor3d } from "/engine/web/characters/actor3d.js";
export default async function (ctx) {
  const stage = createStage(ctx.root, { W: ctx.layout.W, H: ctx.layout.H });
  studioLights(stage.scene);
  const ator = await actor3d(ctx, { parent: stage.scene, url: "/brand/orbi/modelo/orbi.glb", schedule: [{ t: ctx.ini, clip: "acena" }, { t: ctx.ini + 0.4, clip: "fala" }], look: [{ t: ctx.ini, v: [18, -6] }] });
  stage.setCamera({ pos: [0, 1.6, 7], target: [0, 1.3, 0], fov: 30 });
  return { render(t) { ator.update(t); stage.render({ aperture: 8, focus: 7 }); } };
}
"""


def _yaml(arq: Path, dados):
    arq.parent.mkdir(parents=True, exist_ok=True)
    arq.write_text(yaml.safe_dump(dados, allow_unicode=True, sort_keys=False), encoding="utf-8")


def voz_sintetica(arq: Path, palavras: list[str]) -> float:
    """Um "sílaba" por palavra (tom com envelope) e o arquivo .palavras.json com os tempos."""
    taxa, t, partes, tempos = 48000, 0.05, [np.zeros(int(0.05 * 48000))], []
    for i, w in enumerate(palavras):
        n = int(0.22 * taxa)
        x = np.arange(n) / taxa
        partes.append(0.35 * np.sin(2 * np.pi * (170 + 30 * (i % 3)) * x) * np.hanning(n))
        tempos.append({"t": round(t, 3), "d": 0.22, "w": w})
        partes.append(np.zeros(int(0.03 * taxa)))
        t += 0.25
    arq.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(arq), "wb") as f:
        f.setparams((1, 2, taxa, 0, "NONE", "not compressed"))
        f.writeframes((np.concatenate(partes) * 32767).astype("<i2").tobytes())
    arq.with_suffix(".palavras.json").write_text(json.dumps(tempos), encoding="utf-8")
    return t


def criar(raiz: Path, *, com_3d: bool = False, params: dict | None = None) -> Path:
    (raiz / "brand" / "teste").mkdir(parents=True, exist_ok=True)
    _yaml(raiz / "brand" / "teste" / "marca.yaml", {"nome": "Teste", "cores": {"fundo": "#FFD21A", "tinta": "#1C2A6B", "destaque": "#F27A1A"}})
    if com_3d:                                                       # /brand é servido a partir do projeto temporário
        (raiz / "brand" / "orbi" / "modelo").mkdir(parents=True, exist_ok=True)
        shutil.copyfile(GLB, raiz / "brand" / "orbi" / "modelo" / "orbi.glb")
    ep = raiz / "episodes" / "t1"
    falas = [("01", "um", "primeira fala de teste"), ("02", "dois", "segunda fala curta")]
    _yaml(ep / "briefing" / "briefing.yaml", {"id": "t1", "titulo": "Teste", "tema": "teste", "nicho": "teste", "publico": "teste",
          "objetivo": "teste", "idioma": "pt-BR", "plataformas": ["vertical_universal"], "duracao_alvo_s": [1, 10], "marca": "teste", "musica_de_fundo": False})
    _yaml(ep / "research" / "pesquisa.yaml", {"episodio": "t1", "afirmacoes": [{"id": "A1", "texto": "teste", "status": "verificado",
          "fontes": [{"titulo": "teste", "url": "https://example.org"}]}]})
    cenas, sb = [], []
    for i, (cid, nome, texto) in enumerate(falas):
        voz_sintetica(ep / "assets" / "voz" / f"{cid}.wav", texto.split())
        cenas.append({"id": cid, "cena": nome, "objetivo": "teste", "narracao": texto, "audio": f"assets/voz/{cid}.wav"})
        tresd = com_3d and i == 1
        sb.append({"cena": nome, "tecnica": "3d" if tresd else "2d", "modulo": f"{nome}.js", "visual": ["x"], "params": params or {},
                   **({"transicao": {"tipo": "fade", "dur": 0.3}} if i else {})})
        (ep / "scenes").mkdir(parents=True, exist_ok=True)
        (ep / "scenes" / f"{nome}.js").write_text(MODULO_3D if tresd else MODULO_2D, encoding="utf-8")
    _yaml(ep / "scripts" / "roteiro.yaml", {"episodio": "t1", "titulo": "Teste", "voz": {"provedor": "arquivo"}, "cenas": cenas})
    _yaml(ep / "scenes" / "storyboard.yaml", {"episodio": "t1", "plataforma": "vertical_universal", "pagina": "compositor",
          "producao": {"motor": "composicao", "fps": 30}, "tempos": {"intro_s": 0.1, "folga_s": 0.1, "fim_s": 0.2},
          "audio": {"musica": False, "efeitos": True}, "cenas": sb, "capa": {"titulo": "Teste", "instante_s": 0.5},
          "entrega": {"video": "t.mp4", "capa": "t.png"}})
    _yaml(ep / "assets" / "assets.yaml", {"itens": [{"caminho": "brand/teste/marca.yaml", "tipo": "marca", "origem": "teste", "licenca": "teste"}]})
    return ep
