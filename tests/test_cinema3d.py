"""Motor cinema 3D dentro do modo composicao: grupo contínuo, chave de cache, voz por cena, sons, QA e render real.
Os testes de navegador usam a narração sintética (provedor `arquivo`), sem rede."""
import asyncio
import copy
import os
import subprocess
import sys

import numpy as np
import pytest
import yaml

from engine import composition, produce
from engine.audio import asr, sfx, sfx_cinema, tts
from engine.qa import composition_qa as qa
from engine.renderer import segments
from engine.shared.contracts import ContratoInvalido, validar
from engine.shared.paths import RAIZ, ffmpeg

from projeto_teste import criar, voz_sintetica

sem_pacotes = pytest.mark.skipif(not (RAIZ / "node_modules" / "three").is_dir(), reason="rode `npm ci` (Three.js ausente)")

MUNDO = """
import { cena3d } from "/engine/web/cinema3d/adaptador.js";
import { V3 } from "/engine/web/cinema3d/base.js";
import { criarMascote } from "/engine/web/cinema3d/atores.js";
import { criarCeu } from "/engine/web/cinema3d/mundo.js";
export default (ctx) => cena3d(ctx, (episodio) => {
  window.__montagens = (window.__montagens || 0) + 1;
  const E = episodio({});
  criarCeu(E.cena, { topo: 0x5aa6e6, meio: 0xa9d6f2, horiz: 0xfbe9bd, sol: [0.35, 0.6, 0.55], forca: 2.6, hemi: 1.15 });
  const m = criarMascote({}); m.nome = "mascote"; E.cena.add(m.raiz);
  const mundo = (t) => { m.raiz.rotation.y = Math.sin(t) * 0.4; m.animar({ t, fala: E.falaDe("mascote", t) }); };
  const plano = (id, de, ate, z) => ({ id, de, ate, cam: () => ({ pos: V3(0, 1.4, z), alvo: V3(0, 0.45, 0), fov: 40 }),
    sujeitos: [{ obj: m.raiz, nome: "mascote" }] });
  const corte = E.C(2).ini;
  E.som(0.05, "womp"); E.som(corte, "plim");
  return E.finalizar({ planos: [plano("a", 0, corte, 7), plano("b", corte, E.FIM, 6)], mundo, sons: E.sons,
    secoes: [[0, E.FIM, "suspense"]] });
});
"""


@pytest.fixture(autouse=True)
def sem_reconhecedor(monkeypatch):
    monkeypatch.setattr(asr, "disponivel", lambda: False)


def _yaml(arq, dados):
    arq.write_text(yaml.safe_dump(dados, allow_unicode=True, sort_keys=False), encoding="utf-8")


def projeto_3d(raiz, *, trilha=None):
    """Projeto de teste + 4 falas: 2D, grupo 3D de duas falas e 2D."""
    ep = criar(raiz)
    rot = yaml.safe_load((ep / "scripts" / "roteiro.yaml").read_text(encoding="utf-8"))
    story = yaml.safe_load((ep / "scenes" / "storyboard.yaml").read_text(encoding="utf-8"))
    modulo_2d = (ep / "scenes" / "um.js").read_text(encoding="utf-8")
    (ep / "scenes" / "mundo.js").write_text(MUNDO, encoding="utf-8")
    (ep / "scenes" / "fim.js").write_text(modulo_2d, encoding="utf-8")
    textos = {"um": "primeira fala em duas dimensões", "m1": "o mundo começa nesta fala aqui agora",
              "m2": "e continua nesta outra fala também sim", "fim": "por fim volta para duas dimensões"}
    rot["cenas"], cenas = [], []
    for i, (nome, texto) in enumerate(textos.items()):
        voz_sintetica(ep / "assets" / "voz" / f"{i:02d}.wav", texto.split())
        c = {"id": f"{i:02d}", "cena": nome, "objetivo": "teste", "narracao": texto, "audio": f"assets/voz/{i:02d}.wav"}
        tres_d = nome.startswith("m")
        if tres_d:
            c["quem"] = "mascote"
        rot["cenas"].append(c)
        s = {"cena": nome, "tecnica": "3d" if tres_d else "2d", "modulo": "mundo.js" if tres_d else f"{nome}.js", "visual": ["x"]}
        if tres_d:
            s["continua"] = True
        cenas.append(s)
    story["cenas"] = cenas
    story["producao"] = {"motor": "composicao", "fps": 30, "perfil_webgl": "gpu"}
    if trilha:
        story["audio"]["trilha"] = trilha
    _yaml(ep / "scripts" / "roteiro.yaml", rot)
    _yaml(ep / "scenes" / "storyboard.yaml", story)
    return ep


# ---------------------------------------------------------------- sem navegador
def test_grupos_juntam_so_cenas_seguidas_com_continua_e_mesmo_modulo():
    c = lambda m, k=False: {"modulo": m, **({"continua": True} if k else {})}
    cenas = [c("a.js"), c("w.js", True), c("w.js", True), c("w.js"), c("w.js", True), c("z.js", True), c("w.js", True)]
    assert [len(g) for g in composition.grupos(cenas)] == [1, 2, 1, 1, 1, 1]


@sem_pacotes
def test_chave_de_cache_cobre_o_grupo_inteiro(tmp_path):
    p = produce.preparar(projeto_3d(tmp_path))
    TL, plat, prod = p["TL"], p["plat"], {**p["prod"], "segmento_s": 0.5}
    digital = segments.impressao_digital(TL, p["pasta"], p["marca_pasta"])
    base = segments.planejar(TL, plat, prod, digital)
    do_grupo = [i for i, s in enumerate(base) if "m1" in s["cenas"]]
    assert all("m2" in base[i]["cenas"] for i in do_grupo), "quem tem uma fala do grupo tem todas"

    mudado = copy.deepcopy(TL)                                      # muda a 1ª fala do grupo sem mudar os tempos
    mudado["cenas"][1]["amp"] = [0.0] * len(mudado["cenas"][1]["amp"])
    novo = segments.planejar(mudado, plat, prod, digital)
    assert all(base[i]["chave"] != novo[i]["chave"] for i in do_grupo), "o grupo inteiro precisa ser regravado"
    fim_do_grupo = TL["cenas"][2]["fim"]
    assert any(base[i]["n0"] / plat["fps"] > TL["cenas"][1]["fim"] + 0.8 for i in do_grupo), "há segmentos longe da 1ª fala"

    mudado = copy.deepcopy(TL)                                      # muda só a última cena 2D
    mudado["cenas"][3]["params"] = {"x": 1}
    novo = segments.planejar(mudado, plat, prod, digital)
    longe = [i for i, s in enumerate(base) if s["n1"] / plat["fps"] <= fim_do_grupo - 0.8]
    assert longe and all(base[i]["chave"] == novo[i]["chave"] for i in longe), "o grupo não pode ser regravado"


@sem_pacotes
def test_transicao_dentro_do_grupo_e_trilha_desconhecida_sao_erros(tmp_path):
    ep = projeto_3d(tmp_path)
    arq = ep / "scenes" / "storyboard.yaml"
    story = yaml.safe_load(arq.read_text(encoding="utf-8"))
    story["cenas"][2]["transicao"] = {"tipo": "fade", "dur": 0.3}
    _yaml(arq, story)
    with pytest.raises(ContratoInvalido, match="grupo contínuo"):
        produce.preparar(ep)
    del story["cenas"][2]["transicao"]
    story["audio"]["trilha"] = "jazz"
    _yaml(arq, story)
    with pytest.raises(ContratoInvalido, match="trilha"):
        produce.preparar(ep)


def test_sons_novos_sao_deterministicos_e_nao_substituem_os_antigos():
    antigos = ["whoosh", "pop", "plim", "tique", "carimbo"]
    assert all(sfx.SONS[n].__module__ == "engine.audio.sfx" for n in antigos)
    assert not set(antigos) & set(sfx_cinema.SONS)
    for nome in sfx_cinema.SONS:
        a, b = sfx.gerar({"som": nome}), sfx.gerar({"som": nome})
        assert len(a) > 1000 and np.array_equal(a, b), nome
        assert 0 < np.abs(a).max() <= 0.951, nome


def test_trilha_em_secoes(tmp_path):
    arq = tmp_path / "t.wav"
    sfx_cinema.trilha([[0, 1, "comico"], [1, 2, "silencio"], [2, 3, "caos"]], 3.0, arq)
    x, taxa = qa._pcm(arq)
    assert abs(len(x) / taxa - 3.0) < 0.01
    assert qa._db(x[: taxa // 2]) > -45 and qa._db(x[int(1.6 * taxa): int(1.9 * taxa)]) < qa._db(x[: taxa // 2]) - 10
    with pytest.raises(ValueError, match="modo de trilha"):
        sfx_cinema.trilha([[0, 1, "valsa"]], 1.0, arq)


def test_voz_por_cena_agrupa_por_configuracao(tmp_path, monkeypatch):
    usados = []

    class Falsa(tts.ProvedorVoz):
        def __init__(self, cfg):
            self.cfg = cfg

        def sintetizar(self, falas, pasta, refazer=False):
            usados.append((self.cfg.get("ritmo"), [f["id"] for f in falas], [f["narracao"] for f in falas]))
            return {f["id"]: {} for f in falas}

    monkeypatch.setattr(tts, "provedor", Falsa)
    cenas = [{"id": "1", "narracao": "NASA"}, {"id": "2", "narracao": "oi", "voz": {"ritmo": "+9%"}}, {"id": "3", "narracao": "tchau"}]
    out = tts.sintetizar_cenas({"provedor": "arquivo", "pronuncia": {"NASA": "nasa"}}, cenas, tmp_path)
    assert set(out) == {"1", "2", "3"}
    assert usados == [(None, ["1", "3"], ["nasa", "tchau"]), ("+9%", ["2"], ["oi"])]


def test_contrato_da_voz_por_cena():
    rot = {"episodio": "e", "titulo": "t", "voz": {"provedor": "windows"},
           "cenas": [{"id": "1", "cena": "a", "objetivo": "o", "narracao": "n", "quem": "x", "voz": {"ritmo": "+5%"}}]}
    assert validar("roteiro", rot) == []
    rot["cenas"][0]["voz"] = {"provedor": "edge"}
    assert any("voz.nome" in e for e in validar("roteiro", rot))


def test_palavras_estimadas_cobrem_a_duracao():
    ps = tts.palavras_estimadas("Olá, mundo — tudo bem?", 2.0)
    assert [p["w"] for p in ps] == ["Olá", "mundo", "tudo", "bem"]
    assert abs(ps[-1]["t"] + ps[-1]["d"] - 2.0) < 0.01


@pytest.mark.skipif(os.name != "nt", reason="a voz do Windows só existe no Windows")
def test_voz_do_windows_gera_audio_offline(tmp_path):
    try:
        out = tts.WindowsTTS("", idioma="pt").sintetizar([{"id": "01", "narracao": "Teste de voz offline."}], tmp_path)
    except RuntimeError as e:
        if "nao encontrada" in str(e):
            pytest.skip("não há voz do Windows em português nesta máquina")
        raise
    assert out["01"]["dur"] > 0.5 and out["01"]["tempos_estimados"] and len(out["01"]["palavras"]) == 4


def test_validacao_de_camera_vira_problema_ou_aviso():
    rel = [{"cenas": ["m1"], "ini": 2.0, "validacao": [
        {"plano": "a", "de": 0, "ate": 3, "problemas": ["câmera dentro do chão", "pé afundado 0.20 no chão"]},
        {"plano": "b", "de": 3, "ate": 12, "problemas": []}]}]
    problemas, avisos = qa.checar_cameras(rel)
    assert len(problemas) == 1 and "dentro do chão" in problemas[0]
    assert any("pé afundado" in a for a in avisos) and any("sem corte" in a for a in avisos)


# ---------------------------------------------------------------- navegador
def _pixels(arq):
    raw = subprocess.run([ffmpeg(), "-v", "error", "-i", str(arq), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).astype(np.int16)


@sem_pacotes
@pytest.mark.navegador
def test_mundo_continuo_monta_uma_vez_e_independe_da_ordem(tmp_path):
    p = produce.preparar(projeto_3d(tmp_path))
    c = p["TL"]["cenas"]
    ts = [round(c[1]["voz_ini"] + 0.5, 2), round(c[2]["voz_ini"] + 0.5, 2), round(c[3]["voz_ini"] + 0.3, 2)]

    async def run():
        from playwright.async_api import async_playwright
        async with async_playwright() as pw:
            nav, _, pg, eventos = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"],
                                                              {**p["prod"], "escala": 0.3})
            fotos, dados = [], []
            for n, t in enumerate(ts + list(reversed(ts))):
                await pg.evaluate("t => window.render(t)", t)
                arq = tmp_path / f"{n}.png"
                await pg.screenshot(path=str(arq))
                fotos.append(_pixels(arq))
                dados.append(await pg.evaluate("window.__qa()"))
            montagens = await pg.evaluate("window.__montagens")
            relatorios = await pg.evaluate("window.__relatorios()")
            await nav.close()
            return fotos, dados, montagens, relatorios, eventos

    fotos, dados, montagens, relatorios, eventos = asyncio.run(run())
    assert montagens == 1, "o grupo de duas falas é um mundo só"
    for i in range(3):                                              # GPU não é idêntica byte a byte (medido: 1/255)
        d = np.abs(fotos[i] - fotos[5 - i])
        assert d.max() <= 2 or (d > 2).mean() < 0.0001, f"instante {ts[i]} mudou com a ordem (máx {d.max()})"
    assert np.abs(fotos[0] - fotos[1]).mean() > 1, "a câmera mudou entre as falas do mundo"
    assert [s["scene"] for s in dados[0]["subjects"]] == ["m1"] and [s["scene"] for s in dados[1]["subjects"]] == ["m2"]
    assert [x["id"] for x in relatorios[0]["planos"]] == ["a", "b"] and relatorios[0]["cenas"] == ["m1", "m2"]
    musica = [e for e in eventos if e["som"] == "__musica"]
    assert musica and abs(musica[0]["secoes"][0][0] - c[1]["ini"]) < 0.002, "a trilha usa o tempo global"
    assert any(e["som"] == "womp" and abs(e["t"] - c[1]["ini"] - 0.05) < 0.002 for e in eventos)


@sem_pacotes
@pytest.mark.navegador
def test_faixas_paralelas_nao_criam_salto_no_mundo_continuo(tmp_path):
    """Mesmo vídeo em série e em 2 faixas: o mesmo número de quadros, a mesma imagem (GPU: com tolerância) e o mesmo áudio."""
    a = produce.produzir(projeto_3d(tmp_path / "a", trilha="cinema"), modo="preview", faixas=1, com_qa=False)
    b = produce.produzir(projeto_3d(tmp_path / "b", trilha="cinema"), modo="preview", faixas=2, com_qa=False)
    assert b["render"]["faixas"] == 2 and b["render"]["segmentos"] > 2

    def decodificar(video, *saida):
        return subprocess.run([ffmpeg(), "-v", "error", "-i", str(video), *saida, "-"], capture_output=True, check=True).stdout

    def quadros(video):
        raw = decodificar(video, "-vf", "scale=270:480,format=gray", "-f", "rawvideo")
        return np.frombuffer(raw, np.uint8).astype(np.int16).reshape(-1, 480, 270)

    qa_, qb = quadros(a["video"]), quadros(b["video"])
    assert len(qa_) == len(qb) == a["render"]["quadros"]
    pior = np.abs(qa_ - qb).mean(axis=(1, 2)).max()
    assert pior < 1.0, f"um quadro difere entre série e paralelo (média {pior:.2f}/255)"
    assert decodificar(a["video"], "-vn", "-f", "s16le") == decodificar(b["video"], "-vn", "-f", "s16le")


@sem_pacotes
@pytest.mark.navegador
def test_producao_com_cinema3d_trilha_e_manifesto(tmp_path):
    r = produce.produzir(projeto_3d(tmp_path, trilha="cinema"), modo="preview", faixas=2)
    q, d = r["qa"], r["manifesto"]["descricao_producao"]
    assert q["tecnico"]["medidas"]["video"]["quadros"] == r["render"]["quadros"]
    assert q["manifesto"]["resultado"] == "APROVADO", q["manifesto"]["problemas"]
    assert q["visual"]["cameras"][0]["cenas"] == ["m1", "m2"]
    assert "mascote/mascote" not in q["visual"]["enquadramento"]["objetos_verificados"]
    assert {"m1/mascote", "m2/mascote"} <= set(q["visual"]["enquadramento"]["objetos_verificados"])
    assert d["audio"]["trilha"] == "cinema" and r["audio"]["fundo"] is not None
    assert d["mundos_3d"][0]["planos_de_camera"] == 2 and d["mundos_3d"][0]["luzes"]
    assert d["personagens"] == ["mascote"] and d["orientacao"] == "vertical"
