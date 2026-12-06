import wave

import numpy as np

from engine.animation import timeline
from engine.audio import sfx, tts

ROTEIRO = {"cenas": [{"id": "01", "cena": "a", "narracao": "Um. Dois."}, {"id": "02", "cena": "b", "narracao": "Três."},
                     {"id": "03", "cena": "c", "narracao": "Quatro."}]}
AUDIOS = {"01": {"dur": 2.0, "palavras": [{"t": 0.0, "d": 0.4, "w": "Um"}]},
          "02": {"dur": 1.5, "palavras": []}, "03": {"dur": 1.0, "palavras": []}}


def test_linha_do_tempo_com_respiros():
    tl = timeline.construir(ROTEIRO, AUDIOS, {"intro_s": 0.5, "folga_s": 0.3, "fim_s": 2.0}, {}, {"a": 1.0, "c": 9.0})
    a, b, c = tl["cenas"]
    assert a["ini"] == 0.5 and a["pausa_depois"] == 1.0
    assert b["ini"] == round(0.5 + 2.0 + 0.3 + 1.0, 3)
    assert c["pausa_depois"] == 0.0                    # a última cena não tem respiro (o cartão final tem fim_s)
    assert tl["total"] == round(c["ini"] + 1.0 + 2.0, 3)
    assert a["fim"] == b["ini"] and c["fim"] == tl["total"]


def test_ritmo_em_palavras_por_segundo():
    cenas = [{"id": "01", "cena": "a", "dur": 2.0, "palavras": [{}] * 6}]
    assert timeline.ritmo(cenas)[0]["palavras_por_s"] == 3.0


def test_divisao_em_frases():
    assert tts.frases("Ele tá dançando? Não! Olha só.") == ["Ele tá dançando?", "Não!", "Olha só."]


def test_efeitos_sao_deterministicos():
    for nome in sfx.SONS:
        a, b = sfx.gerar({"som": nome}), sfx.gerar({"som": nome})
        assert np.array_equal(a, b), nome
        assert np.abs(a).max() <= 0.95 + 1e-9, nome


def test_faixa_de_efeitos_tem_a_duracao_pedida(tmp_path):
    arq = tmp_path / "efx.wav"
    sfx.faixa([{"t": 0.5, "som": "pop"}, {"t": 1.0, "som": "beep"}], 2.0, arq)
    with wave.open(str(arq)) as w:
        assert w.getnchannels() == 2 and w.getframerate() == 48000
        assert w.getnframes() == 96000
