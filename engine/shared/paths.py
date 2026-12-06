"""Caminhos do projeto. Nada de caminho absoluto de uma máquina: tudo relativo à raiz do repositório ou a variáveis de ambiente."""
import hashlib
import os
import shutil
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CONFIG = RAIZ / "config"
BRAND = RAIZ / "brand"
EPISODIOS = RAIZ / "episodes"
RUNTIME_JS = RAIZ / "engine" / "renderer" / "runtime.js"


def pasta_trabalho(nome: str) -> Path:
    """Pasta temporária local (fora de pastas sincronizadas): quadros, segmentos e áudios intermediários."""
    base = Path(os.environ.get("VIDEO_TMP") or tempfile.gettempdir()) / "gerador-videos" / nome
    base.mkdir(parents=True, exist_ok=True)
    return base


def ffmpeg() -> str:
    return os.environ.get("FFMPEG_BIN") or shutil.which("ffmpeg") or "ffmpeg"


def ffprobe() -> str:
    return os.environ.get("FFPROBE_BIN") or shutil.which("ffprobe") or "ffprobe"


def sha256(arq: Path) -> str:
    h = hashlib.sha256()
    with open(arq, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()


def relativo(p: Path) -> str:
    """Caminho relativo à raiz do repositório, com barras normais (para manifestos portáveis)."""
    try:
        return Path(p).resolve().relative_to(RAIZ).as_posix()
    except ValueError:
        return Path(p).name
