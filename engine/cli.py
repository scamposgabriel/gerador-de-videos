"""Linha de comando do motor genérico e do Creative Intelligence."""
import argparse
import json
import platform
import shutil
import subprocess
import sys
from pathlib import Path

from .shared.paths import RAIZ, ffmpeg, ffprobe


def verificar_ambiente():
    ok = True
    print(f"Python {sys.version.split()[0]} ({platform.system()} {platform.machine()})")
    if sys.version_info < (3, 11):
        print("ERRO: Python 3.11+ necessário")
        ok = False
    for nome, cmd in (("ffmpeg", ffmpeg()), ("ffprobe", ffprobe())):
        if not shutil.which(cmd) and not Path(cmd).exists():
            print(f"ERRO: {nome} ausente")
            ok = False
        else:
            print(f"{nome}: OK")
    for mod in ("playwright", "edge_tts", "numpy", "yaml"):
        try:
            __import__(mod)
            print(f"{mod}: OK")
        except ImportError:
            print(f"ERRO: {mod} não instalado")
            ok = False
    try:
        import asyncio

        from playwright.async_api import async_playwright

        from .renderer.browser import abrir

        async def abrir_navegador():
            async with async_playwright() as pw:
                nav, nome = await abrir(pw, "auto")
                await nav.close()
                return nome

        print("navegador:", asyncio.run(abrir_navegador()))
    except Exception as e:
        print("ERRO navegador:", e)
        ok = False
    # opcionais: não reprovam o ambiente, só dizem o que está disponível
    three = RAIZ / "node_modules" / "three" / "package.json"
    print("Three.js (3D e modo composicao):", json.loads(three.read_text())["version"] if three.is_file() else "ausente — rode `npm ci`")
    for mod, extra in (("faster_whisper", "asr: confere a fala e alinha áudio importado"), ("piper", "piper: voz local"),
                       ("PIL", "personagem: camadas de boca 2D")):
        try:
            __import__(mod)
            print(f"opcional {extra}: OK")
        except ImportError:
            print(f"opcional {extra}: não instalado")
    print("AMBIENTE OK" if ok else "VERIFIQUE O AMBIENTE")
    return 0 if ok else 1


def _params(pares: list[str] | None) -> dict | None:
    if not pares:
        return None
    out = {}
    for p in pares:
        k, _, v = p.partition("=")
        out[k] = {"true": True, "false": False}.get(v.lower(), v) if v else True
    return out


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="python -m engine", description="Motor de vídeos determinístico. Nada é publicado.")
    subs = p.add_subparsers(dest="cmd", required=True)

    def cmd(nome, ajuda, *, episodio=False, composicao=False):
        q = subs.add_parser(nome, help=ajuda, description=ajuda)
        if episodio:
            q.add_argument("pasta")
        if composicao:
            q.add_argument("--formato", help="plataforma de config/platforms.yaml (ex.: youtube_longo)")
            q.add_argument("--param", action="append", metavar="chave=valor", help="parâmetro enviado a todas as cenas")
        return q

    cmd("verificar-ambiente", "confere Python, FFmpeg, navegador e extras")
    q = cmd("novo", "cria um episódio com todos os contratos", episodio=True)
    q.add_argument("--marca", required=True)
    q.add_argument("--titulo")
    cmd("validar", "confere os contratos sem gerar voz nem renderizar", episodio=True)
    cmd("storyboard", "rascunha storyboard e cenas a partir do roteiro (não sobrescreve)", episodio=True)
    for nome, ajuda in (("episodio", "produz o vídeo completo (retoma do cache) com QA"),
                        ("retomar", "o mesmo que `episodio`: o cache de segmentos continua de onde parou"),
                        ("preview", "prévia rápida em meia resolução"),
                        ("cena", "renderiza só uma cena, para teste")):
        q = cmd(nome, ajuda, episodio=True, composicao=True)
        if nome == "cena":
            q.add_argument("cena")
        if nome in ("episodio", "retomar", "cena"):
            q.add_argument("--modo", choices=("preview", "homologacao", "producao"), default="preview" if nome == "cena" else "producao")
        q.add_argument("--variante", help="sufixo dos arquivos (ex.: boca-proposta)")
        q.add_argument("--faixas", type=int, help="navegadores em paralelo")
        q.add_argument("--refazer-vozes", action="store_true")
        if nome in ("episodio", "retomar"):
            q.add_argument("--ate", type=float, help="renderiza só até este segundo")
    q = cmd("fotos", "salva quadros em instantes escolhidos", episodio=True, composicao=True)
    q.add_argument("instantes", help="lista separada por vírgula; -1 = capa")
    q = cmd("folha", "folha de contato com quadros representativos", episodio=True, composicao=True)
    q.add_argument("--quadros", type=int, default=12)
    cmd("status", "mostra o andamento da última produção (output/status.json)", episodio=True)
    q = cmd("exportar", "copia vídeos, capas, QA e manifestos para uma pasta de entrega", episodio=True)
    q.add_argument("destino")
    q = subs.add_parser("qa", help="QA técnico de um MP4")
    q.add_argument("video")
    q.add_argument("--formato", default="reels")
    cmd("testar", "roda os testes (pytest e node --test)")
    q = cmd("poc", "prova de conceito de determinismo")
    q.add_argument("--faixas", type=int, default=2)
    q = cmd("camadas-boca", "gera as camadas de boca 2D de uma marca (não altera a arte)")
    q.add_argument("marca_pasta")
    q = cmd("gerar-personagem3d", "recria o GLB do personagem 3D de exemplo")
    q.add_argument("destino", nargs="?")
    return p


def _produzir_composicao(a, pasta: Path) -> int:
    from .produce import produzir
    modo = "preview" if a.cmd == "preview" else a.modo
    r = produzir(pasta, formato=a.formato, modo=modo, cena=getattr(a, "cena", None), ate=getattr(a, "ate", None),
                 faixas=a.faixas, variante=a.variante, params=_params(a.param), refazer_vozes=a.refazer_vozes)
    print(r["video"])
    if "qa" not in r:
        return 0
    return 0 if all(r["qa"][d]["resultado"] == "APROVADO" for d in ("tecnico", "visual", "audio", "editorial")) else 1


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv[:1] == ["ci"]:
        sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "creative-intelligence"))
        from creative_intelligence.cli import main as ci_main
        return ci_main(argv[1:])
    a = _parser().parse_args(argv)
    if a.cmd == "verificar-ambiente":
        return verificar_ambiente()
    if a.cmd == "poc":
        from .poc import rodar
        return 0 if rodar(a.faixas)["resultado"] == "APROVADO" else 1
    if a.cmd == "qa":
        from .qa import video_qa
        from .shared.config import plataforma, producao
        result = video_qa.verificar(Path(a.video), plataforma(a.formato), producao()["qa"])
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result["resultado"] == "APROVADO" else 1
    if a.cmd == "testar":
        cod = subprocess.run([sys.executable, "-m", "pytest", "-q"], cwd=RAIZ).returncode
        node = shutil.which("node")
        if node:
            arquivos = [str(x) for x in sorted((RAIZ / "tests" / "js").glob("*.test.mjs"))]
            cod = subprocess.run([node, "--test", *arquivos], cwd=RAIZ).returncode or cod
        else:
            print("aviso: node ausente — testes de JavaScript NÃO executados")
        return cod
    if a.cmd == "camadas-boca":
        from .tools.mouth_layers import gerar
        print("\n".join(str(x) for x in gerar(Path(a.marca_pasta))))
        return 0
    if a.cmd == "gerar-personagem3d":
        from .tools import personagem3d
        print(personagem3d.gerar(Path(a.destino) if a.destino else personagem3d.PADRAO))
        return 0

    pasta = Path(a.pasta).resolve()
    if a.cmd in ("novo", "storyboard", "validar"):
        from . import scaffold
        if a.cmd == "novo":
            print("\n".join(str(x) for x in scaffold.novo(pasta, a.marca, a.titulo)))
        elif a.cmd == "storyboard":
            criados = scaffold.storyboard(pasta)
            print("\n".join(str(x) for x in criados) if criados else "nada criado: os arquivos já existem")
        else:
            print(json.dumps(scaffold.validar(pasta), ensure_ascii=False, indent=2))
        return 0
    if a.cmd == "status":
        arq = pasta / "output" / "status.json"
        print(arq.read_text(encoding="utf-8") if arq.is_file() else '{"estado": "sem producao"}')
        return 0
    if a.cmd == "exportar":
        from .export import exportar
        print("\n".join(str(x) for x in exportar(pasta, Path(a.destino))))
        return 0

    from .pipeline import composicao
    novo_modo = composicao(pasta)
    if a.cmd == "fotos":
        ts = [float(x) for x in a.instantes.split(",")]
        if novo_modo:
            from .produce import fotos
            feitas = fotos(pasta, ts, a.formato, _params(a.param))
        else:
            from .pipeline import fotos
            feitas = fotos(pasta, ts)
        print("\n".join(str(x) for x in feitas))
        return 0
    if a.cmd == "folha":
        from .produce import folha
        print(folha(pasta, a.formato, a.quadros, params=_params(a.param)))
        return 0
    if novo_modo:
        return _produzir_composicao(a, pasta)
    if a.cmd in ("cena", "preview") or a.formato or a.variante or a.param:
        print("este episódio usa o motor clássico (2d/3d/hibrido): `cena`, `preview`, --formato, --variante e --param "
              "exigem producao.motor: composicao")
        return 2
    from .pipeline import produzir
    result = produzir(pasta, a.ate, a.faixas, a.refazer_vozes)
    return 0 if a.ate is not None or result["qa"]["resultado_tecnico"] == "APROVADO" else 1


if __name__ == "__main__":
    raise SystemExit(main())
