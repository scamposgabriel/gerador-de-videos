"""Sincronia labial por VISEMAS para português do Brasil.

O que é medido e o que é estimado (não confunda os níveis):
  - tempo de cada PALAVRA: medido (eventos do TTS ou alinhamento por reconhecimento de fala);
  - sons de cada palavra: derivados da grafia por regras de pt-BR (grafema → visema), não por reconhecimento de fonemas;
  - posição dentro da palavra: quando o número de picos de energia bate com o de vogais, as vogais são ancoradas nos picos
    do áudio; senão, as durações são proporcionais.
Isto NÃO é alinhamento forçado de fonemas. O fallback por amplitude (envelope.py) é outro nível, mais pobre.
"""
import re
import unicodedata
import wave

import numpy as np

VOGAIS = "aeiou"
PESO = {"A": 1.7, "E": 1.5, "I": 1.3, "O": 1.6, "U": 1.35, "P": 1.0, "F": 0.95, "T": 0.8, "S": 1.05, "K": 0.8}


def _base(c: str) -> str:
    return "".join(x for x in unicodedata.normalize("NFD", c) if not unicodedata.combining(x))


def grafemas_para_visemas(palavra: str) -> list[tuple[str, bool]]:
    """[(visema, é_vogal)] de uma palavra em pt-BR."""
    w = unicodedata.normalize("NFC", palavra.lower())
    w = "".join(c for c in w if c.isalpha() or c == "-").replace("-", "")
    out: list[tuple[str, bool]] = []
    i, n = 0, len(w)
    base = [("c" if c == "ç" else _base(c)) for c in w]
    acento = [c != _base(c) and c != "ç" for c in w]
    while i < n:
        c = base[i]
        prox = base[i + 1] if i + 1 < n else ""
        ant = base[i - 1] if i else ""
        vogal_prox = prox in VOGAIS and prox != ""
        if w[i] == "ç":
            out.append(("S", False))
        elif c in VOGAIS:
            v = c.upper()
            final = i == n - 1 or (i == n - 2 and prox == "s")
            if final and not acento[i] and n > 2:               # átonas finais: "cérebro" → …bru, "você" tem acento
                v = {"E": "I", "O": "U"}.get(v, v)
            out.append((v, True))
        elif c + prox in ("ch", "sh"):
            out.append(("S", False)); i += 1
        elif c + prox in ("lh", "nh"):
            out.append(("T", False)); i += 1
        elif c in "pb":
            out.append(("P", False))
        elif c == "m":
            if vogal_prox:                                        # "m" antes de vogal fecha os lábios; no fim, só nasaliza
                out.append(("P", False))
        elif c in "fv":
            out.append(("F", False))
        elif c == "n":
            if vogal_prox:
                out.append(("T", False))
        elif c == "l":
            out.append(("T", False) if vogal_prox else ("U", False))
        elif c in "td":
            out.append(("T", False))
        elif c in "szxj":
            if not (c == "s" and ant == "s"):
                out.append(("S", False))
        elif c == "c":
            out.append(("S" if prox in ("e", "i") else "K", False))
        elif c == "g":
            out.append(("S" if prox in ("e", "i") else "K", False))
            if prox == "u" and i + 2 < n and base[i + 2] in "ei":
                i += 1                                             # "gue/gui": u mudo
        elif c == "q":
            out.append(("K", False))
            if prox == "u" and i + 2 < n and base[i + 2] in "ei":
                i += 1
        elif c == "r":
            if ant != "r":
                out.append(("K" if (i == 0 or prox == "r") else "T", False))
        elif c == "k":
            out.append(("K", False))
        elif c == "w":
            out.append(("U", False))
        elif c == "y":
            out.append(("I", True))
        i += 1
    return out


def energia(wav, passo_s=0.01) -> np.ndarray:
    """RMS a cada 10 ms, normalizado pelo percentil 95."""
    with wave.open(str(wav), "rb") as w:
        rate, ch = w.getframerate(), w.getnchannels()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32).reshape(-1, ch).mean(axis=1) / 32768
    n = max(1, int(passo_s * rate))
    m = int(np.ceil(len(x) / n))
    x = np.pad(x, (0, m * n - len(x)))
    e = np.sqrt((x.reshape(m, n) ** 2).mean(axis=1))
    ref = np.percentile(e, 95) if len(e) else 1.0
    return np.clip(e / max(ref, 1e-6), 0, 1)


def _picos(e: np.ndarray, qtd: int) -> list[int] | None:
    """Índices dos `qtd` maiores picos locais separados por ≥ 60 ms; None se não houver picos suficientes."""
    if qtd == 0 or len(e) < 3:
        return None
    s = np.convolve(e, np.ones(3) / 3, mode="same")
    cand = [i for i in range(len(s)) if s[i] >= s[max(0, i - 1)] and s[i] >= s[min(len(s) - 1, i + 1)] and s[i] > 0.18]
    escolhidos: list[int] = []
    for i in sorted(cand, key=lambda k: -s[k]):
        if all(abs(i - j) >= 6 for j in escolhidos):
            escolhidos.append(i)
        if len(escolhidos) == qtd:
            return sorted(escolhidos)
    return None


PAUSA_MIN_S = 0.12      # silêncio mais curto que isso é oclusão de consoante, não pausa


def pausas(e: np.ndarray, minimo: float = PAUSA_MIN_S, limiar: float = 0.06) -> list[tuple[float, float]]:
    """Trechos (s) em que o áudio fica em silêncio por pelo menos `minimo` segundos."""
    quieto = np.concatenate([[False], e < limiar, [False]]).astype(np.int8)
    d = np.diff(quieto)
    return [(a / 100, b / 100) for a, b in zip(np.flatnonzero(d == 1), np.flatnonzero(d == -1)) if (b - a) / 100 >= minimo]


def _fechar_nas_pausas(out: list[list], e: np.ndarray, deslocamento: float) -> list[list]:
    """Os tempos por palavra do TTS às vezes avançam sobre a pausa: onde o áudio está calado, a boca fecha."""
    for a, b in pausas(e):
        a, b = round(deslocamento + a + 0.02, 3), round(deslocamento + b - 0.03, 3)
        antes = [x for x in out if x[0] <= b]
        retomar = [b, antes[-1][1], antes[-1][2]] if antes and b < deslocamento + len(e) / 100 - 0.05 else None
        out = [x for x in out if not a <= x[0] <= b] + [[a, "X", 1.0]] + ([retomar] if retomar else [])
        out.sort(key=lambda x: x[0])
    return out


def trilha(palavras: list[dict], wav, deslocamento: float = 0.0) -> tuple[list[list], dict]:
    """[[t_absoluto, visema, força]] e estatísticas. `palavras` = [{t, d, w}] relativas ao início do áudio."""
    e = energia(wav)
    out: list[list] = [[round(deslocamento, 3), "X", 1.0]]
    ancoradas = 0
    for k, p in enumerate(palavras):
        sons = grafemas_para_visemas(p["w"])
        if not sons:
            continue
        ini, dur = p["t"], max(p["d"], 0.06)
        pesos = np.array([PESO[v] for v, _ in sons], dtype=float)
        limites = ini + dur * np.concatenate([[0], np.cumsum(pesos) / pesos.sum()])
        vogais = [i for i, (_, v) in enumerate(sons) if v]
        a, b = int(ini * 100), int(np.ceil((ini + dur) * 100))
        picos = _picos(e[a:b], len(vogais))
        if picos:
            ancoradas += 1
            centros_prop = (limites[:-1] + limites[1:]) / 2
            alvo_x = [ini] + [centros_prop[i] for i in vogais] + [ini + dur]
            alvo_y = [ini] + [(a + q) / 100 for q in picos] + [ini + dur]
            limites = np.maximum.accumulate(np.interp(limites, alvo_x, alvo_y))
        for i, (v, eh_vogal) in enumerate(sons):
            trecho = e[int(limites[i] * 100): max(int(limites[i] * 100) + 1, int(limites[i + 1] * 100))]
            nivel = float(trecho.max()) if len(trecho) else 0.0
            forca = 1.0 if v == "P" else round(float(np.clip(0.45 + 0.65 * nivel, 0.35, 1.0)), 2) if eh_vogal else 0.9
            out.append([round(deslocamento + float(limites[i]), 3), v, forca])
        fim = ini + dur
        prox = palavras[k + 1]["t"] if k + 1 < len(palavras) else None
        if prox is None or prox - fim > 0.09:                      # pausa real: boca fecha
            out.append([round(deslocamento + fim, 3), "X", 1.0])
    out.sort(key=lambda x: x[0])
    out = _fechar_nas_pausas(out, e, deslocamento)
    com_som = sum(1 for p in palavras if grafemas_para_visemas(p["w"]))
    return out, {"nivel": "visemas (grafema→visema em pt-BR, tempo por palavra)", "palavras": com_som,
                 "palavras_ancoradas_no_audio": ancoradas, "visemas": len(out)}


ABERTURA = {"X": 0.0, "P": 0.0, "F": 0.16, "T": 0.26, "S": 0.18, "K": 0.34, "A": 1.0, "E": 0.6, "I": 0.3, "O": 0.72, "U": 0.38}


def metricas(visemas: list[list], wav, deslocamento: float = 0.0, fps: int = 60) -> dict:
    """Coerência mensurável entre boca e áudio (não substitui olhar o vídeo)."""
    e = energia(wav)
    n = int(len(e) / 100 * fps)
    if n < 2 or not visemas:
        return {"quadros": 0}
    ts = np.array([v[0] for v in visemas]) - deslocamento
    aberturas = np.array([ABERTURA[v[1]] * v[2] for v in visemas])
    t = np.arange(n) / fps
    idx = np.clip(np.searchsorted(ts, t, side="right") - 1, 0, len(ts) - 1)
    boca = aberturas[idx]
    som = e[np.clip((t * 100).astype(int), 0, len(e) - 1)]
    silencio = np.zeros(n, dtype=bool)                        # só pausas reais; oclusões de consoante não contam
    for a, b in pausas(e):
        silencio |= (t >= a + 0.05) & (t < b - 0.05)
    forte = som > 0.45
    corr = float(np.corrcoef(boca, som)[0, 1]) if boca.std() > 0 and som.std() > 0 else 0.0
    return {"quadros": n, "correlacao_abertura_energia": round(corr, 3),
            "fechada_no_silencio_pct": round(100 * float((boca[silencio] < 0.06).mean()), 1) if silencio.any() else None,
            "aberta_na_voz_forte_pct": round(100 * float((boca[forte] > 0.06).mean()), 1) if forte.any() else None}
