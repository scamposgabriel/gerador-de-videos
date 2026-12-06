"""Integração (lenta, ~1 min): grava a POC e exige QA aprovado, sincronia medida e quadro idêntico byte a byte."""
import pytest

pytestmark = [pytest.mark.navegador, pytest.mark.lento]


def test_poc_aprovada():
    from engine.poc import rodar
    r = rodar(faixas=2)
    assert r["qa"]["resultado"] == "APROVADO", r["qa"]["problemas"]
    assert r["sincronia_marcadores"]["ok"], r["sincronia_marcadores"]
    assert r["determinismo"]["identicos"]
    v = r["qa"]["medidas"]["video"]
    assert (v["largura"], v["altura"], v["fps_nominal"], v["codec"]) == (1080, 1920, 30.0, "h264")
