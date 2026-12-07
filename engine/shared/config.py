"""Configuração externa (config/*.yaml), sobrescrita por episódio quando preciso."""
import os
import platform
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


MOTORES = ("2d", "3d", "hibrido", "composicao")
# argumentos do Chromium por perfil de WebGL. "cpu" (SwiftShader) roda em qualquer máquina, inclusive CI sem placa de vídeo.
PERFIS_WEBGL = {
    "cpu": ["--enable-webgl", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
    "gpu": ["--enable-webgl", "--ignore-gpu-blocklist", "--enable-gpu"],
}


def producao(extra: dict | None = None) -> dict:
    extra = extra or {}
    mode = extra.get("motor", "2d")
    if mode not in MOTORES:
        raise ValueError(f"motor deve ser um de {MOTORES}")
    defaults = ler_yaml(CONFIG / "production.yaml")
    perfil = extra.get("perfil_webgl") or os.environ.get("VIDEO_PERFIL_WEBGL") or "cpu"
    if perfil not in PERFIS_WEBGL:
        raise ValueError("perfil_webgl deve ser cpu ou gpu")
    if mode != "2d":
        args = list(PERFIS_WEBGL[perfil])
        if perfil == "gpu" and platform.system() == "Darwin":
            args.append("--use-angle=metal")
        defaults.update(navegador_args=args, densidade=1, faixas_paralelas=1 if mode != "composicao" else 3)
    cfg = mesclar(defaults, extra)
    cfg["motor"] = mode
    cfg["perfil_webgl"] = perfil
    if "fps" in cfg and (type(cfg["fps"]) is not int or cfg["fps"] not in (24, 30, 60)):
        raise ValueError("fps deve ser 24, 30 ou 60")
    return cfg


def plataforma(nome: str) -> dict:
    todas = ler_yaml(CONFIG / "platforms.yaml")["plataformas"]
    if nome not in todas:
        raise KeyError(f"plataforma '{nome}' não existe em config/platforms.yaml (há: {', '.join(todas)})")
    return {"nome": nome, **todas[nome]}
