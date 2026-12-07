"""Os exemplos de docs/09_EXEMPLOS.md: contratos válidos e quadros reais no navegador sem problema de enquadramento.

A narração é trocada por um sinal sintético (provedor `arquivo`) para rodar sem rede e em qualquer sistema.
Os quadros são desenhados de verdade, mas o MP4 não é codificado aqui (isso é feito pelos comandos do documento)."""
import asyncio
import shutil

import pytest
import yaml

from engine import produce
from engine.qa import composition_qa as qa
from engine.shared.paths import RAIZ

from projeto_teste import voz_sintetica

EXEMPLOS = ["exemplo-short-2d", "exemplo-short-3d", "exemplo-mixagem", "exemplo-cinema3d"]
sem_pacotes = pytest.mark.skipif(not (RAIZ / "node_modules" / "three").is_dir(), reason="rode `npm ci` (Three.js ausente)")


def copia(tmp_path, nome):
    ep = tmp_path / "episodes" / nome
    shutil.copytree(RAIZ / "episodes" / nome, ep, ignore=shutil.ignore_patterns("output", "reports", "narracao"))
    arq = ep / "scripts" / "roteiro.yaml"
    rot = yaml.safe_load(arq.read_text(encoding="utf-8"))
    rot["voz"] = {"provedor": "arquivo"}
    for c in rot["cenas"]:
        c.pop("voz", None)
        c["audio"] = f"assets/voz/{c['id']}.wav"
        voz_sintetica(ep / c["audio"], c["narracao"].split())
    arq.write_text(yaml.safe_dump(rot, allow_unicode=True, sort_keys=False), encoding="utf-8")
    return ep


def enquadramento(ep, **kw):
    p = produce.preparar(ep, **kw)
    amostras = asyncio.run(qa._amostrar(p, 0.5))
    problemas, _, medidas = qa.checar_enquadramento(amostras)
    cam_problemas, cam_avisos = qa.checar_cameras(amostras[0].get("cameras") or [])
    return problemas + cam_problemas, cam_avisos, medidas


def test_documento_cita_comandos_com_pastas_que_existem():
    texto = (RAIZ / "docs" / "09_EXEMPLOS.md").read_text(encoding="utf-8")
    for nome in EXEMPLOS:
        assert f"episodes/{nome}" in texto and (RAIZ / "episodes" / nome / "scenes" / "storyboard.yaml").is_file(), nome


@sem_pacotes
@pytest.mark.navegador
@pytest.mark.parametrize("nome", EXEMPLOS)
def test_exemplo_valido_e_bem_enquadrado(tmp_path, nome):
    problemas, _, medidas = enquadramento(copia(tmp_path, nome))
    assert problemas == []
    assert medidas["objetos_verificados"], "o exemplo precisa declarar objeto principal, senão o QA não confere nada"


@sem_pacotes
@pytest.mark.navegador
def test_exemplo_horizontal(tmp_path):
    problemas, _, medidas = enquadramento(copia(tmp_path, "exemplo-cinema3d"), formato="youtube_longo")
    assert problemas == [] and medidas["objetos_verificados"]


@sem_pacotes
@pytest.mark.navegador
def test_exemplo_de_qa_reprova_o_defeito_provocado(tmp_path):
    problemas, _, _ = enquadramento(copia(tmp_path, "exemplo-short-2d"), params={"empurrar": "900"})
    assert len(problemas) == 4 and all("fora do quadro" in x and "/numero" in x for x in problemas)


@sem_pacotes
def test_exemplo_de_mixagem_usa_so_climas_e_sons_que_existem():
    from engine.audio import sfx, sfx_cinema
    story = yaml.safe_load((RAIZ / "episodes" / "exemplo-mixagem" / "scenes" / "storyboard.yaml").read_text(encoding="utf-8"))
    assert {c["params"]["modo"] for c in story["cenas"]} == set(sfx_cinema.MODOS_TRILHA)
    assert all(c["params"]["efeito"] in sfx.SONS for c in story["cenas"])
