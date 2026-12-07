"""Textos na tela: a cada 0,25 s (e na capa) procura texto cortado no cartão, fora da tela ou nas áreas que a interface do
Instagram cobre (zonas em config/platforms.yaml). Mede a caixa das LETRAS (não do bloco)."""
import asyncio
from pathlib import Path

from playwright.async_api import async_playwright

from ..renderer.browser import abrir
from ..renderer.local_scene import abrir_cena

JS = """(Z) => { const out = [];
  const vis = (e) => { let op = 1; for (let x = e; x && x.nodeType === 1; x = x.parentElement || x.parentNode) { const cs = getComputedStyle(x);
    if (cs.display === "none" || cs.visibility === "hidden") return 0; op *= parseFloat(cs.opacity); } return op; };
  for (const e of document.querySelectorAll("body *")) { if (["SCRIPT", "STYLE"].includes(e.tagName)) continue;
    const txt = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim(); if (!txt) continue;
    if (vis(e) < 0.3) continue;
    let r = null; for (const nd of e.childNodes) { if (nd.nodeType !== 3 || !nd.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(nd);
      const b = rg.getBoundingClientRect(); r = r ? { left: Math.min(r.left, b.left), top: Math.min(r.top, b.top), right: Math.max(r.right, b.right), bottom: Math.max(r.bottom, b.bottom) } : b; }
    if (!r || r.right - r.left < 1) continue;
    const prob = [];
    if (r.left < -2 || r.right > Z.W + 2 || r.top < -2 || r.bottom > Z.H + 2) prob.push("fora da tela");
    const cart = e.closest(".cartao"); if (cart) { const c = cart.getBoundingClientRect();
      if (r.left < c.left - 2 || r.right > c.right + 2 || r.top < c.top - 2 || r.bottom > c.bottom + 2) prob.push("cortado no cartao"); }
    if (Z.inf && r.bottom > Z.inf) prob.push("abaixo da area segura (descricao do app)");
    if (Z.bx && r.right > Z.bx && r.bottom > Z.by0 && r.top < Z.by1) prob.push("coluna de botoes do app");
    if (prob.length) out.push({ texto: txt.slice(0, 40), problemas: prob });
  } return out; }"""


async def _rodar(pagina: Path, TL: dict, plat: dict, prod: dict, passo: float, ignorar=()):
    z = plat.get("zonas_seguras", {}) or {}
    bot = z.get("botoes_direita") or {}
    Z = {"W": plat["largura"], "H": plat["altura"], "inf": z.get("inferior_max"), "bx": bot.get("x"),
         "by0": (bot.get("y") or [0, 0])[0], "by1": (bot.get("y") or [0, 0])[1]}
    res, n = [], 0
    async with async_playwright() as pw:
        nav, _ = await abrir(pw, prod.get("navegador", "auto"), prod.get("navegador_args"))
        ctx = await nav.new_context(viewport={"width": plat["largura"], "height": plat["altura"]}, device_scale_factor=1)
        pg, url = await abrir_cena(ctx, pagina, prod)
        await pg.goto(url); await pg.wait_for_load_state("networkidle")
        await pg.evaluate("TL => iniciar(TL)", TL)
        ts = [round(i * passo, 2) for i in range(int(TL["total"] / passo) + 1)]
        ts = [x for x in ts if not any(a <= x <= b for a, b in ignorar)] + [-1]
        for t in ts:
            await pg.evaluate(f"render({t})"); n += 1
            res += [dict(t=t, **x) for x in await pg.evaluate(JS, Z)]
        await nav.close()
    return res, n


def verificar(pagina: Path, TL: dict, plat: dict, prod: dict, passo=0.25, toleradas: list[dict] = (), ignorar: list[tuple] = ()) -> dict:
    """toleradas: [{texto, problema, de, ate, motivo}] — ocorrências conferidas à mão e aceitas (ex.: zoom proposital)."""
    res, n = asyncio.run(_rodar(pagina, TL, plat, prod, passo, ignorar))
    grupos = {}
    for o in res:
        for p in o["problemas"]:
            grupos.setdefault((o["texto"], p), []).append(o["t"])
    ocorr, problemas = [], []
    for (txt, p), ts in grupos.items():
        tol = next((x for x in toleradas if x["texto"] == txt and x["problema"] == p and x["de"] - 0.01 <= min(ts) and max(ts) <= x["ate"] + 0.01), None)
        item = {"texto": txt, "problema": p, "de": min(ts), "ate": max(ts), "vezes": len(ts), "aceito": bool(tol), "motivo": tol["motivo"] if tol else None}
        ocorr.append(item)
        if not tol:
            problemas.append(f"{txt!r}: {p} (t = {min(ts)} a {max(ts)})")
    return {"instantes": n, "ocorrencias": ocorr, "problemas": problemas, "resultado": "APROVADO" if not problemas else "REPROVADO"}
