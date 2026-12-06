"""Integridade do manifesto: contrato válido, arquivos existem, hash confere, licença e origem declaradas (sem inventar)."""
from pathlib import Path

from ..shared.contracts import validar
from ..shared.paths import RAIZ, sha256

PENDENTE = ("desconhecid", "a verificar", "não verificad", "nao verificad", "?")


def verificar(manifesto: dict, raiz: Path = RAIZ) -> dict:
    problemas = list(validar("manifesto", manifesto))
    avisos = []
    if not problemas:
        for a in manifesto["arquivos"]:
            p = raiz / a["caminho"]
            if not p.exists():
                problemas.append(f"arquivo não existe: {a['caminho']}")
                continue
            if sha256(p) != a["sha256"]:
                problemas.append(f"hash não confere: {a['caminho']}")
            lic = a["licenca"].strip().lower()
            if not lic or any(p in lic for p in PENDENTE):
                avisos.append(f"licença pendente de verificação: {a['caminho']} ({a['licenca']})")
    return {"problemas": problemas, "avisos": avisos, "resultado": "APROVADO" if not problemas else "REPROVADO"}
