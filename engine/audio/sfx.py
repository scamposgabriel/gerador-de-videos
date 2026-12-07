"""Efeitos sonoros ORIGINAIS, sintetizados com numpy (sem amostra de terceiros: nenhuma licença a gerenciar).
Determinísticos: o mesmo evento gera sempre o mesmo som (semente fixa por efeito).

Evento: {"t": segundos, "som": nome, "vol": 0..1, "nota": midi, "dur": s, "pan": -1..1}
"""
import wave
from pathlib import Path

import numpy as np

from . import sfx_cinema

TAXA = 48000


def _t(dur):
    return np.arange(int(dur * TAXA)) / TAXA


def _env(n, ataque=0.005, queda=0.1):
    t = np.arange(n) / TAXA
    a = np.clip(t / max(ataque, 1e-4), 0, 1)
    return a * np.exp(-t / max(queda, 1e-4))


def _ruido(n, semente):
    return np.random.default_rng(semente).standard_normal(n).astype(np.float32)


def _passa_baixa(x, fc):
    """Filtro de um polo (simples e determinístico)."""
    a = np.exp(-2 * np.pi * np.asarray(fc, dtype=np.float64) / TAXA)
    a = np.broadcast_to(a, x.shape)
    y = np.empty_like(x, dtype=np.float64)
    acc = 0.0
    for i in range(len(x)):
        acc = (1 - a[i]) * x[i] + a[i] * acc
        y[i] = acc
    return y.astype(np.float32)


def _hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def whoosh(dur=0.5):
    n = int(dur * TAXA); u = np.linspace(0, 1, n)
    x = _passa_baixa(_ruido(n, 1), 300 + 3500 * np.sin(np.pi * u) ** 2)
    return x * np.sin(np.pi * u) ** 1.5 * 0.9


def pop():
    t = _t(0.12); f = 900 * np.exp(-t * 30) + 220
    return np.sin(2 * np.pi * np.cumsum(f) / TAXA) * _env(len(t), 0.002, 0.03)


def plim(nota=84):
    t = _t(0.7); f = _hz(nota)
    return (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t)) * _env(len(t), 0.003, 0.22) * 0.6


def tique():
    t = _t(0.05)
    return np.sin(2 * np.pi * 2400 * t) * _env(len(t), 0.001, 0.008) * 0.6


def passo():
    """Passinho de pombo: toque curto e abafado de unha no chão."""
    n = int(0.06 * TAXA)
    x = _passa_baixa(_ruido(n, 7), 2500) * _env(n, 0.001, 0.012)
    t = _t(0.06)
    return (x * 0.8 + np.sin(2 * np.pi * 1800 * t) * _env(n, 0.001, 0.006) * 0.3)


def carimbo():
    t = _t(0.25); n = len(t)
    corpo = np.sin(2 * np.pi * (90 + 60 * np.exp(-t * 25)) * t) * _env(n, 0.002, 0.08)
    estalo = _passa_baixa(_ruido(n, 3), 1800) * _env(n, 0.001, 0.02)
    return corpo * 0.9 + estalo * 0.6


def arrulho():
    """Arrulho de pombo sintetizado ("ruu-ruu"): tom grave com vibrato e duas sílabas."""
    partes = []
    for i, (dur, f0) in enumerate([(0.32, 330), (0.18, 0), (0.42, 300)]):
        t = _t(dur)
        if not f0:
            partes.append(np.zeros(len(t), np.float32)); continue
        f = f0 * (1 + 0.06 * np.sin(2 * np.pi * 9 * t)) * (1 - 0.18 * t / dur)
        fase = 2 * np.pi * np.cumsum(f) / TAXA
        som = np.sin(fase) + 0.5 * np.sin(2 * fase) + 0.25 * np.sin(3 * fase)
        env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.8
        partes.append((_passa_baixa(som.astype(np.float32), 900) * env).astype(np.float32))
    return np.concatenate(partes) * 0.7


def tremor(dur=1.2):
    """Ronco grave de câmera tremendo."""
    n = int(dur * TAXA); u = np.linspace(0, 1, n)
    x = _passa_baixa(_ruido(n, 11), 180) * 3.0
    return x * np.sin(np.pi * u) ** 0.6 * (0.6 + 0.4 * np.sin(2 * np.pi * 11 * _t(dur)))


def beep(nota=81, dur=0.12):
    t = _t(dur)
    return np.sin(2 * np.pi * _hz(nota) * t) * np.clip(np.minimum(t / 0.004, (dur - t) / 0.004), 0, 1) * 0.8


def poof():
    """Nuvem de transformação: sopro de ruído que fecha rápido + baque grave."""
    n = int(0.4 * TAXA); u = np.linspace(0, 1, n)
    sopro = _passa_baixa(_ruido(n, 13), 4000 * (1 - u) ** 2 + 250) * np.exp(-u * 7) * 1.4
    t = _t(0.4)
    baque = np.sin(2 * np.pi * (140 * np.exp(-t * 9) + 60) * t) * _env(n, 0.002, 0.07)
    return sopro + baque * 0.8


def riser(dur=1.0):
    """Subida de tensão: ruído que abre o filtro + tom ascendente. Use só antes de uma revelação."""
    n = int(dur * TAXA); u = np.linspace(0, 1, n); t = _t(dur)[:n]
    ruido = _passa_baixa(_ruido(n, 17), 200 + 5000 * u ** 2) * u ** 2
    tom = np.sin(2 * np.pi * np.cumsum(180 + 520 * u ** 2) / TAXA) * u ** 3 * 0.25
    return (ruido * 0.9 + tom) * np.clip((1 - u) / 0.04, 0, 1)


def impacto():
    """Baque grave com cauda curta, para uma revelação."""
    t = _t(0.9); n = len(t)
    sub = np.sin(2 * np.pi * np.cumsum(45 + 75 * np.exp(-t * 14)) / TAXA) * _env(n, 0.003, 0.28)
    corpo = _passa_baixa(_ruido(n, 19), 700) * _env(n, 0.001, 0.09)
    return sub * 0.95 + corpo * 0.7


def brilho(nota=88):
    """Cintilar curto: três parciais em sequência (destaque visual)."""
    out = np.zeros(int(0.7 * TAXA))
    for k, semi in enumerate((0, 4, 7)):
        t = _t(0.45); i = int(k * 0.055 * TAXA)
        s = np.sin(2 * np.pi * _hz(nota + semi) * t) * _env(len(t), 0.002, 0.11)
        out[i:i + len(s)] += s * (0.5 - 0.08 * k)
    return out


def clique():
    t = _t(0.035); n = len(t)
    return (_passa_baixa(_ruido(n, 23), 5000) * 0.6 + np.sin(2 * np.pi * 1500 * t)) * _env(n, 0.0008, 0.006) * 0.7


def ambiente(dur=4.0):
    """Ambiência grave e discreta ("sala escura"), sem melodia: não é música."""
    n = int(dur * TAXA); t = np.arange(n) / TAXA
    ar = _passa_baixa(_ruido(n, 29), 420) * (1 + 0.25 * np.sin(2 * np.pi * 0.23 * t)) * 1.6
    grave = np.sin(2 * np.pi * 55 * t) * 0.22 + np.sin(2 * np.pi * 82.5 * t + 1.1) * 0.12
    env = np.clip(np.minimum(t / 0.6, (dur - t) / 0.4), 0, 1)
    return (ar + grave) * env * 0.5


SONS = {"whoosh": whoosh, "pop": pop, "plim": plim, "tique": tique, "passo": passo, "carimbo": carimbo,
        "arrulho": arrulho, "tremor": tremor, "beep": beep, "poof": poof, "riser": riser, "impacto": impacto,
        "brilho": brilho, "clique": clique, "ambiente": ambiente}
SONS.update({nome: f for nome, f in sfx_cinema.SONS.items() if nome not in SONS})   # só acrescenta, nunca substitui


def _bruto(evento: dict) -> np.ndarray:
    nome = evento["som"]
    if nome not in SONS:
        raise KeyError(f"efeito desconhecido: {nome} (há: {', '.join(SONS)})")
    if nome == "plim":
        return plim(evento.get("nota") or 84)
    padrao = {"whoosh": 0.5, "tremor": 1.2, "riser": 1.0, "ambiente": 4.0, **sfx_cinema.DURACOES}
    if nome in padrao:
        return SONS[nome](evento.get("dur") or padrao[nome])
    if nome == "brilho":
        return brilho(evento.get("nota") or 88)
    if nome == "beep":
        return beep(evento.get("nota") or 81, evento.get("dur", 0.12))
    return SONS[nome]()


def gerar(evento: dict) -> np.ndarray:
    """Efeito com pico normalizado em no máximo 0,95 (o volume do evento é aplicado depois)."""
    s = np.asarray(_bruto(evento), dtype=np.float64)
    pico = float(np.abs(s).max()) if len(s) else 0.0
    return s * (0.95 / pico) if pico > 0.95 else s


def faixa(eventos: list[dict], duracao: float, arq: Path):
    """Junta os eventos numa faixa estéreo WAV 48 kHz."""
    buf = np.zeros((int(duracao * TAXA) + TAXA, 2), dtype=np.float64)
    for e in eventos:
        s = gerar(e).astype(np.float64) * e.get("vol", 1.0)
        pan = float(e.get("pan", 0.0))
        i = int(max(0.0, e["t"]) * TAXA)
        j = min(len(buf), i + len(s))
        if j <= i:
            continue
        buf[i:j, 0] += s[: j - i] * np.sqrt((1 - pan) / 2) * np.sqrt(2)
        buf[i:j, 1] += s[: j - i] * np.sqrt((1 + pan) / 2) * np.sqrt(2)
    buf = buf[: int(duracao * TAXA)]
    with wave.open(str(arq), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(TAXA)
        w.writeframes((np.clip(buf, -1, 1) * 32767).astype(np.int16).tobytes())
