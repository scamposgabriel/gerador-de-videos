"""Render por segmentos com cache, retomada e invalidação por conteúdo.

Cada segmento é um MP4 independente cuja chave é o hash de tudo que pode mudar a imagem dele: arquivos do motor web,
módulo(s) da(s) cena(s) que aparecem no intervalo, arquivos compartilhados do episódio e da marca, os dados da linha do
tempo dessas cenas, formato, qualidade e navegador. Mudou só a cena 3 → só os segmentos dela são regravados.
Um segmento só conta como pronto depois de escrito por inteiro (renomeação atômica) e com o número certo de quadros:
interromper o processo no meio e rodar de novo continua de onde parou.
"""
import asyncio
import hashlib
import json
import math
import os
import subprocess
import time
from pathlib import Path

from playwright.async_api import async_playwright

from ..composition import grupos
from ..shared.paths import RAIZ, ffmpeg, ffprobe
from .browser import abrir
from .local_scene import abrir_cena

MARGEM_TRANSICAO_S = 0.8


def _hash_arquivos(arquivos: list[Path], base: Path) -> str:
    h = hashlib.sha256()
    for a in sorted(arquivos):
        h.update(a.relative_to(base).as_posix().encode())
        h.update(hashlib.sha256(a.read_bytes()).digest())
    return h.hexdigest()


def _arquivos(pasta: Path, ignorar=("__pycache__", ".DS_Store")) -> list[Path]:
    if not pasta.is_dir():
        return []
    return [p for p in pasta.rglob("*") if p.is_file() and not any(i in p.parts for i in ignorar)]


def impressao_digital(TL: dict, pasta_episodio: Path, marca: Path) -> dict:
    """Hashes por grupo de arquivos (calculados uma vez por render)."""
    cenas_dir = pasta_episodio / "scenes"
    modulos = {c["modulo"] for c in TL["cenas"]}
    comuns = [p for p in _arquivos(cenas_dir) if p.relative_to(cenas_dir).as_posix() not in modulos and p.suffix not in (".yaml", ".yml", ".md")]
    assets = [p for p in _arquivos(pasta_episodio / "assets") if "narracao" not in p.parts and p.name != "assets.yaml"]
    pacotes = [RAIZ / "node_modules" / "three" / "package.json", RAIZ / "node_modules" / "@fontsource-variable" / "inter" / "package.json"]
    return {
        "motor": _hash_arquivos(_arquivos(RAIZ / "engine" / "web"), RAIZ),
        "pacotes": [hashlib.sha256(a.read_bytes()).hexdigest() if a.exists() else "" for a in pacotes],
        "comuns": _hash_arquivos(comuns, cenas_dir),
        "assets": _hash_arquivos(assets, pasta_episodio),
        "marca": _hash_arquivos(_arquivos(marca), marca),
        "modulos": {m: hashlib.sha256((cenas_dir / m).read_bytes()).hexdigest() for m in sorted(modulos)},
    }


def planejar(TL: dict, plat: dict, prod: dict, digital: dict, de: float = 0.0, ate: float | None = None) -> list[dict]:
    fps = plat["fps"]
    n0, n1 = round(de * fps), math.ceil(min(ate if ate is not None else TL["total"], TL["total"]) * fps - 1e-6)
    if n0 < 0 or n1 <= n0:
        raise ValueError("intervalo de render inválido")
    passo = max(1, round(float(prod.get("segmento_s", 1.0)) * fps))
    cortes = {n0, n1} | set(range(0, n1, passo)) | {round(c["ini"] * fps) for c in TL["cenas"]}
    cortes = sorted(c for c in cortes if n0 <= c <= n1)
    story = {k: v for k, v in TL["dados"].get("storyboard", {}).items() if k not in ("cenas", "entrega", "pausas_intencionais")}
    dados = {**{k: v for k, v in TL["dados"].items() if k != "storyboard"}, "storyboard": story}
    qualidade = {k: prod.get(k) for k in ("escala", "preset", "crf", "jpeg_qualidade", "perfil_webgl", "densidade", "navegador")}
    segs = []
    mundos = grupos(TL["cenas"])
    for a, b in zip(cortes, cortes[1:]):
        t0, t1 = a / fps, b / fps
        # um grupo contínuo é um mundo só: se qualquer fala dele aparece, TODAS entram na chave do segmento
        vis = [c for g in mundos if any(x["ini"] - MARGEM_TRANSICAO_S < t1 and x["fim"] + MARGEM_TRANSICAO_S > t0 for x in g) for c in g]
        chave = hashlib.sha256(json.dumps({
            "quadros": [a, b], "fps": fps, "tela": [plat["largura"], plat["altura"]], "zonas": plat.get("zonas_seguras"),
            "qualidade": qualidade, "dados": dados, "total": TL["total"], "cenas": vis,
            "arquivos": {**{k: v for k, v in digital.items() if k != "modulos"}, "modulos": [digital["modulos"][c["modulo"]] for c in vis]},
        }, sort_keys=True, ensure_ascii=False, default=str).encode()).hexdigest()[:20]
        segs.append({"n0": a, "n1": b, "chave": chave, "cenas": [c["cena"] for c in vis], "arquivo": f"seg_{a:06d}_{chave}.mp4"})
    return segs


def quadros_de(arq: Path) -> int:
    r = subprocess.run([ffprobe(), "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries",
                        "stream=nb_read_packets", "-of", "csv=p=0", str(arq)], capture_output=True, text=True)
    try:
        return int(r.stdout.strip().split(",")[0])
    except ValueError:
        return -1


def _encoder(arq: Path, plat: dict, prod: dict, larg: int, alt: int):
    fps = plat["fps"]
    return subprocess.Popen(
        [ffmpeg(), "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", str(fps), "-c:v", "mjpeg", "-i", "-",
         "-vf", f"scale={larg}:{alt}:flags=lanczos:in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
         "-c:v", "libx264", "-preset", prod.get("preset", "slow"), "-crf", str(prod.get("crf", 16)), "-profile:v", "high",
         "-r", str(fps), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv",
         "-movflags", "+faststart", "-f", "mp4", str(arq)], stdin=subprocess.PIPE)


async def abrir_pagina(pw, pagina: Path, TL: dict, plat: dict, prod: dict):
    nav, nome = await abrir(pw, prod.get("navegador", "auto"), prod.get("navegador_args"))
    escala = float(prod.get("escala", 1.0)) * float(prod.get("densidade", 1))
    ctx = await nav.new_context(viewport={"width": plat["largura"], "height": plat["altura"]}, device_scale_factor=escala)
    pg, url = await abrir_cena(ctx, pagina, prod)
    erros: list[str] = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    pg.on("console", lambda m: print("  página:", m.text, flush=True)
          if m.type == "error" or (m.type == "warning" and "GL Driver Message" not in m.text) else None)
    await pg.goto(url)
    await pg.wait_for_function("typeof window.iniciar === 'function'", timeout=30000)
    try:
        eventos = await pg.evaluate("TL => window.iniciar(TL)", TL)
    except Exception as e:
        bloqueado = pg.__dict__.get("_bloqueados")
        await nav.close()
        raise RuntimeError(f"erro ao iniciar a página: {str(e).splitlines()[0]}" + (f" (arquivos não encontrados: {bloqueado[:4]})" if bloqueado else "")) from e
    if erros:
        await nav.close()
        raise RuntimeError("erro na página: " + erros[0])
    pg.__dict__["_erros"] = erros
    return nav, nome, pg, eventos


async def render(pagina: Path, TL: dict, plat: dict, prod: dict, saida: Path, cache: Path, digital: dict, *,
                 de=0.0, ate=None, faixas=None, progresso=None) -> dict:
    """Grava o vídeo sem áudio reaproveitando segmentos prontos. Devolve eventos de som e estatísticas."""
    cache.mkdir(parents=True, exist_ok=True)
    fps = plat["fps"]
    escala = float(prod.get("escala", 1.0))
    larg, alt = round(plat["largura"] * escala / 2) * 2, round(plat["altura"] * escala / 2) * 2
    segs = planejar(TL, plat, prod, digital, de, ate)
    pendentes = [s for s in segs if not ((cache / s["arquivo"]).is_file() and quadros_de(cache / s["arquivo"]) == s["n1"] - s["n0"])]
    reuso = len(segs) - len(pendentes)
    total_q = sum(s["n1"] - s["n0"] for s in segs)
    feitos_q = total_q - sum(s["n1"] - s["n0"] for s in pendentes)
    ini = time.time()
    falhar_apos = int(os.environ.get("VIDEO_FALHAR_APOS_SEGMENTOS", "0"))          # teste de retomada
    concluidos = 0
    checkpoint = cache / "checkpoint.json"

    def salvar(estado: str):
        prontos = {s["arquivo"] for s in segs if (cache / s["arquivo"]).is_file()}
        checkpoint.write_text(json.dumps({"estado": estado, "quadros_total": total_q, "quadros_prontos": feitos_q,
                                          "segmentos": [{**s, "pronto": s["arquivo"] in prontos} for s in segs]}, indent=1), encoding="utf-8")
        if progresso:
            progresso(feitos_q, total_q, estado)

    salvar("renderizando")
    fila: asyncio.Queue = asyncio.Queue()
    for s in pendentes:
        fila.put_nowait(s)
    n_faixas = max(1, min(int(faixas or prod.get("faixas_paralelas", 1)), len(pendentes) or 1))
    eventos_ref: dict = {}
    info: dict = {}

    async def trabalhador(pw):
        nonlocal feitos_q, concluidos
        nav, nome, pg, eventos = await abrir_pagina(pw, pagina, TL, plat, prod)
        eventos_ref.setdefault("e", eventos)
        info.setdefault("navegador", f"{nome} {nav.version}")
        info.setdefault("webgl", (await pg.evaluate("window.__info ? window.__info() : {}")).get("webgl"))
        try:
            while not fila.empty():
                s = fila.get_nowait()
                final = cache / s["arquivo"]
                parcial = final.with_suffix(".part")
                ff = _encoder(parcial, plat, prod, larg, alt)
                try:
                    for i in range(s["n0"], s["n1"]):
                        await pg.evaluate("t => window.render(t)", i / fps)
                        img = await pg.screenshot(type="jpeg", quality=int(prod.get("jpeg_qualidade", 95)))
                        await asyncio.to_thread(ff.stdin.write, img)
                        feitos_q += 1
                    if pg.__dict__["_erros"]:
                        raise RuntimeError("erro na página: " + pg.__dict__["_erros"][0])
                finally:
                    ff.stdin.close()
                    await asyncio.to_thread(ff.wait)
                if ff.returncode:
                    raise RuntimeError(f"ffmpeg falhou no segmento {s['arquivo']}")
                os.replace(parcial, final)
                concluidos += 1
                salvar("renderizando")
                if falhar_apos and concluidos >= falhar_apos:
                    raise RuntimeError("interrupção simulada (VIDEO_FALHAR_APOS_SEGMENTOS)")
        finally:
            await nav.close()

    async def relatar():
        while True:
            await asyncio.sleep(10)
            feito = feitos_q - (total_q - sum(s["n1"] - s["n0"] for s in pendentes))
            if feito > 0:
                g = time.time() - ini
                print(f"  quadros {feitos_q}/{total_q} ({g:.0f} s; faltam ~{g / feito * (total_q - feitos_q):.0f} s)", flush=True)

    try:
        async with async_playwright() as pw:
            if pendentes:
                rel = asyncio.create_task(relatar())
                try:
                    async with asyncio.TaskGroup() as tg:
                        for _ in range(n_faixas):
                            tg.create_task(trabalhador(pw))
                finally:
                    rel.cancel()
            else:                                                   # tudo em cache: só precisa dos eventos de som
                nav, nome, pg, eventos = await abrir_pagina(pw, pagina, TL, plat, prod)
                eventos_ref["e"] = eventos
                info.update(navegador=f"{nome} {nav.version}", webgl=(await pg.evaluate("window.__info ? window.__info() : {}")).get("webgl"))
                await nav.close()
    except BaseException as e:
        salvar("interrompido")
        if isinstance(e, BaseExceptionGroup):
            raise RuntimeError(str(e.exceptions[0])) from e
        raise
    segundos = time.time() - ini
    lista = cache / "segmentos.txt"
    lista.write_text("".join(f"file '{(cache / s['arquivo']).resolve().as_posix()}'\n" for s in segs), encoding="utf-8")
    subprocess.run([ffmpeg(), "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", str(lista), "-c", "copy", str(saida)], check=True)
    salvar("concluido")
    novos = total_q - sum(s["n1"] - s["n0"] for s in segs if s not in pendentes)
    return {"eventos": eventos_ref.get("e", []), **info, "segundos": round(segundos, 1), "faixas": n_faixas, "quadros": total_q,
            "segmentos": len(segs), "segmentos_reaproveitados": reuso, "quadros_renderizados": novos,
            "quadros_por_segundo": round(novos / segundos, 2) if novos else None, "textos_pequenos": []}


def limpar(cache: Path, manter: int = 400):
    """Evita crescimento sem fim: guarda os segmentos mais recentes."""
    arqs = sorted(cache.glob("seg_*.mp4"), key=lambda p: p.stat().st_mtime, reverse=True)
    for a in arqs[manter:]:
        a.unlink(missing_ok=True)
    for a in cache.glob("*.part"):
        a.unlink(missing_ok=True)
