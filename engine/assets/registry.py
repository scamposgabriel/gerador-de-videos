"""Registro de assets: cada arquivo usado num episódio declara origem e licença (assets/assets.yaml). Sem inventar licença:
quando não se sabe, escreve-se "não verificada" e o QA do manifesto avisa."""
from pathlib import Path

from ..shared.paths import RAIZ, sha256


def entradas(itens: list[dict], raiz: Path = RAIZ) -> tuple[list[dict], list[str]]:
    out, erros = [], []
    for it in itens:
        p = raiz / it["caminho"]
        if not p.exists():
            erros.append(f"asset não existe: {it['caminho']}")
            continue
        out.append({"caminho": it["caminho"], "tipo": it["tipo"], "sha256": sha256(p), "origem": it["origem"], "licenca": it["licenca"]})
    return out, erros
