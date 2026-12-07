# Sons e trilha "de cinema" do motor 3D — tudo sintetizado aqui (sem direito autoral, sem internet).
# registrar() acrescenta os efeitos em trilha.SONS (os vídeos antigos não mudam). cinema() faz a trilha em seções,
# pedidas pela página num evento {"som": "__musica", "secoes": [[ini, fim, "suspense"|"contagem"|"silencio"|"caos"|"comico"]]}.
import numpy as np

import trilha as T

TAXA = T.TAXA
R = np.random.default_rng(2026)


def _tn(dur):
    return np.arange(int(dur * TAXA)) / TAXA


def _grave(x, fc):
    """passa-baixa rápido (média móvel repetida) para sons longos"""
    n = max(1, int(TAXA / (fc * 2.2)))
    k = np.ones(n) / n
    return np.convolve(np.convolve(x, k, "same"), k, "same")


def _env(tn, ataque, queda):
    return np.minimum(1, tn / ataque) * np.exp(-tn / queda)


def explosao():
    tn = _tn(4.2)
    sub = np.sin(2 * np.pi * np.cumsum(30 + 75 * np.exp(-tn / 0.16)) / TAXA) * _env(tn, 0.004, 0.9)
    corpo = _grave(R.standard_normal(len(tn)), 320) * _env(tn, 0.006, 0.75) * 3.2
    estouro = R.standard_normal(len(tn)) * _env(tn, 0.001, 0.07) * 0.8
    cauda = _grave(R.standard_normal(len(tn)), 110) * _env(tn, 0.2, 1.6) * 3.0
    estalos = np.zeros_like(tn)
    for _ in range(90):
        i = int(R.uniform(0.08, 2.4) * TAXA); m = int(R.uniform(0.003, 0.02) * TAXA)
        estalos[i:i + m] += R.standard_normal(m) * np.exp(-np.arange(m) / (m / 4)) * R.uniform(0.1, 0.6) * np.exp(-i / TAXA / 1.1)
    return np.tanh((sub * 1.1 + corpo + estouro + cauda + estalos) * 1.15) * 0.85


def pavio(dur=1.6):
    tn = _tn(dur); r = R.standard_normal(len(tn)); s = (r - _grave(r, 3500)) * (0.35 + 0.65 * np.abs(_grave(R.standard_normal(len(tn)), 30)) * 6)
    for _ in range(int(dur * 30)):
        i = int(R.uniform(0, dur - 0.02) * TAXA); s[i:i + 120] += R.standard_normal(120) * 1.6
    return s * np.minimum(1, tn / 0.02) * np.minimum(1, (dur - tn) / 0.15) * 0.11


def ondas(dur=10.0):
    tn = _tn(dur); r = _grave(R.standard_normal(len(tn)), 700)
    vai = 0.45 + 0.55 * np.maximum(0, np.sin(2 * np.pi * tn / 4.3 - 1)) ** 2
    vento = _grave(R.standard_normal(len(tn)), 260) * (0.7 + 0.3 * np.sin(2 * np.pi * tn / 6.1))
    return (r * vai + vento) * np.minimum(1, tn / 0.4) * np.minimum(1, (dur - tn) / 0.8) * 0.17


def gaivota():
    out = np.zeros(int(1.3 * TAXA))
    for ini, d, f0 in ((0.0, 0.32, 1500), (0.38, 0.22, 1700), (0.66, 0.5, 1450)):
        tn = _tn(d); f = f0 + 700 * np.sin(np.pi * tn / d) - 300 * tn / d + 45 * np.sin(2 * np.pi * 28 * tn)
        ph = 2 * np.pi * np.cumsum(f) / TAXA
        s = (np.sin(ph) + 0.45 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)) * np.sin(np.pi * tn / d) ** 0.7
        i = int(ini * TAXA); out[i:i + len(s)] += s
    return out * 0.11


def splat():
    tn = _tn(0.4)
    return (_grave(R.standard_normal(len(tn)), 900) * _env(tn, 0.002, 0.07) * 2.4
            + np.sin(2 * np.pi * np.cumsum(180 * np.exp(-tn / 0.08) + 55) / TAXA) * _env(tn, 0.002, 0.09)) * 0.45


def queda(dur=1.4):
    tn = _tn(dur); u = tn / dur
    f = 1900 - 1350 * u ** 1.4
    return np.sin(2 * np.pi * np.cumsum(f * (1 + 0.012 * np.sin(2 * np.pi * 11 * tn))) / TAXA) * u ** 1.6 * np.minimum(1, (dur - tn) / 0.03) * 0.2


def esmaga():
    tn = _tn(1.4); s = np.sin(2 * np.pi * np.cumsum(40 + 130 * np.exp(-tn / 0.03)) / TAXA) * _env(tn, 0.002, 0.22)
    for f, d in ((311, 0.5), (487, 0.35), (829, 0.28), (1327, 0.2), (2113, 0.12)):
        s += np.sin(2 * np.pi * f * tn + R.uniform(0, 6)) * _env(tn, 0.002, d) * 0.2
    s += _grave(R.standard_normal(len(tn)), 1600) * _env(tn, 0.001, 0.1) * 1.8
    v = T._vidro(); s[:len(v)] += v * 1.3
    return np.tanh(s) * 0.7


def alarme(dur=1.2):
    tn = _tn(dur); f = np.where((tn * 3.3) % 1 < 0.5, 440, 370)
    ph = 2 * np.pi * np.cumsum(f) / TAXA
    return (np.sin(ph) + 0.5 * np.sin(2 * ph) + 0.3 * np.sin(3 * ph)) * np.minimum(1, tn / 0.02) * np.minimum(1, (dur - tn) / 0.1) * 0.07


def tambor():
    tn = _tn(0.8)
    return (np.sin(2 * np.pi * np.cumsum(55 + 60 * np.exp(-tn / 0.05)) / TAXA) * _env(tn, 0.003, 0.25)
            + _grave(R.standard_normal(len(tn)), 600) * _env(tn, 0.002, 0.05) * 1.5) * 0.6


def alerta():
    tn = _tn(0.6); s = sum(T._serra(f, tn, 7) for f in (233, 247, 349))
    return s * _env(tn, 0.008, 0.18) * 0.09


def womp():
    out = np.zeros(int(1.1 * TAXA))
    for k, (ini, f, d) in enumerate(((0.0, 196, 0.28), (0.3, 175, 0.75))):
        tn = _tn(d); ff = f * (1 - 0.1 * (tn / d) * k) * (1 + 0.02 * np.sin(2 * np.pi * 6 * tn))
        ph = 2 * np.pi * np.cumsum(ff) / TAXA
        s = sum(np.sin(h * ph) / h for h in range(1, 7)) * np.minimum(1, tn / 0.03) * np.minimum(1, (d - tn) / 0.12)
        i = int(ini * TAXA); out[i:i + len(s)] += s
    return out * 0.11


def pio():
    out = np.zeros(int(0.8 * TAXA))
    for ini, d in ((0.0, 0.16), (0.24, 0.4)):
        tn = _tn(d); f = 520 - 90 * tn / d
        s = np.sin(2 * np.pi * np.cumsum(f) / TAXA) * np.sin(np.pi * tn / d) ** 0.8
        i = int(ini * TAXA); out[i:i + len(s)] += s
    return out * 0.2


def alavanca():
    tn = _tn(0.45); s = np.zeros_like(tn)
    for ini, f in ((0.0, 900), (0.16, 520)):
        i = int(ini * TAXA); m = len(tn) - i
        s[i:] += (np.sin(2 * np.pi * f * tn[:m]) * _env(tn[:m], 0.001, 0.03) + _grave(R.standard_normal(m), 2500) * _env(tn[:m], 0.001, 0.02) * 1.8)
    return s * 0.35


def registrar():
    for f in (explosao, pavio, ondas, gaivota, splat, queda, esmaga, alarme, tambor, alerta, womp, pio, alavanca):
        T.SONS[f.__name__] = f


# ------------------------------------------------------------ trilha em seções
def _nota(buf, t, midi, dur, vol, pan=0.0, ataque=0.004, queda_=0.18, harm=3):
    tn = _tn(dur); f = T._hz(midi)
    s = sum(np.sin(2 * np.pi * f * h * tn) / (h * h) for h in range(1, harm + 1))
    T._somar(buf, t, s * _env(tn, ataque, queda_) * np.minimum(1, (dur - tn) / 0.03) * vol, pan)


def cinema(duracao, arq, eventos, alvo_rms_db=-23.0, bpm=120):
    secoes = next((e["secoes"] for e in eventos if e.get("som") == "__musica"), [[0, duracao, "suspense"]])
    buf = np.zeros((int(duracao * TAXA) + 3 * TAXA, 2))
    b = 60 / bpm
    for ini, fim, modo in secoes:
        d = fim - ini
        if d <= 0 or modo == "silencio":
            continue
        tn = _tn(d + 0.3)
        borda = np.minimum(1, tn / 0.05) * np.minimum(1, (d + 0.3 - tn) / 0.3)
        if modo in ("suspense", "contagem"):                 # bordão grave + ostinato em colcheias + pulso
            drone = (np.sin(2 * np.pi * 55 * tn) + 0.5 * np.sin(2 * np.pi * 82.5 * tn) + 0.3 * np.sin(2 * np.pi * 110.6 * tn))
            sobe = 1 + (tn / d) * (1.6 if modo == "contagem" else 0.5)
            T._somar(buf, ini, drone * borda * sobe * 0.07)
            k, t = 0, ini
            padrao = [45, 45, 48, 45, 51, 45, 48, 46]
            while t < fim - 0.05:
                _nota(buf, t, padrao[k % 8] + 12, 0.26, 0.17, 0.35 if k % 2 else -0.35, queda_=0.09, harm=5)
                if k % 4 == 0:
                    T._somar(buf, t, tambor() * 0.45)
                if modo == "contagem":
                    _nota(buf, t + b / 4, 69 + k, 0.12, 0.07, 0.0, queda_=0.05)
                k += 1; t += b / 2
        elif modo == "caos":                                 # metais graves e tambores
            T._somar(buf, ini, sum(T._serra(T._hz(m), tn, 6) for m in (33, 40, 45)) * borda * np.exp(-tn / 2.4) * 0.07)
            k, t = 0, ini + 0.35
            while t < fim - 0.05:
                T._somar(buf, t, tambor() * (0.8 if k % 4 == 0 else 0.45), 0.2 if k % 2 else -0.2)
                if k % 4 == 2:
                    T._somar(buf, t, alerta() * 0.7)
                k += 1; t += b / 2
        elif modo == "comico":                               # pizzicato saltitante
            k, t = 0, ini
            baixo = [48, 55, 52, 55, 50, 57, 53, 57]; mel = [72, 0, 76, 79, 0, 77, 76, 0, 74, 0, 77, 81, 0, 79, 77, 0]
            while t < fim - 0.05:
                if k % 2 == 0:
                    _nota(buf, t, baixo[(k // 2) % 8] - 12, 0.35, 0.3, -0.1, queda_=0.13, harm=4)
                else:
                    _nota(buf, t, baixo[(k // 2) % 8] + 12, 0.2, 0.09, 0.25, queda_=0.06)
                if mel[k % 16]:
                    _nota(buf, t, mel[k % 16], 0.3, 0.11, 0.15, queda_=0.1, harm=2)
                k += 1; t += b / 2
    buf = buf[: int(duracao * TAXA)]
    rms = np.sqrt(np.mean(buf ** 2)) + 1e-9
    buf *= 10 ** (alvo_rms_db / 20) / rms
    buf = np.tanh(buf * 1.2) / 1.2
    T._grava(arq, buf)
