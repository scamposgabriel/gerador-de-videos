"""Prova técnica do motor (seção 6 da missão): 4 s em 1080 x 1920 a 30 q/s, texto + SVG, áudio de teste, sincronia medida,
H.264 + AAC, QA. Não depende de voz nem de internet. Também confere o determinismo: o mesmo quadro desenhado duas vezes,
em navegadores abertos do zero, tem que sair idêntico (mesmo hash)."""
import asyncio
import json
import wave

import numpy as np

from .audio import mix, sfx
from .qa import video_qa
from .renderer import render
from .shared.config import plataforma, producao
from .shared.paths import BRAND, RAIZ, pasta_trabalho, relativo, sha256

MARCAS = [1.0, 2.0, 3.0]
DUR = 4.0


def rodar(faixas: int = 2) -> dict:
    plat, prod = plataforma("reels"), producao()
    pagina = RAIZ / "poc" / "pagina.html"
    TL = {"cenas": [], "total": DUR, "dados": {"marcas": MARCAS, "fonte_url": ""}}
    trab = pasta_trabalho("poc")
    out = RAIZ / "poc" / "output"; out.mkdir(parents=True, exist_ok=True)
    print("POC: renderizando 4 s...", flush=True)
    so_img = trab / "so_imagem.mp4"
    r = asyncio.run(render.video(pagina, TL, plat, prod, so_img, trab, 0.0, None, faixas))
    silencio = trab / "voz_vazia.wav"                        # sem narração na POC: faixa de voz em silêncio
    with wave.open(str(silencio), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(48000); w.writeframes(np.zeros(int(DUR * 48000), np.int16).tobytes())
    efx = trab / "efeitos.wav"
    sfx.faixa(r["eventos"], DUR, efx)
    video = out / "poc.mp4"
    mix.mixar(so_img, silencio, efx, video, lufs=-20, compressor_voz=False)
    print("POC: QA...", flush=True)
    limites = dict(prod["qa"], lufs_alvo=-20, lufs_tolerancia=6)       # só bipes: volume baixo é esperado
    qa = video_qa.verificar(video, plat, limites, pausas=[(0, DUR)])   # pausas: a POC tem silêncio entre bipes de propósito
    sinc = video_qa.sincronia_marcadores(video, plat["fps"], len(MARCAS))
    a = render.quadro_png(pagina, TL, plat, prod, 1.5, trab / "det_a.png")
    b = render.quadro_png(pagina, TL, plat, prod, 1.5, trab / "det_b.png")
    det = {"instante_s": 1.5, "hash_a": sha256(trab / "det_a.png"), "hash_b": sha256(trab / "det_b.png"), "identicos": a == b}
    ok = qa["resultado"] == "APROVADO" and sinc["ok"] and det["identicos"]
    rel = {"resultado": "APROVADO" if ok else "REPROVADO", "video": relativo(video), "navegador": r["navegador"],
           "faixas_paralelas": r["faixas"], "segundos_render": r["segundos"], "qa": qa, "sincronia_marcadores": sinc, "determinismo": det}
    (RAIZ / "poc" / "QA_POC.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"POC: {rel['resultado']} — QA {qa['resultado']}, sincronia pior desvio {sinc['pior_desvio_ms']} ms "
          f"(tolerância {sinc['tolerancia_ms']}), determinismo {'ok' if det['identicos'] else 'FALHOU'}", flush=True)
    for p in qa["problemas"]:
        print("  PROBLEMA:", p)
    return rel
