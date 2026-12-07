"""Local, allowlisted module loading for WebGL scenes. No HTTP server or remote assets."""
from pathlib import Path
from urllib.parse import unquote, urlsplit
from ..shared.paths import RAIZ

ORIGIN = "http://video.local"

def resolver(url: str, episode: Path, root: Path = RAIZ) -> Path | None:
    u = urlsplit(url)
    if u.scheme != "http" or u.netloc != "video.local":
        return None
    p = unquote(u.path).split("/")
    if len(p) < 3 or p[1] not in ("episode", "engine", "brand", "node_modules"):
        return None
    base = (episode if p[1] == "episode" else root / p[1]).resolve()
    target = base.joinpath(*p[2:]).resolve()
    return target if target.is_relative_to(base) and target.is_file() else None

async def abrir_cena(ctx, pagina: Path, prod: dict):
    mode = prod.get("motor", "2d")
    pg = await ctx.new_page()
    if mode == "2d":
        return pg, pagina.resolve().as_uri()
    episode = pagina.resolve().parent
    async def route(r):
        p = resolver(r.request.url, episode)
        if p is None:
            await r.abort()
        else:
            await r.fulfill(path=str(p), headers={"Cache-Control": "no-store"})
    await ctx.route("**/*", route)
    from urllib.parse import quote
    return pg, ORIGIN + "/episode/" + quote(pagina.name)
