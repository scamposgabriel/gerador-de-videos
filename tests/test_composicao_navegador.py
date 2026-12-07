"""Modo composicao no navegador (sem rede): render, retomada, cache, paralelismo, determinismo 2D/3D e QA visual real."""
import asyncio
import json
import subprocess
import sys

import pytest
import yaml
from playwright.async_api import async_playwright

from engine import produce
from engine.audio import asr
from engine.qa import composition_qa as qa
from engine.qa import determinism
from engine.renderer import segments
from engine.shared.paths import RAIZ, ffmpeg

from projeto_teste import criar, voz_sintetica

pytestmark = [pytest.mark.navegador,
              pytest.mark.skipif(not (RAIZ / "node_modules" / "three").is_dir(), reason="rode `npm ci` (Three.js ausente)")]


@pytest.fixture(autouse=True)
def sem_reconhecedor(monkeypatch):
    monkeypatch.setattr(asr, "disponivel", lambda: False)            # a voz de teste é um tom: não há fala para reconhecer


def _quadros(video):
    out = subprocess.run([ffmpeg(), "-v", "error", "-i", str(video), "-map", "0:v", "-f", "framemd5", "-"],
                         capture_output=True, text=True, check=True).stdout
    return [linha.split(",")[-1].strip() for linha in out.splitlines() if linha and not linha.startswith("#")]


def test_interrompe_retoma_e_reaproveita(tmp_path, monkeypatch):
    ep = criar(tmp_path)
    monkeypatch.setenv("VIDEO_FALHAR_APOS_SEGMENTOS", "1")
    with pytest.raises(RuntimeError, match="interrupção simulada"):
        produce.produzir(ep, modo="preview", faixas=1, com_qa=False)
    ck = json.loads(next((ep / "output" / ".cache").glob("*/checkpoint.json")).read_text())
    assert ck["estado"] == "interrompido" and sum(s["pronto"] for s in ck["segmentos"]) == 1
    monkeypatch.delenv("VIDEO_FALHAR_APOS_SEGMENTOS")
    r = produce.produzir(ep, modo="preview", faixas=1, com_qa=False)["render"]
    assert r["segmentos_reaproveitados"] == 1 and r["quadros_renderizados"] < r["quadros"]
    r2 = produce.produzir(ep, modo="preview", faixas=1, com_qa=False)["render"]
    assert r2["quadros_renderizados"] == 0 and r2["segmentos_reaproveitados"] == r2["segmentos"]
    assert json.loads((ep / "output" / "status.json").read_text())["episodio"] == "t1"


def test_paralelo_produz_os_mesmos_quadros_que_em_serie(tmp_path):
    a = produce.produzir(criar(tmp_path / "a"), modo="preview", faixas=1, com_qa=False)
    b = produce.produzir(criar(tmp_path / "b"), modo="preview", faixas=3, com_qa=False)
    qa_, qb = _quadros(a["video"]), _quadros(b["video"])
    assert len(qa_) == a["render"]["quadros"] and qa_ == qb


def test_determinismo_2d_e_3d_em_qualquer_ordem(tmp_path):
    ep = criar(tmp_path, com_3d=True)
    total = produce.preparar(ep)["TL"]["total"]
    ts = [0.3, round(total - 0.5, 2), round(total - 0.9, 2)]
    a = [p.read_bytes() for p in produce.fotos(ep, ts, destino=tmp_path / "x", escala=0.3)]
    b = [p.read_bytes() for p in produce.fotos(ep, list(reversed(ts)), destino=tmp_path / "y", escala=0.3)]
    assert a == list(reversed(b)), "o mesmo instante precisa gerar os mesmos pixels, em qualquer ordem"
    assert a[1] != a[2], "o personagem 3D precisa se mover entre dois instantes"


def test_mesmo_instante_repetido_nao_acumula_o_olhar(tmp_path):
    """O mixer do Three não reescreve o osso quando a pose não muda: o olhar somado por cima acumulava."""
    ep = criar(tmp_path, com_3d=True)
    t = round(produce.preparar(ep)["TL"]["total"] - 0.5, 2)
    p = produce.preparar(ep)

    async def run():
        async with async_playwright() as pw:
            nav, _, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], {**p["prod"], "escala": 0.3})
            fotos = []
            for _ in range(4):
                await pg.evaluate("t => window.render(t)", t)
                fotos.append(await pg.screenshot())
            await nav.close()
            return fotos
    fotos = asyncio.run(run())
    assert all(f == fotos[0] for f in fotos), determinism.diferenca(fotos[0], fotos[-1])


def test_producao_com_qa_e_formato_horizontal(tmp_path):
    ep = criar(tmp_path)
    r = produce.produzir(ep, modo="preview", formato="youtube_longo")
    v = r["qa"]["tecnico"]["medidas"]["video"]
    assert (v["largura"], v["altura"]) == (960, 540)
    assert r["qa"]["visual"]["resultado"] == "APROVADO", r["qa"]["visual"]["problemas"]
    assert r["qa"]["artistico"]["resultado"] == "REVISÃO HUMANA PENDENTE"


@pytest.mark.parametrize("formato", ["vertical_universal", "youtube_longo"])
def test_qa_visual_reprova_objeto_sob_a_legenda(tmp_path, formato):
    p = produce.preparar(criar(tmp_path, params={"sobLegenda": True}), formato)
    problemas, _, _ = qa.checar_enquadramento(asyncio.run(qa._amostrar(p, 0.25)))
    assert any("legenda cobre" in x for x in problemas)


@pytest.mark.parametrize("formato", ["vertical_universal", "youtube_longo"])
def test_cenas_do_teste_e_do_esqueleto_passam_nos_dois_formatos(tmp_path, formato):
    from engine import scaffold
    ep = tmp_path / "episodes" / "novo"
    criar(tmp_path)
    scaffold.novo(ep, "teste", "Título de um episódio com várias palavras")
    voz_sintetica(ep / "assets" / "voz" / "01.wav", ["uma", "legenda", "bastante", "comprida", "extraordinariamente"])
    rot = yaml.safe_load((ep / "scripts" / "roteiro.yaml").read_text(encoding="utf-8"))
    rot["voz"] = {"provedor": "arquivo"}
    for c in rot["cenas"]:
        c["audio"] = "assets/voz/01.wav"
        c["narracao"] = "uma legenda bastante comprida extraordinariamente"
    (ep / "scripts" / "roteiro.yaml").write_text(yaml.safe_dump(rot, allow_unicode=True), encoding="utf-8")
    for pasta in (ep, tmp_path / "episodes" / "t1"):
        problemas, _, _ = qa.checar_enquadramento(asyncio.run(qa._amostrar(produce.preparar(pasta, formato), 0.25)))
        assert problemas == []


def test_texto_usa_a_fonte_embutida_e_nao_a_do_sistema(tmp_path):
    p = produce.preparar(criar(tmp_path))

    async def run():
        async with async_playwright() as pw:
            nav, _, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], p["prod"])
            r = await pg.evaluate("""() => [[...document.fonts].filter(f => f.family === 'Padrao' && f.status === 'loaded').length,
                                          getComputedStyle(document.body).fontFamily]""")
            await nav.close()
            return r
    carregadas, familia = asyncio.run(run())
    assert carregadas == 2 and "system-ui" not in familia


def test_qa_visual_reprova_objeto_fora_do_quadro(tmp_path):
    ep = criar(tmp_path, params={"fora": True})
    p = produce.preparar(ep)
    amostras = asyncio.run(qa._amostrar(p, 0.5))
    problemas, _, _ = qa.checar_enquadramento(amostras)
    assert any("fora do quadro" in x and "caixa" in x for x in problemas)


@pytest.mark.skipif(sys.platform != "darwin", reason="igualdade byte a byte só foi medida no macOS")
def test_orbi_versionado_e_o_que_o_codigo_gera(tmp_path):
    from engine.tools.personagem3d import gerar
    novo = tmp_path / "orbi.glb"
    gerar(novo)
    assert novo.read_bytes() == (RAIZ / "brand" / "orbi" / "modelo" / "orbi.glb").read_bytes()


MODULO_COR = """
import { createStage } from "/engine/web/three/stage.js";
export default async function (ctx) {
  const stage = createStage(ctx.root, { W: ctx.layout.W, H: ctx.layout.H, background: [ctx.params.cor, ctx.params.cor], samples: 2 });
  stage.setCamera({ pos: [0, 0, 5], target: [0, 0, 0], fov: 30 });
  ctx.sfx(ctx.ini + 0.1, "pop");
  return { render() { stage.render({ vignette: 0, bloom: 0, ao: 0 }); } };
}
"""


def test_muitas_cenas_3d_nao_perdem_o_contexto(tmp_path):
    """O navegador descarta contextos WebGL antigos (limite perto de 16): as primeiras cenas saíam em branco."""
    ep = criar(tmp_path)
    n = 20
    cores = ["#c02020" if i % 2 == 0 else "#2020c0" for i in range(n)]
    rot = yaml.safe_load((ep / "scripts" / "roteiro.yaml").read_text(encoding="utf-8"))
    story = yaml.safe_load((ep / "scenes" / "storyboard.yaml").read_text(encoding="utf-8"))
    rot["cenas"], story["cenas"] = [], []
    for i, cor in enumerate(cores):
        voz_sintetica(ep / "assets" / "voz" / f"{i:02d}.wav", ["um"])
        rot["cenas"].append({"id": f"{i:02d}", "cena": f"c{i}", "objetivo": "teste", "narracao": "um", "audio": f"assets/voz/{i:02d}.wav"})
        story["cenas"].append({"cena": f"c{i}", "tecnica": "3d", "modulo": "cor.js", "visual": ["x"], "params": {"cor": cor, "legendas": False}})
    (ep / "scenes" / "cor.js").write_text(MODULO_COR, encoding="utf-8")
    (ep / "scripts" / "roteiro.yaml").write_text(yaml.safe_dump(rot, allow_unicode=True), encoding="utf-8")
    (ep / "scenes" / "storyboard.yaml").write_text(yaml.safe_dump(story, allow_unicode=True), encoding="utf-8")
    tl = produce.preparar(ep)["TL"]
    meio = [round((c["ini"] + c["fim"]) / 2, 2) for c in tl["cenas"]]
    ordem = [0, 1, n - 1, n // 2, 0]
    fotos = produce.fotos(ep, [meio[i] for i in ordem], destino=tmp_path / "q", escala=0.15)
    for i, foto in zip(ordem, fotos):
        r, _, b = subprocess.run([ffmpeg(), "-v", "error", "-i", str(foto), "-vf", "crop=1:1:iw/2:ih/2", "-f", "rawvideo",
                                  "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout[:3]
        assert (r > b + 60) if i % 2 == 0 else (b > r + 60), f"cena {i}: pixel central ({r}, ?, {b})"
