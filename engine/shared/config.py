"""Configuração externa (config/*.yaml), sobrescrita por episódio quando preciso."""
from pathlib import Path

import yaml

from .paths import CONFIG


def ler_yaml(arq: Path) -> dict:
    with open(arq, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def mesclar(base: dict, extra: dict) -> dict:
    out = dict(base)
    for k, v in (extra or {}).items():
        out[k] = mesclar(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def producao(extra: dict | None = None) -> dict:
    return mesclar(ler_yaml(CONFIG / "production.yaml"), extra or {})


def plataforma(nome: str) -> dict:
    todas = ler_yaml(CONFIG / "platforms.yaml")["plataformas"]
    if nome not in todas:
        raise KeyError(f"plataforma '{nome}' não existe em config/platforms.yaml (há: {', '.join(todas)})")
    return {"nome": nome, **todas[nome]}
