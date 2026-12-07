"""Mede se um quadro depende do que o navegador desenhou antes (determinismo na mesma máquina).

Cada passada usa um navegador novo e uma ordem diferente: crescente, decrescente e embaralhada, sempre com repetições
imediatas (o mesmo instante duas vezes seguidas expõe estado que se acumula). Quando os arquivos diferem, os pixels
são decodificados para separar diferença real de imagem de diferença só de codificação.
"""
import asyncio
import random
import subprocess

import numpy as np
from playwright.async_api import async_playwright

from ..renderer import segments
from ..shared.paths import ffmpeg


def escolher_quadros(TL: dict, fps: int, rajadas: int = 5, tamanho: int = 3) -> list[int]:
    """Rajadas de quadros consecutivos espalhadas por cada cena, incluindo as transições."""
    total = max(1, int(TL["total"] * fps))
    out = set()
    for c in TL["cenas"]:
        a, b = int(c["ini"] * fps), min(total, int(c["fim"] * fps))
        for k in range(rajadas):
            ini = a + round(k * max(0, b - a - tamanho) / max(1, rajadas - 1))
            out.update(range(max(0, ini), min(total, ini + tamanho)))
    return sorted(out)


def ordens(quadros: list[int], semente: int = 7) -> dict[str, list[int]]:
    mistura = list(quadros)
    random.Random(semente).shuffle(mistura)
    repetir = lambda seq: [q for x in seq for q in (x, x)]
    return {"crescente": repetir(quadros), "decrescente": repetir(quadros[::-1]), "embaralhada": repetir(mistura)}


def _rgb(png: bytes) -> np.ndarray:
    raw = subprocess.run([ffmpeg(), "-v", "error", "-f", "png_pipe", "-i", "-", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         input=png, capture_output=True, check=True).stdout
    largura = int.from_bytes(png[16:20], "big")
    return np.frombuffer(raw, np.uint8).reshape(-1, largura, 3).astype(np.int16)


def diferenca(a: bytes, b: bytes) -> dict:
    """Compara os PIXELS de dois PNGs."""
    d = np.abs(_rgb(a) - _rgb(b)).max(axis=2)
    ys, xs = np.nonzero(d)
    if not len(xs):
        return {"pixels": 0, "maximo": 0, "caixa": None}
    return {"pixels": int(len(xs)), "maximo": int(d.max()), "caixa": [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())]}


async def _passada(pw, p: dict, prod: dict, ordem: list[int], fps: int):
    nav, nome, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], prod)
    fotos: dict[int, list[bytes]] = {}
    for q in ordem:
        await pg.evaluate("t => window.render(t)", q / fps)
        fotos.setdefault(q, []).append(await pg.screenshot())
    info = f"{nome} {nav.version}"
    await nav.close()
    return fotos, info


def medir(p: dict, quadros: list[int] | None = None, escala: float = 0.5, max_detalhes: int = 12) -> dict:
    """p = engine.produce.preparar(...). Cada imagem é comparada com a primeira daquele quadro na passada crescente."""
    fps = p["plat"]["fps"]
    quadros = quadros or escolher_quadros(p["TL"], fps)
    prod = {**p["prod"], "escala": escala}

    async def run():
        async with async_playwright() as pw:
            return {nome: await _passada(pw, p, prod, ordem, fps) for nome, ordem in ordens(quadros).items()}
    passadas = asyncio.run(run())
    referencia = {q: f[0] for q, f in passadas["crescente"][0].items()}
    comparadas = arquivos = pixels = 0
    detalhes = []
    for nome, (fotos, _) in passadas.items():
        for q, imagens in fotos.items():
            for vez, png in enumerate(imagens):
                if nome == "crescente" and vez == 0:
                    continue
                comparadas += 1
                if png == referencia[q]:
                    continue
                arquivos += 1
                d = diferenca(referencia[q], png)
                pixels += bool(d["pixels"])
                if len(detalhes) < max_detalhes:
                    detalhes.append({"quadro": q, "t": round(q / fps, 3), "passada": nome, "repeticao": vez, **d})
    return {"navegador": passadas["crescente"][1], "perfil_webgl": prod.get("perfil_webgl"), "formato": p["plat"]["nome"],
            "escala": escala, "quadros": len(quadros), "comparacoes": comparadas, "arquivos_diferentes": arquivos,
            "pixels_diferentes": pixels, "detalhes": detalhes}
