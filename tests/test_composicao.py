"""Modo composicao sem navegador: contratos, linha do tempo, voz, visemas, áudio, cache, QA (com falhas injetadas) e CLI."""
import copy
import hashlib
import json
import struct
import subprocess
import wave

import numpy as np
import pytest

from engine import composition, scaffold
from engine.audio import asr, mix_tracks, tts, visemes
from engine.cli import _parser, main
from engine.export import exportar
from engine.pipeline import carregar
from engine.qa import composition_qa as qa
from engine.qa import video_qa
from engine.renderer import segments
from engine.shared.config import plataforma, producao
from engine.shared.contracts import ContratoInvalido
from engine.shared.paths import RAIZ, ffmpeg, sha256

from projeto_teste import criar, voz_sintetica


def _preparar(ep):
    e = carregar(ep)
    audios = tts.provedor(e["roteiro"]["voz"]).sintetizar(
        [{"id": c["id"], "narracao": c["narracao"], "audio": c["audio"]} for c in e["roteiro"]["cenas"]], ep / "assets" / "narracao")
    return e, audios


# ---------------------------------------------------------------- contratos e linha do tempo
def test_linha_do_tempo_por_cena(tmp_path):
    ep = criar(tmp_path)
    e, audios = _preparar(ep)
    tl = composition.construir(e["roteiro"], e["storyboard"], audios, {})
    a, b = tl["cenas"]
    assert a["ini"] == 0 and a["fim"] == b["ini"] and tl["total"] == pytest.approx(b["fim_fala"] + 0.2, abs=0.002)
    assert a["visemas"] and a["amp"] and a["lipsync"]["nivel"].startswith("visemas")
    assert composition.validar_cenas(e["storyboard"], ep) == []


def test_fala_que_nao_cabe_e_erro_e_a_voz_nao_acelera(tmp_path):
    ep = criar(tmp_path)
    e, audios = _preparar(ep)
    s = copy.deepcopy(e["storyboard"])
    s["cenas"][1]["ini_s"] = 0.4
    with pytest.raises(ContratoInvalido, match="a voz não é acelerada"):
        composition.construir(e["roteiro"], s, audios, {})


def test_storyboard_invalido_e_reprovado(tmp_path):
    ep = criar(tmp_path)
    s = carregar(ep)["storyboard"]
    s["cenas"][0]["tecnica"] = "magica"
    s["cenas"][0]["modulo"] = "../../fora.js"
    s["cenas"][1]["transicao"] = {"tipo": "explosao"}
    erros = " ".join(composition.validar_cenas(s, ep))
    assert "tecnica" in erros and "não encontrado" in erros and "transicao" in erros


def test_novo_episodio_valida_e_nao_sobrescreve(tmp_path):
    ep = tmp_path / "episodes" / "meu-video"
    criados = scaffold.novo(ep, "orbi")
    assert (ep / "scenes" / "abertura.js") in criados
    r = scaffold.validar(ep)
    assert r["cenas"] == ["abertura"] and any("não verificada" in a for a in r["avisos"])
    (ep / "scenes" / "abertura.js").write_text("// editado", encoding="utf-8")
    assert scaffold.storyboard(ep) == []
    assert (ep / "scenes" / "abertura.js").read_text(encoding="utf-8") == "// editado"


def test_exemplo_generico_valida():
    r = scaffold.validar(RAIZ / "episodes" / "exemplo-composicao")
    assert r["cenas"] == ["ideia", "personagem", "mistura"]


# ---------------------------------------------------------------- voz, visemas e reconhecimento
def test_voz_importada_usa_tempos_do_arquivo_lateral(tmp_path):
    ep = criar(tmp_path)
    _, audios = _preparar(ep)
    assert [w["w"] for w in audios["01"]["palavras"]] == ["primeira", "fala", "de", "teste"]


def test_grafemas_do_portugues():
    v = lambda w: "".join(x for x, _ in visemes.grafemas_para_visemas(w))
    assert v("pato") == "PATU"
    assert v("você").startswith("FOS")
    assert v("chave") == "SAFI"
    assert v("quero").startswith("KE")


def test_boca_fecha_na_pausa_real(tmp_path):
    arq = tmp_path / "a.wav"
    taxa = 48000
    tom = 0.4 * np.sin(2 * np.pi * 180 * np.arange(int(0.4 * taxa)) / taxa)
    x = np.concatenate([tom, np.zeros(int(0.5 * taxa)), tom])
    with wave.open(str(arq), "wb") as w:
        w.setparams((1, 2, taxa, 0, "NONE", "not compressed"))
        w.writeframes((x * 32767).astype("<i2").tobytes())
    # o tempo informado pela palavra invade a pausa (como acontece com alguns TTS)
    trilha, _ = visemes.trilha([{"t": 0.0, "d": 0.8, "w": "casa"}, {"t": 0.9, "d": 0.4, "w": "azul"}], arq)
    na_pausa = [t for t in np.arange(0.46, 0.84, 0.02) if [v for v in trilha if v[0] <= t][-1][1] != "X"]
    assert not na_pausa
    assert visemes.metricas(trilha, arq)["fechada_no_silencio_pct"] == 100.0


def test_divergencia_e_casamento_de_palavras():
    assert asr.divergencia("tape o olho", "tape o olho")["wer"] == 0
    d = asr.divergencia("o ponto some", "o porto some")
    assert d["erros"] == 1 and d["diferencas"][0]["ouvido"] == "porto"
    p = asr.casar("um dois três", [{"t": 0.0, "d": 0.2, "w": "um"}, {"t": 0.8, "d": 0.2, "w": "três"}])
    assert [x["w"] for x in p] == ["um", "dois", "três"] and 0.2 <= p[1]["t"] < 0.8
    with pytest.raises(ValueError):
        asr.casar("abc", [{"t": 0, "d": 1, "w": "xyz"}])


def test_pronuncia_so_muda_a_fala():
    assert tts.aplicar_pronuncia("Modelo 3D e 3Dx", {"3D": "três dê"}) == "Modelo três dê e 3Dx"


def test_legenda_volta_a_grafia_original():
    faladas = [{"t": 0.0, "d": 0.3, "w": "Modelo"}, {"t": 0.4, "d": 0.2, "w": "três"}, {"t": 0.7, "d": 0.2, "w": "dê."},
               {"t": 1.0, "d": 0.2, "w": "três"}]
    r = composition.grafia_original(faladas, {"3D": "três dê"}, "Modelo 3D. três")
    assert [p["w"] for p in r] == ["Modelo", "3D", "três"]
    assert r[1]["t"] == 0.4 and r[1]["d"] == 0.5
    assert composition.grafia_original(faladas, None, "x") == faladas


# ---------------------------------------------------------------- áudio
def test_mixagem_respeita_pico_e_gera_trilhas(tmp_path):
    voz = tmp_path / "v.wav"
    voz_sintetica(voz, ["a"] * 12)
    out = tmp_path / "mix.wav"
    info = mix_tracks.mixar(voz, out, 3.2, lufs=-14, pico=-1.5)
    x, _ = qa._pcm(out)
    assert np.abs(x).max() <= 10 ** (-1.0 / 20)
    assert info["stem_voz"].is_file()


# ---------------------------------------------------------------- cache
def test_cache_invalida_so_o_que_mudou(tmp_path):
    ep = criar(tmp_path)
    e, audios = _preparar(ep)
    plat, prod = plataforma("vertical_universal"), producao({"motor": "composicao", "segmento_s": 0.25})
    tl = composition.construir(e["roteiro"], e["storyboard"], audios, {"plataforma": plat, "storyboard": e["storyboard"]})
    marca = tmp_path / "brand" / "teste"
    d1 = segments.impressao_digital(tl, ep, marca)
    a = segments.planejar(tl, plat, prod, d1)
    assert a == segments.planejar(tl, plat, prod, d1)
    (ep / "scenes" / "dois.js").write_text((ep / "scenes" / "dois.js").read_text() + "\n// mudou", encoding="utf-8")
    b = segments.planejar(tl, plat, prod, segments.impressao_digital(tl, ep, marca))
    mudou = [x["chave"] != y["chave"] for x, y in zip(a, b)]
    assert any(mudou) and not all(mudou)
    assert mudou[0] is False and mudou[-1] is True
    c = segments.planejar(tl, plat, {**prod, "crf": 30}, d1)
    assert all(x["chave"] != y["chave"] for x, y in zip(a, c))
    assert [(s["n0"], s["n1"]) for s in a] == [(s["n0"], s["n1"]) for s in c]


# ---------------------------------------------------------------- QA com falhas injetadas
def _amostra(rect, captions=()):
    return {"W": 1080, "H": 1920, "buttons": {"x": 930, "y": [950, 1750]}, "captions": list(captions),
            "subjects": [{"scene": "a", "name": "obj", "t": 1.0, "rect": rect}]}


def test_qa_de_enquadramento_detecta_falhas():
    ok = {"x0": 100, "y0": 400, "x1": 600, "y1": 900}
    assert qa.checar_enquadramento([_amostra(ok)])[:2] == ([], [])
    assert "fora do quadro" in qa.checar_enquadramento([_amostra({**ok, "x1": 1200})])[0][0]
    assert "legenda cobre" in qa.checar_enquadramento([_amostra(ok, [{"x0": 100, "y0": 700, "x1": 600, "y1": 800}])])[0][0]
    # caso real do CI: a legenda invadia 40 px de uma caixa de 296 px (4,02% da área) e passava no limite antigo
    caixa = {"x0": 302, "y0": 702, "x1": 598, "y1": 998}
    assert "legenda cobre" in qa.checar_enquadramento([_amostra(caixa, [{"x0": 558, "y0": 880, "x1": 1362, "y1": 968}])])[0][0]
    assert qa.checar_enquadramento([_amostra(caixa, [{"x0": 595, "y0": 880, "x1": 1362, "y1": 968}])])[0] == []   # dentro da tolerância
    assert "botões" in qa.checar_enquadramento([_amostra({"x0": 700, "y0": 1000, "x1": 1000, "y1": 1200})])[1][0]


def test_qa_de_audio_detecta_silencio_clipping_e_fundo_alto(tmp_path):
    def wav(nome, x):
        arq = tmp_path / nome
        with wave.open(str(arq), "wb") as w:
            w.setparams((1, 2, 48000, 0, "NONE", "not compressed"))
            w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())
        return arq
    t = np.arange(48000) / 48000
    voz = 0.3 * np.sin(2 * np.pi * 200 * t)
    cenas = [{"cena": "a", "voz_ini": 0.0, "fim_fala": 1.0}]
    bom = qa.checar_audio(cenas, wav("m.wav", voz), wav("v.wav", voz), wav("f.wav", voz * 0.05))
    assert bom[0] == [] and bom[1] == []
    assert "sem narração" in qa.checar_audio(cenas, wav("m2.wav", voz), wav("v2.wav", voz * 0), None)[0][0]
    assert "clipping" in qa.checar_audio(cenas, wav("m3.wav", voz * 10), wav("v3.wav", voz), None)[0][0]
    assert "fundo perto" in qa.checar_audio(cenas, wav("m4.wav", voz), wav("v4.wav", voz), wav("f4.wav", voz * 0.9))[1][0]


def test_qa_detecta_quadro_chapado_e_afirmacao_sem_verificacao():
    m = {"fps_amostra": 4, "media": [120], "contraste": [0.5], "estourado_pct": [0], "esmagado_pct": [0], "nitidez": [50]}
    assert "cor chapada" in qa.avaliar_quadros(m)[0][0]
    assert qa.avaliar_quadros(m, [(0.0, 0.1)]) == ([], [])
    tl = {"cenas": [{"cena": "a", "voz_ini": 2.0, "dur": 1.0, "palavras": [{"t": 0, "w": "x"}] * 3, "fala": "x"}]}
    p, a, _ = qa.checar_editorial(tl, {"afirmacoes": [{"id": "A1", "status": "nao_verificado", "fontes": []}]})
    assert "não verificada" in p[0] and "gancho lento" in a[0]


def test_qa_tecnico_detecta_video_congelado_e_silencio(tmp_path):
    v = tmp_path / "parado.mp4"
    subprocess.run([ffmpeg(), "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=red:s=320x568:r=30:d=3", "-f", "lavfi", "-i",
                    "anullsrc=r=48000:cl=stereo", "-t", "3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(v)], check=True)
    r = video_qa.verificar(v, {"largura": 1080, "altura": 1920, "fps": 30}, producao()["qa"], [])
    texto = " ".join(r["problemas"])
    assert r["resultado"] == "REPROVADO" and "resolução" in texto and "parada" in texto


def test_nunca_ha_aprovacao_artistica_automatica():
    tl = {"cenas": [{"ini": 0, "fala": "Oi?"}], "total": 3}
    assert "HEURÍSTICA" in qa.checar_retencao(tl)["natureza"]


# ---------------------------------------------------------------- 3D: o GLB de exemplo tem o que promete
def test_glb_de_exemplo_tem_esqueleto_morfos_e_clipes():
    b = (RAIZ / "brand" / "orbi" / "modelo" / "orbi.glb").read_bytes()
    assert b[:4] == b"glTF"
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    assert [a["name"] for a in j["animations"]] == ["parado", "fala", "acena", "aponta", "pensa", "comemora"]
    assert j["skins"] and len(j["skins"][0]["joints"]) == 18
    nomes = {t for m in j["meshes"] for t in m.get("extras", {}).get("targetNames", [])}
    assert {"abre", "larga", "redonda", "pisca", "levanta"} <= nomes
    assert len(b) < 700_000


# ---------------------------------------------------------------- camadas de boca (opcional: Pillow)
def test_camadas_de_boca_nao_alteram_a_arte(tmp_path):
    Image = pytest.importorskip("PIL.Image")
    from PIL import ImageDraw

    from engine.tools.mouth_layers import gerar
    marca = tmp_path / "brand" / "x"
    (marca / "poses").mkdir(parents=True)
    img = Image.new("RGBA", (200, 200), (254, 170, 105, 255))
    ImageDraw.Draw(img).ellipse([70, 100, 130, 130], fill=(255, 255, 255, 255), outline=(0, 0, 0, 255), width=4)
    img.save(marca / "poses" / "a.png")
    antes = sha256(marca / "poses" / "a.png")
    (marca / "marca.yaml").write_text("nome: x\n", encoding="utf-8")
    (marca / "personagem.yaml").write_text(
        "boca:\n  poses:\n    a: {apagar: [[64,94],[136,94],[136,136],[64,136]], frente: [[60,60],[140,60],[140,96],[60,96]], "
        "fundo: c/f.png, sobrepor: c/s.png}\n", encoding="utf-8")
    gerar(marca)
    assert sha256(marca / "poses" / "a.png") == antes
    tampado = Image.alpha_composite(img, Image.open(marca / "c" / "f.png")).convert("RGB")
    r, g, b = tampado.getpixel((100, 115))
    assert abs(r - 254) < 12 and abs(g - 170) < 12 and abs(b - 105) < 12


# ---------------------------------------------------------------- comandos e entrega
def test_comandos_existem():
    ajuda = _parser().format_help()
    for c in ("verificar-ambiente", "novo", "validar", "storyboard", "episodio", "retomar", "preview", "cena", "fotos", "folha",
              "status", "exportar", "qa", "testar", "poc"):
        assert c in ajuda


def test_status_e_motor_classico(tmp_path, capsys):
    assert main(["status", str(tmp_path)]) == 0
    assert "sem producao" in capsys.readouterr().out
    assert main(["preview", str(RAIZ / "episodes" / "teste-mini-video")]) == 2


def test_exportar_recusa_arquivo_alterado_depois_do_qa(tmp_path):
    ep = tmp_path / "ep"
    (ep / "output").mkdir(parents=True)
    (ep / "reports").mkdir()
    with pytest.raises(FileNotFoundError):
        exportar(ep, tmp_path / "entrega")
    (ep / "output" / "v.mp4").write_bytes(b"video")
    (ep / "output" / "c.png").write_bytes(b"capa")
    h = lambda b: hashlib.sha256(b).hexdigest()
    (ep / "reports" / "manifest.json").write_text(json.dumps({"plataforma": "vertical_universal", "status": {"qa": "ok"}, "arquivos": [
        {"caminho": "x/v.mp4", "tipo": "video-final", "sha256": h(b"video")}, {"caminho": "x/c.png", "tipo": "capa", "sha256": h(b"capa")}]}))
    feitos = exportar(ep, tmp_path / "entrega")
    assert json.loads(feitos[-1].read_text(encoding="utf-8"))["publicado"] is False
    (ep / "output" / "v.mp4").write_bytes(b"outro")
    with pytest.raises(RuntimeError, match="mudou depois do QA"):
        exportar(ep, tmp_path / "entrega2")


def test_codex_enxerga_as_mesmas_skills_do_claude():
    """`.agents/skills` (Codex) é só um atalho para `.claude/skills`: mesmos nomes e descrições, sem regra própria."""
    import yaml
    origem = {p.parent.name: p for p in (RAIZ / ".claude" / "skills").glob("*/SKILL.md")}
    atalhos = {p.parent.name: p for p in (RAIZ / ".agents" / "skills").glob("*/SKILL.md")}
    assert origem.keys() == atalhos.keys()
    for nome, arq in atalhos.items():
        a, o = (yaml.safe_load(x.read_text(encoding="utf-8").split("---")[1]) for x in (arq, origem[nome]))
        assert (a["name"], a["description"]) == (o["name"], o["description"]) and a["name"] == nome
        assert f".claude/skills/{nome}/SKILL.md" in arq.read_text(encoding="utf-8")
