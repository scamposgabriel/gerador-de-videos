"""Efeitos e trilha do motor cinema 3D, sintetizados com numpy (sem amostra de terceiros, sem licença a gerenciar).

Só entram aqui os sons que `sfx.py` não tinha; nenhum som existente foi trocado. Cada efeito usa semente própria, então o
mesmo evento gera sempre o mesmo som, em qualquer ordem.

A trilha em seções é opcional (`audio.trilha: cinema` no storyboard). As seções vêm da cena 3D:
`[[ini_s, fim_s, "suspense" | "contagem" | "silencio" | "caos" | "comico"]]`.
"""
import wave
from pathlib import Path

import numpy as np

TAXA = 48000
MODOS_TRILHA = ("suspense", "contagem", "silencio", "caos", "comico")


def _tn(dur):
    return np.arange(int(dur * TAXA)) / TAXA


def _hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def _rng(semente):
    return np.random.default_rng(semente)


def _env(tn, ataque, queda):
    return np.minimum(1, tn / ataque) * np.exp(-tn / queda)


def _grave(x, fc):
    """Passa-baixa rápido (média móvel repetida), para sons longos."""
    n = max(1, int(TAXA / (fc * 2.2)))
    k = np.ones(n) / n
    return np.convolve(np.convolve(x, k, "same"), k, "same")


def _um_polo(x, fc):
    """Filtro de um polo com corte variável (fc pode ser um vetor). Só para sons curtos."""
    a = 1 - np.exp(-2 * np.pi * np.broadcast_to(fc, x.shape) / TAXA)
    y = np.empty_like(x)
    v = 0.0
    for i in range(len(x)):
        v += a[i] * (x[i] - v)
        y[i] = v
    return y


def _ruido(dur, baixo=None, alto=None, semente=0):
    r = _rng(semente).standard_normal(int(dur * TAXA))
    if alto:
        r = _um_polo(r, alto)
    if baixo:
        r = r - _um_polo(r, baixo)
    return r


def _serra(f, tn, harm=6):
    return sum(np.sin(2 * np.pi * f * h * tn) / h for h in range(1, harm + 1))


# ---------------------------------------------------------------- efeitos curtos
def bolha():
    tn = _tn(0.2)
    f = 280 + 520 * (1 - np.exp(-tn / 0.06))
    return np.sin(2 * np.pi * np.cumsum(f) / TAXA) * np.exp(-tn / 0.07) * np.minimum(1, tn / 0.003) * 0.3


def splash():
    n = int(0.45 * TAXA)
    tn = np.arange(n) / TAXA
    corpo = _um_polo(_rng(101).standard_normal(n), 2600) * np.exp(-tn / 0.12) * 0.5
    b = bolha()
    return corpo + np.concatenate([b, np.zeros(n - len(b))]) * 0.7


def kaching():
    tn = _tn(0.9)
    sino = sum(a * np.sin(2 * np.pi * f * tn) * np.exp(-tn / d)
               for f, a, d in ((2093, 1, 0.45), (2637, 0.7, 0.35), (3520, 0.45, 0.25), (4186, 0.3, 0.2)))
    s = (sino * 0.25 + _ruido(0.9, 3000, None, 5) * np.exp(-tn / 0.05) * 0.4) * np.minimum(1, tn / 0.002)
    s2 = np.zeros_like(s)
    i = int(0.07 * TAXA)
    s2[i:] = s[:-i] * 0.8
    return (s * 0.5 + s2) * 0.32


def vidro():
    n = int(0.7 * TAXA)
    tn = np.arange(n) / TAXA
    r = _rng(8)
    s = _ruido(0.7, 2500, None, 9) * np.exp(-tn / 0.08) * 0.6
    for _ in range(14):
        t0, f = r.uniform(0, 0.35), r.uniform(2500, 6500)
        i = int(t0 * TAXA)
        m = n - i
        s[i:] += np.sin(2 * np.pi * f * tn[:m]) * np.exp(-tn[:m] / r.uniform(0.02, 0.08)) * r.uniform(0.15, 0.35)
    return s * 0.35


def subida(dur=1.2):
    n = int(dur * TAXA)
    u = np.linspace(0, 1, n)
    ruido = _um_polo(_rng(103).standard_normal(n), 300 + 6000 * u ** 2)
    tom = np.sin(2 * np.pi * np.cumsum(200 + 700 * u ** 2) / TAXA) * 0.3
    return (ruido * 0.6 + tom) * u ** 2 * 0.3


def _tique():
    tn = _tn(0.06)
    return (np.sin(2 * np.pi * 1850 * tn) * np.exp(-tn / 0.012) + _ruido(0.06, 3000, None, 41) * np.exp(-tn / 0.004) * 0.5) * 0.22


def notificacao():
    tn = _tn(0.7)
    s = np.zeros_like(tn)
    for ini, f in ((0.0, 1318.5), (0.11, 1760.0)):
        i = int(ini * TAXA)
        m = len(tn) - i
        s[i:] += (np.sin(2 * np.pi * f * tn[:m]) + 0.25 * np.sin(4 * np.pi * f * tn[:m]) * np.exp(-tn[:m] / 0.08)) * np.exp(-tn[:m] / 0.22)
    return s * np.minimum(1, tn / 0.003) * 0.17


def risco():
    u = np.linspace(0, 1, int(0.28 * TAXA))
    return _ruido(0.28, 1500, 6000, 52) * np.sin(np.pi * u) ** 0.6 * (0.7 + 0.3 * np.sin(2 * np.pi * 38 * u * 0.28)) * 0.22


def roleta(dur=0.9):
    n = int(dur * TAXA)
    s = np.zeros(n)
    t, passo = 0.0, 0.035
    tq = _tique()
    while t < dur - 0.06:
        i = int(t * TAXA)
        m = min(len(tq), n - i)
        s[i:i + m] += tq[:m] * 0.8
        t += passo
        passo *= 1.09
    return s


def chiado(dur=4.0):
    tn = _tn(dur)
    r = _rng(71)
    s = _ruido(dur, 2200, 9000, 72) * (0.55 + 0.25 * np.sin(2 * np.pi * 0.7 * tn) + 0.2 * np.sin(2 * np.pi * 1.9 * tn + 1))
    for _ in range(int(dur * 38)):
        i = int(r.uniform(0, dur - 0.02) * TAXA)
        m = int(r.uniform(0.002, 0.012) * TAXA)
        s[i:i + m] += r.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)) * r.uniform(0.6, 2.2)
    return s * np.minimum(1, tn / 0.35) * np.minimum(1, (dur - tn) / 0.6) * 0.09


def chama():
    n = int(0.8 * TAXA)
    u = np.linspace(0, 1, n)
    return _um_polo(_rng(104).standard_normal(n), 150 + 1400 * np.sin(np.pi * u) ** 2) * np.sin(np.pi * u) ** 1.5 * 0.35


def explosao():
    r = _rng(201)
    tn = _tn(4.2)
    sub = np.sin(2 * np.pi * np.cumsum(30 + 75 * np.exp(-tn / 0.16)) / TAXA) * _env(tn, 0.004, 0.9)
    corpo = _grave(r.standard_normal(len(tn)), 320) * _env(tn, 0.006, 0.75) * 3.2
    estouro = r.standard_normal(len(tn)) * _env(tn, 0.001, 0.07) * 0.8
    cauda = _grave(r.standard_normal(len(tn)), 110) * _env(tn, 0.2, 1.6) * 3.0
    estalos = np.zeros_like(tn)
    for _ in range(90):
        i = int(r.uniform(0.08, 2.4) * TAXA)
        m = int(r.uniform(0.003, 0.02) * TAXA)
        estalos[i:i + m] += r.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)) * r.uniform(0.1, 0.6) * np.exp(-i / TAXA / 1.1)
    return np.tanh((sub * 1.1 + corpo + estouro + cauda + estalos) * 1.15) * 0.85


def pavio(dur=1.6):
    r = _rng(202)
    tn = _tn(dur)
    x = r.standard_normal(len(tn))
    s = (x - _grave(x, 3500)) * (0.35 + 0.65 * np.abs(_grave(r.standard_normal(len(tn)), 30)) * 6)
    for _ in range(int(dur * 30)):
        i = int(r.uniform(0, dur - 0.02) * TAXA)
        s[i:i + 120] += r.standard_normal(120) * 1.6
    return s * np.minimum(1, tn / 0.02) * np.minimum(1, (dur - tn) / 0.15) * 0.11


def ondas(dur=10.0):
    r = _rng(203)
    tn = _tn(dur)
    mar = _grave(r.standard_normal(len(tn)), 700)
    vai = 0.45 + 0.55 * np.maximum(0, np.sin(2 * np.pi * tn / 4.3 - 1)) ** 2
    vento = _grave(r.standard_normal(len(tn)), 260) * (0.7 + 0.3 * np.sin(2 * np.pi * tn / 6.1))
    return (mar * vai + vento) * np.minimum(1, tn / 0.4) * np.minimum(1, (dur - tn) / 0.8) * 0.17


def gaivota():
    out = np.zeros(int(1.3 * TAXA))
    for ini, d, f0 in ((0.0, 0.32, 1500), (0.38, 0.22, 1700), (0.66, 0.5, 1450)):
        tn = _tn(d)
        f = f0 + 700 * np.sin(np.pi * tn / d) - 300 * tn / d + 45 * np.sin(2 * np.pi * 28 * tn)
        ph = 2 * np.pi * np.cumsum(f) / TAXA
        s = (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)) * np.sin(np.pi * tn / d) ** 0.7
        i = int(ini * TAXA)
        out[i:i + len(s)] += s
    return out * 0.11


def splat():
    tn = _tn(0.4)
    return (_grave(_rng(204).standard_normal(len(tn)), 900) * _env(tn, 0.002, 0.07) * 2.4
            + np.sin(2 * np.pi * np.cumsum(180 * np.exp(-tn / 0.08) + 55) / TAXA) * _env(tn, 0.002, 0.09)) * 0.45


def queda(dur=1.4):
    tn = _tn(dur)
    u = tn / dur
    f = 1900 - 1350 * u ** 1.4
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.012 * np.sin(2 * np.pi * 11 * tn))) / TAXA) * u ** 1.6 * np.minimum(1, (dur - tn) / 0.03) * 0.2


def esmaga():
    r = _rng(205)
    tn = _tn(1.4)
    s = np.sin(2 * np.pi * np.cumsum(40 + 130 * np.exp(-tn / 0.03)) / TAXA) * _env(tn, 0.002, 0.22)
    for f, d in ((311, 0.5), (487, 0.35), (829, 0.28), (1327, 0.2), (2113, 0.12)):
        s += np.sin(2 * np.pi * f * tn + r.uniform(0, 6)) * _env(tn, 0.002, d) * 0.2
    s += _grave(r.standard_normal(len(tn)), 1600) * _env(tn, 0.001, 0.1) * 1.8
    v = vidro()
    s[:len(v)] += v * 1.3
    return np.tanh(s) * 0.7


def alarme(dur=1.2):
    tn = _tn(dur)
    ph = 2 * np.pi * np.cumsum(np.where((tn * 3.3) % 1 < 0.5, 440, 370)) / TAXA
    return (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)) * np.minimum(1, tn / 0.02) * np.minimum(1, (dur - tn) / 0.1) * 0.07


def tambor():
    tn = _tn(0.8)
    return (np.sin(2 * np.pi * np.cumsum(55 + 60 * np.exp(-tn / 0.05)) / TAXA) * _env(tn, 0.003, 0.25)
            + _grave(_rng(206).standard_normal(len(tn)), 600) * _env(tn, 0.002, 0.05) * 1.5) * 0.6


def alerta():
    tn = _tn(0.6)
    return sum(_serra(f, tn, 7) for f in (233, 247, 349)) * _env(tn, 0.008, 0.18) * 0.09


def womp():
    out = np.zeros(int(1.1 * TAXA))
    for k, (ini, f, d) in enumerate(((0.0, 196, 0.28), (0.3, 175, 0.75))):
        tn = _tn(d)
        ph = 2 * np.pi * np.cumsum(f * (1 - 0.1 * (tn / d) * k) * (1 + 0.02 * np.sin(2 * np.pi * 6 * tn))) / TAXA
        s = sum(np.sin(h * ph) / h for h in range(1, 7)) * np.minimum(1, tn / 0.03) * np.minimum(1, (d - tn) / 0.12)
        i = int(ini * TAXA)
        out[i:i + len(s)] += s
    return out * 0.11


def pio():
    out = np.zeros(int(0.8 * TAXA))
    for ini, d in ((0.0, 0.16), (0.24, 0.4)):
        tn = _tn(d)
        s = np.sin(2 * np.pi * np.cumsum(520 - 90 * tn / d) / TAXA) * np.sin(np.pi * tn / d) ** 0.8
        i = int(ini * TAXA)
        out[i:i + len(s)] += s
    return out * 0.2


def alavanca():
    r = _rng(207)
    tn = _tn(0.45)
    s = np.zeros_like(tn)
    for ini, f in ((0.0, 900), (0.16, 520)):
        i = int(ini * TAXA)
        m = len(tn) - i
        s[i:] += np.sin(2 * np.pi * f * tn[:m]) * _env(tn[:m], 0.001, 0.03) + _grave(r.standard_normal(m), 2500) * _env(tn[:m], 0.001, 0.02) * 1.8
    return s * 0.35


SONS = {f.__name__: f for f in (bolha, splash, kaching, vidro, subida, notificacao, risco, roleta, chiado, chama, explosao,
                                pavio, ondas, gaivota, splat, queda, esmaga, alarme, tambor, alerta, womp, pio, alavanca)}
# efeitos que aceitam "dur" no evento, com a duração padrão de cada um
DURACOES = {"subida": 1.2, "roleta": 0.9, "chiado": 4.0, "pavio": 1.6, "ondas": 10.0, "queda": 1.4, "alarme": 1.2}


# ---------------------------------------------------------------- trilha em seções
def _somar(buf, ini, sinal, pan=0.0):
    i = int(ini * TAXA)
    if i >= len(buf):
        return
    s = sinal[: len(buf) - i]
    buf[i:i + len(s), 0] += s * np.sqrt((1 - pan) / 2) * 1.414
    buf[i:i + len(s), 1] += s * np.sqrt((1 + pan) / 2) * 1.414


def _nota(buf, t, midi, dur, vol, pan=0.0, queda_=0.18, harm=3):
    tn = _tn(dur)
    f = _hz(midi)
    s = sum(np.sin(2 * np.pi * f * h * tn) / (h * h) for h in range(1, harm + 1))
    _somar(buf, t, s * _env(tn, 0.004, queda_) * np.minimum(1, (dur - tn) / 0.03) * vol, pan)


def trilha(secoes: list, duracao: float, arq: Path, alvo_rms_db: float = -23.0, bpm: int = 120):
    """Grava a trilha estéreo 48 kHz. Fora das seções pedidas há silêncio."""
    for _, _, modo in secoes:
        if modo not in MODOS_TRILHA:
            raise ValueError(f"modo de trilha desconhecido: {modo} (há: {', '.join(MODOS_TRILHA)})")
    buf = np.zeros((int(duracao * TAXA) + 3 * TAXA, 2))
    b = 60 / bpm
    for ini, fim, modo in secoes:
        d = fim - ini
        if d <= 0 or modo == "silencio":
            continue
        tn = _tn(d + 0.3)
        borda = np.minimum(1, tn / 0.05) * np.minimum(1, (d + 0.3 - tn) / 0.3)
        if modo in ("suspense", "contagem"):                 # bordão grave + ostinato em colcheias + pulso
            drone = np.sin(2 * np.pi * 55 * tn) + 0.5 * np.sin(2 * np.pi * 82.5 * tn) + 0.3 * np.sin(2 * np.pi * 110.6 * tn)
            sobe = 1 + (tn / d) * (1.6 if modo == "contagem" else 0.5)
            _somar(buf, ini, drone * borda * sobe * 0.07)
            k, t = 0, ini
            padrao = [45, 45, 48, 45, 51, 45, 48, 46]
            while t < fim - 0.05:
                _nota(buf, t, padrao[k % 8] + 12, 0.26, 0.17, 0.35 if k % 2 else -0.35, queda_=0.09, harm=5)
                if k % 4 == 0:
                    _somar(buf, t, tambor() * 0.45)
                if modo == "contagem":
                    _nota(buf, t + b / 4, 69 + k, 0.12, 0.07, queda_=0.05)
                k += 1
                t += b / 2
        elif modo == "caos":                                 # metais graves e tambores
            _somar(buf, ini, sum(_serra(_hz(m), tn, 6) for m in (33, 40, 45)) * borda * np.exp(-tn / 2.4) * 0.07)
            k, t = 0, ini + 0.35
            while t < fim - 0.05:
                _somar(buf, t, tambor() * (0.8 if k % 4 == 0 else 0.45), 0.2 if k % 2 else -0.2)
                if k % 4 == 2:
                    _somar(buf, t, alerta() * 0.7)
                k += 1
                t += b / 2
        else:                                                # comico: pizzicato saltitante
            baixo = [48, 55, 52, 55, 50, 57, 53, 57]
            melodia = [72, 0, 76, 79, 0, 77, 76, 0, 74, 0, 77, 81, 0, 79, 77, 0]
            k, t = 0, ini
            while t < fim - 0.05:
                if k % 2 == 0:
                    _nota(buf, t, baixo[(k // 2) % 8] - 12, 0.35, 0.3, -0.1, queda_=0.13, harm=4)
                else:
                    _nota(buf, t, baixo[(k // 2) % 8] + 12, 0.2, 0.09, 0.25, queda_=0.06)
                if melodia[k % 16]:
                    _nota(buf, t, melodia[k % 16], 0.3, 0.11, 0.15, queda_=0.1, harm=2)
                k += 1
                t += b / 2
    buf = buf[: int(duracao * TAXA)]
    rms = np.sqrt(np.mean(buf ** 2))
    if rms > 1e-6:
        buf *= 10 ** (alvo_rms_db / 20) / rms
    buf = np.tanh(buf * 1.2) / 1.2
    with wave.open(str(arq), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(TAXA)
        w.writeframes((np.clip(buf, -1, 1) * 32767).astype("<i2").tobytes())
