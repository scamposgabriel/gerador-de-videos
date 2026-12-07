"""Carregamento local e restrito (allowlist) para cenas WebGL/compositor. Sem servidor HTTP e sem rede: tudo que não
estiver numa pasta montada é abortado."""
from pathlib import Path
from urllib.parse import quote, unquote, urlsplit

from ..shared.paths import RAIZ

ORIGIN = "http://video.local"


def montagens_padrao(episode: Path, root: Path = RAIZ) -> dict:
    return {"episode": episode, "engine": root / "engine", "brand": root / "brand", "node_modules": root / "node_modules"}


def resolver(url: str, episode: Path, root: Path = RAIZ, montagens: dict | None = None) -> Path | None:
    u = urlsplit(url)
    if u.scheme != "http" or u.netloc != "video.local":
        return None
    p = unquote(u.path).split("/")
    mounts = montagens or montagens_padrao(episode, root)
    if len(p) < 3 or p[1] not in mounts:
        return None
    base = Path(mounts[p[1]]).resolve()
    target = base.joinpath(*p[2:]).resolve()
    return target if target.is_relative_to(base) and target.is_file() else None


async def abrir_cena(ctx, pagina: Path, prod: dict):
    mode = prod.get("motor", "2d")
    pg = await ctx.new_page()
    if mode == "2d":
        return pg, pagina.resolve().as_uri()
    mounts = prod.get("montagens") or montagens_padrao(pagina.resolve().parent)

    async def route(r):
        p = resolver(r.request.url, pagina.parent, montagens=mounts)
        if p is None:
            pg.__dict__.setdefault("_bloqueados", []).append(r.request.url)
            await r.abort()
        else:
            await r.fulfill(path=str(p), headers={"Cache-Control": "no-store"})

    await ctx.route("**/*", route)
    if mode == "composicao":
        return pg, ORIGIN + "/engine/web/compositor.html"
    return pg, ORIGIN + "/episode/" + quote(pagina.name)
