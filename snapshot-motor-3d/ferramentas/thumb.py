# Gera as thumbnails 3D de um vídeo (1280 x 720). A pasta tem thumb.js com window.quantas e window.thumb(n).
#   py ferramentas/thumb.py videos/<pasta>             (--vertical: capa de Short, 1080 x 1920)
# Saída: videos/<pasta>/saida/thumb-<n>.png e uma folha com as opções reduzidas ao tamanho de celular.
import asyncio
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ / "motor"))
import animar  # noqa: E402
from playwright.async_api import async_playwright  # noqa: E402

PAGINA = ('<!doctype html><meta charset="utf-8"><style>html,body{margin:0;overflow:hidden;background:#000}</style>'
          '<script type="importmap">{"imports":{"three":"/motor/vendor/three/build/three.module.js","three/addons/":"/motor/vendor/three/jsm/"}}</script>'
          '<body><script type="module" src="thumb.js"></script></body>')


async def gerar(pasta: Path, vertical=False):
    larg, alt = (1080, 1920) if vertical else (1280, 720)
    mini = "270:480" if vertical else "426:240"
    (pasta / "thumb.html").write_text(PAGINA, encoding="utf-8")
    saida = pasta / "saida"
    saida.mkdir(exist_ok=True)
    async with async_playwright() as p:
        nav = await p.chromium.launch(channel="msedge", args=["--ignore-gpu-blocklist", "--enable-gpu"])
        ctx = await nav.new_context(viewport={"width": larg, "height": alt})
        await animar._servir_3d(ctx, pasta)
        pg = await ctx.new_page()
        erros = []
        pg.on("pageerror", lambda e: (erros.append(str(e)), print("ERRO:", e)))
        await pg.goto(animar.ORIGEM_3D + "video/thumb.html")
        await pg.wait_for_function("typeof window.thumb === 'function'", timeout=60000)
        n = await pg.evaluate("window.quantas")
        for i in range(1, n + 1):
            await pg.evaluate(f"window.thumb({i})")
            await pg.screenshot(path=str(saida / f"thumb-{i}.png"))
        await nav.close()
    entradas = [x for i in range(1, n + 1) for x in ("-i", str(saida / f"thumb-{i}.png"))]
    filtro = "".join(f"[{i}:v]scale={mini}[v{i}];" for i in range(n)) + "".join(f"[v{i}]" for i in range(n)) + f"hstack=inputs={n}"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", *entradas, "-filter_complex", filtro, str(saida / "thumbs.png")], check=True)
    print(f"{n} thumbnails em {saida}" + (f" ({len(erros)} erro(s))" if erros else ""))


if __name__ == "__main__":
    asyncio.run(gerar(Path(sys.argv[1]).resolve(), "--vertical" in sys.argv))
