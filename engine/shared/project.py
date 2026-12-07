"""Projeto de conteúdo × motor. O episódio pode morar em outro repositório (ex.: o privado de um canal): o "projeto" é a
primeira pasta acima do episódio que tem `brand/`. Marcas e assets são procurados lá; o motor não guarda material de canal."""
from pathlib import Path

from .paths import RAIZ


def projeto_de(pasta: Path) -> Path:
    pasta = Path(pasta).resolve()
    for p in pasta.parents:
        if (p / "brand").is_dir():
            return p
    return RAIZ


def marca_dir(projeto: Path, nome: str) -> Path:
    for base in (projeto, RAIZ):
        d = base / "brand" / nome
        if (d / "marca.yaml").is_file():
            return d
    raise FileNotFoundError(f"marca '{nome}' não encontrada em {projeto / 'brand'} nem em {RAIZ / 'brand'}")


def relativo_ao(projeto: Path, p: Path) -> str:
    try:
        return Path(p).resolve().relative_to(projeto.resolve()).as_posix()
    except ValueError:
        return Path(p).name
