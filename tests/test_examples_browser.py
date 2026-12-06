"""Smoke visual do HTML dos exemplos sem chamar serviço externo de voz."""
import asyncio
from pathlib import Path
import pytest
from engine.pipeline import carregar, dados_marca
from engine.shared.config import plataforma
from engine.shared.paths import RAIZ
from engine.renderer.browser import abrir

pytestmark = pytest.mark.navegador

@pytest.mark.parametrize("ep_nome", ["teste-mini-video", "saneamento-10s"])
def test_exemplo_carrega_e_renderiza_no_navegador(ep_nome):
    async def avaliar():
        from playwright.async_api import async_playwright
        pasta = RAIZ / "episodes" / ep_nome
        info = carregar(pasta)
        cenas = []
        for i, cena in enumerate(info["roteiro"]["cenas"]):
            palavras = [{"w":w, "t": k*0.30, "d":0.27} for k,w in enumerate(cena["narracao"].split())]
            cenas.append({"id":cena["id"],"cena":cena["cena"],"ini":i*4.0+0.1,
                          "dur":3.3,"fim":(i+1)*4.0+0.1,"pausa_depois":0,
                          "fala":cena["narracao"],"palavras":palavras,"texto_tela":cena.get("texto_tela",[])})
        tl = {"cenas":cenas, "total":13.5, "dados":{
            "plataforma":plataforma("reels"),
            "marca":dados_marca(info["briefing"]["marca"]),
            "storyboard":info["storyboard"],"titulo":info["roteiro"]["titulo"]
        }}
        page_file = pasta / "scenes" / "pagina.html"
        erros=[]
        async with async_playwright() as pw:
            nav,_ = await abrir(pw)
            ctx=await nav.new_context(viewport={"width":1080,"height":1920},device_scale_factor=1)
            pg=await ctx.new_page()
            pg.on("pageerror",lambda e: erros.append(str(e)))
            await pg.goto(page_file.resolve().as_uri())
            await pg.wait_for_load_state("networkidle")
            await pg.evaluate("async t => await iniciar(t)",tl)
            for instante in [0, 1, 4.5, 8.5, 11, 13.3, -1]:
                await pg.evaluate("async t => await render(t)",instante)
            imagens=await pg.evaluate("() => [...document.images].map(i=>({src:i.src,ok:i.complete && i.naturalWidth>0}))")
            await nav.close()
        return erros,imagens
    erros,imagens=asyncio.run(avaliar())
    assert erros==[],erros
    assert imagens, "o exemplo precisa carregar pelo menos uma ilustração"
    assert all(x["ok"] for x in imagens), imagens
