"""Gera o personagem 3D de exemplo (GLB) no navegador headless, de forma reproduzível.

Uso:  python -m engine gerar-personagem3d [destino.glb]
"""
import asyncio
import base64
from pathlib import Path

from playwright.async_api import async_playwright

from ..renderer.browser import abrir
from ..renderer.local_scene import ORIGIN, resolver
from ..shared.config import PERFIS_WEBGL
from ..shared.paths import RAIZ

PADRAO = RAIZ / "brand" / "orbi" / "modelo" / "orbi.glb"


async def _gerar() -> dict:
    montagens = {"engine": RAIZ / "engine", "node_modules": RAIZ / "node_modules"}
    async with async_playwright() as pw:
        nav, _ = await abrir(pw, "auto", PERFIS_WEBGL["cpu"])
        ctx = await nav.new_context()
        pg = await ctx.new_page()

        async def rota(r):
            p = resolver(r.request.url, RAIZ, montagens=montagens)
            await (r.fulfill(path=str(p)) if p else r.abort())

        await ctx.route("**/*", rota)
        erros: list[str] = []
        pg.on("pageerror", lambda e: erros.append(str(e)))
        await pg.goto(ORIGIN + "/engine/web/tools/gerar.html")
        try:
            await pg.wait_for_function("typeof window.gerar === 'function'", timeout=20000)
        except Exception as e:
            raise RuntimeError(f"gerador não carregou: {erros[:2]}") from e
        out = await pg.evaluate("window.gerar()")
        await nav.close()
    return out


def gerar(destino: Path = PADRAO) -> dict:
    r = asyncio.run(_gerar())
    destino = Path(destino)
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_bytes(base64.b64decode(r.pop("base64")))
    return {**r, "arquivo": str(destino)}
