"""Renderização determinística quadro a quadro.

Relógio próprio: o quadro i é o instante t = i / fps; a página desenha render(t) (que depende SÓ de t) e o motor fotografa.
Não há captura em tempo real: um quadro lento só demora mais para sair, nunca some nem repete — o FPS do arquivo é exato.
Paralelismo: os quadros são divididos em faixas; cada faixa roda num navegador próprio e gera um segmento H.264; no fim os
segmentos são juntados sem recodificar (concat). Como render(t) só depende de t, o resultado é o mesmo com 1 ou N faixas.
Nitidez: a página é desenhada com densidade 2 (2160 x 3840 no Reels) e reduzida para 1080 x 1920 com lanczos.
"""
import asyncio
import json
import math
import subprocess
import time
from pathlib import Path

from playwright.async_api import async_playwright

from ..shared.paths import ffmpeg
from .browser import abrir
from .local_scene import abrir_cena

TEXTOS_PEQUENOS = """() => { const out = []; for (const e of document.querySelectorAll("body *")) { if (["SCRIPT", "STYLE"].includes(e.tagName)) continue;
  const t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
  if (!t || t.length <= 3) continue; const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < 26) out.push([t.slice(0, 50), fs]); } return out; }"""


async def _pagina(pw, pagina: Path, TL: dict, plat: dict, prod: dict):
    nav, nome = await abrir(pw, prod.get("navegador", "auto"), prod.get("navegador_args"))
    ctx = await nav.new_context(viewport={"width": plat["largura"], "height": plat["altura"]},
                                device_scale_factor=prod.get("densidade", plat.get("densidade", 2)))
    pg, url = await abrir_cena(ctx, pagina, prod)
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.on("console", lambda m: print("  página:", m.text, flush=True) if m.type in ("error", "warning") else None)
    await pg.goto(url)
    await pg.wait_for_load_state("networkidle")
    eventos = await pg.evaluate("TL => iniciar(TL)", TL)
    if erros:
        raise RuntimeError("erro na página: " + erros[0])
    return nav, nome, pg, eventos


def _ffmpeg_segmento(arq: Path, plat: dict, prod: dict):
    larg, alt, fps = plat["largura"], plat["altura"], plat["fps"]
    cmd = [ffmpeg(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-",
           "-vf", f"scale={larg}:{alt}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
           "-c:v", "libx264", "-preset", prod.get("preset", "slow"), "-crf", str(prod.get("crf", 16)), "-profile:v", "high",
           "-r", str(fps), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", str(arq)]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE)


async def _faixa(pw, pagina, TL, plat, prod, n0, n1, arq, progresso, k):
    nav, _, pg, _ = await _pagina(pw, pagina, TL, plat, prod)
    ff = _ffmpeg_segmento(arq, plat, prod)
    fps = plat["fps"]
    for i in range(n0, n1):
        await pg.evaluate("t => render(t)", i / fps)
        img = await pg.screenshot(type="jpeg", quality=int(prod.get("jpeg_qualidade", 95)))
        await asyncio.to_thread(ff.stdin.write, img)
        progresso[k] = i - n0 + 1
    ff.stdin.close()
    await asyncio.to_thread(ff.wait)
    await nav.close()
    if ff.returncode:
        raise RuntimeError(f"ffmpeg falhou no segmento {arq.name}")


async def _relatar(progresso, total, ini, parar):
    while not parar.is_set():
        await asyncio.sleep(10)
        feito = sum(progresso)
        if feito:
            gasto = time.time() - ini
            print(f"  quadros {feito}/{total} ({gasto:.0f} s gastos; faltam ~{gasto / feito * (total - feito):.0f} s)", flush=True)


async def video(pagina: Path, TL: dict, plat: dict, prod: dict, saida: Path, trabalho: Path, de=0.0, ate=None, faixas=None) -> dict:
    """Grava o vídeo SEM áudio. Devolve {eventos (sons pedidos pela página), navegador, segundos, faixas}."""
    fps = plat["fps"]
    n0, n1 = round(de * fps), math.ceil(min(ate if ate is not None else TL["total"], TL["total"]) * fps)
    if n0 < 0 or n1 <= n0:
        raise ValueError('intervalo de render inválido')
    faixas = max(1, min(int(faixas or prod.get("faixas_paralelas", 1)), (n1 - n0) // fps or 1))
    passo = math.ceil((n1 - n0) / faixas)
    cortes = [(n0 + k * passo, min(n1, n0 + (k + 1) * passo)) for k in range(faixas)]
    segs = [trabalho / f"seg_{k:02d}.mp4" for k in range(faixas)]
    ini = time.time()
    async with async_playwright() as pw:
        nav, nome, pg, eventos = await _pagina(pw, pagina, TL, plat, prod)       # eventos de som + checagem de textos
        pequenos = await pg.evaluate(TEXTOS_PEQUENOS)
        await nav.close()
        for txt, tam in pequenos[:8]:
            print(f"  aviso: texto pequeno ({tam:.0f} px): {txt}", flush=True)
        progresso, parar = [0] * faixas, asyncio.Event()
        rel = asyncio.create_task(_relatar(progresso, n1 - n0, ini, parar))
        await asyncio.gather(*[_faixa(pw, pagina, TL, plat, prod, a, b, segs[k], progresso, k) for k, (a, b) in enumerate(cortes)])
        parar.set(); rel.cancel()
    lista = trabalho / "segmentos.txt"
    lista.write_text("".join(f"file '{s.as_posix()}'\n" for s in segs), encoding="utf-8")
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lista), "-c", "copy", str(saida)], check=True)
    for s in segs:
        s.unlink(missing_ok=True)
    return {"eventos": eventos, "navegador": nome, "segundos": round(time.time() - ini, 1), "faixas": faixas,
            "quadros": n1 - n0, "textos_pequenos": pequenos}


async def fotos(pagina: Path, TL: dict, plat: dict, prod: dict, instantes: list[float], pasta: Path) -> list[Path]:
    """PNG na resolução de desenho (2160 x 3840 no Reels) para conferência; t < 0 desenha a capa."""
    pasta.mkdir(parents=True, exist_ok=True)
    out = []
    async with async_playwright() as pw:
        nav, _, pg, _ = await _pagina(pw, pagina, TL, plat, prod)
        for t in instantes:
            await pg.evaluate(f"render({t})")
            arq = pasta / (f"capa.png" if t < 0 else f"foto_{t:06.2f}.png")
            await pg.screenshot(path=str(arq))
            out.append(arq)
        await nav.close()
    return out


def capa(pagina: Path, TL: dict, plat: dict, prod: dict, saida: Path, trabalho: Path) -> Path:
    bruto = asyncio.run(fotos(pagina, TL, plat, prod, [-1.0], trabalho))[0]
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-i", str(bruto), "-vf", f"scale={plat['largura']}:{plat['altura']}:flags=lanczos",
                    str(saida)], check=True)
    return saida


def quadro_png(pagina: Path, TL: dict, plat: dict, prod: dict, t: float, arq: Path) -> bytes:
    """Um quadro isolado (página aberta do zero): usado no teste de determinismo."""
    async def _um():
        async with async_playwright() as pw:
            nav, _, pg, _ = await _pagina(pw, pagina, TL, plat, prod)
            await pg.evaluate(f"render({t})")
            dados = await pg.screenshot(type="png")
            await nav.close()
            return dados
    dados = asyncio.run(_um())
    arq.write_bytes(dados)
    return dados


def salvar_json(obj, arq: Path):
    arq.write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")
