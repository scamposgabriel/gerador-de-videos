"""Linha de comando do motor genérico e do Creative Intelligence."""
import argparse
import json
import platform
import shutil
import sys
from pathlib import Path
from .shared.paths import ffmpeg, ffprobe

def verificar_ambiente():
    ok=True
    print(f"Python {sys.version.split()[0]} ({platform.system()})")
    if sys.version_info < (3,11):
        print("ERRO: Python 3.11+ necessário");ok=False
    for nome,cmd in (("ffmpeg",ffmpeg()),("ffprobe",ffprobe())):
        if not shutil.which(cmd) and not Path(cmd).exists():
            print(f"ERRO: {nome} ausente");ok=False
        else: print(f"{nome}: OK")
    for mod in ("playwright","edge_tts","numpy","yaml"):
        try: __import__(mod);print(f"{mod}: OK")
        except ImportError: print(f"ERRO: {mod} não instalado");ok=False
    try:
        import asyncio
        from playwright.async_api import async_playwright
        from .renderer.browser import abrir
        async def abrir_navegador():
            async with async_playwright() as pw:
                nav,nome=await abrir(pw,"auto");await nav.close();return nome
        print("navegador:",asyncio.run(abrir_navegador()))
    except Exception as e: print("ERRO navegador:",e);ok=False
    print("AMBIENTE OK" if ok else "VERIFIQUE O AMBIENTE")
    return 0 if ok else 1

def main(argv=None):
    argv=list(sys.argv[1:] if argv is None else argv)
    if argv[:1]==["ci"]:
        sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"creative-intelligence"))
        from creative_intelligence.cli import main as ci_main
        return ci_main(argv[1:])
    p=argparse.ArgumentParser(prog="python -m engine")
    subs=p.add_subparsers(dest="cmd",required=True)
    subs.add_parser("verificar-ambiente")
    q=subs.add_parser("poc");q.add_argument("--faixas",type=int,default=2)
    q=subs.add_parser("episodio");q.add_argument("pasta");q.add_argument("--ate",type=float)
    q.add_argument("--faixas",type=int);q.add_argument("--refazer-vozes",action="store_true")
    q=subs.add_parser("fotos");q.add_argument("pasta");q.add_argument("instantes")
    q=subs.add_parser("qa");q.add_argument("video")
    a=p.parse_args(argv)
    if a.cmd=="verificar-ambiente": return verificar_ambiente()
    if a.cmd=="poc":
        from .poc import rodar
        return 0 if rodar(a.faixas)["resultado"]=="APROVADO" else 1
    if a.cmd=="episodio":
        from .pipeline import produzir
        result=produzir(Path(a.pasta).resolve(),a.ate,a.faixas,a.refazer_vozes)
        return 0 if a.ate is not None or result["qa"]["resultado_tecnico"]=="APROVADO" else 1
    if a.cmd=="fotos":
        from .pipeline import fotos
        print("\n".join(str(x) for x in fotos(Path(a.pasta).resolve(),[float(x) for x in a.instantes.split(",")])))
        return 0
    if a.cmd=="qa":
        from .qa import video_qa
        from .shared.config import plataforma,producao
        result=video_qa.verificar(Path(a.video),plataforma("reels"),producao()["qa"])
        print(json.dumps(result,ensure_ascii=False,indent=2))
        return 0 if result["resultado"]=="APROVADO" else 1
    return 2

if __name__=="__main__":
    raise SystemExit(main())
