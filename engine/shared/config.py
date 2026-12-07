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
    extra = extra or {}
    mode = extra.get("motor", "2d")
    if mode not in ("2d", "3d", "hibrido"):
        raise ValueError("motor deve ser 2d, 3d ou hibrido")
    defaults = ler_yaml(CONFIG / "production.yaml")
    if mode != "2d":
        defaults.update(navegador_args=["--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"], densidade=1, faixas_paralelas=1)
    cfg = mesclar(defaults, extra)
    cfg["motor"] = mode
    if "fps" in cfg and (type(cfg["fps"]) is not int or cfg["fps"] not in (24, 30, 60)):
        raise ValueError("fps deve ser 24, 30 ou 60")
    return cfg


def plataforma(nome: str) -> dict:
    todas = ler_yaml(CONFIG / "platforms.yaml")["plataformas"]
    if nome not in todas:
        raise KeyError(f"plataforma '{nome}' não existe em config/platforms.yaml (há: {', '.join(todas)})")
    return {"nome": nome, **todas[nome]}
