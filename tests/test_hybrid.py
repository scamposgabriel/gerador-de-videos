import asyncio
from pathlib import Path
import wave
import numpy as np
import pytest
from engine.shared.config import producao
from engine.shared.paths import RAIZ
from engine.renderer.local_scene import resolver
from engine.audio.envelope import envelope

def test_profiles():
    assert producao()["motor"] == "2d"
    p = producao({"motor":"hibrido","fps":60})
    assert p["faixas_paralelas"] == 1 and p["fps"] == 60
    with pytest.raises(ValueError): producao({"motor":"fake"})
    with pytest.raises(ValueError): producao({"fps":59})

def test_local_allowlist(tmp_path):
    (tmp_path/"ok.js").write_text("ok")
    assert resolver("http://video.local/episode/ok.js",tmp_path) == tmp_path/"ok.js"
    assert resolver("https://example.com/ok.js",tmp_path) is None
    assert resolver("http://video.local/episode/%2e%2e/secret",tmp_path) is None

def test_envelope(tmp_path):
    p=tmp_path/"a.wav"
    with wave.open(str(p),"wb") as w:
        w.setparams((1,2,48000,0,"NONE","not compressed"))
        w.writeframes(np.concatenate([np.zeros(800),np.full(800,16000)]).astype("<i2").tobytes())
    assert envelope(p)==[0.0,1.0]

@pytest.mark.navegador
def test_hybrid_browser():
    from playwright.async_api import async_playwright
    from engine.renderer.render import _pagina
    async def run():
        async with async_playwright() as pw:
            nav,_,pg,_=await _pagina(pw,RAIZ/"engine/renderer/demo3d.html",{},{"largura":320,"altura":480},producao({"motor":"hibrido"}))
            try:
                await pg.evaluate("render(0.2)")
                a=await pg.screenshot()
                await pg.evaluate("render(1.5)")
                assert await pg.locator("#flat").is_visible()
                await pg.evaluate("render(0.2)")
                assert not await pg.locator("#flat").is_visible()
                assert a==await pg.screenshot()
            finally: await nav.close()
    asyncio.run(run())
