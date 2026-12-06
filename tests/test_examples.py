"""Os dois exemplos públicos precisam respeitar contratos e usar assets próprios."""
from pathlib import Path
from engine.pipeline import carregar, dados_marca
from engine.shared.paths import RAIZ

def test_os_dois_exemplos_validam():
    for ep in ("teste-mini-video", "saneamento-10s"):
        data=carregar(RAIZ / "episodes" / ep)
        assert data["briefing"]["marca"] in ("lumi","lia")
        assert len(data["roteiro"]["cenas"])==3
        assert len(data["storyboard"]["cenas"])==3

def test_mascotes_svg_proprios():
    for m in ("lumi","lia"):
        d=dados_marca(m)
        assert d["extensao_pose"]=="svg"
        assert Path(d["retrato_url"].removeprefix("file://")).name.endswith(".svg")
        assert Path(RAIZ / "brand" / m / "poses").is_dir()

def test_efeito_sem_nota_nao_gera_erro():
    from engine.audio.sfx import gerar
    for nome in ("plim","beep","pop"):
        x=gerar({"t":0,"som":nome,"nota":None})
        assert len(x)>0
