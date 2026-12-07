"""Reconhecimento de fala local (extra opcional `asr`: faster-whisper, MIT). Usos:
  1. dar o tempo de cada palavra a um áudio importado ou a uma voz que não informa tempos;
  2. conferir no QA se o que se ouve bate com o roteiro (taxa de divergência de palavras).
O modelo é baixado uma vez para o cache do Hugging Face (fora do Git). VIDEO_ASR_MODELO escolhe o tamanho (padrão: small).
"""
import difflib
import os
import re
import subprocess
import unicodedata
from functools import lru_cache
from pathlib import Path

import numpy as np

from ..shared.paths import ffmpeg


def disponivel() -> bool:
    try:
        import faster_whisper  # noqa: F401
        return True
    except ImportError:
        return False


@lru_cache(maxsize=2)
def _modelo(nome: str):
    try:
        from faster_whisper import WhisperModel
    except ImportError as e:
        raise RuntimeError('reconhecimento de fala indisponível: instale o extra com  pip install -e ".[asr]"') from e
    return WhisperModel(nome, device="cpu", compute_type="int8")


def _pcm16k(arq: Path) -> np.ndarray:
    """Decodifica com o FFmpeg do projeto (não depende da versão do PyAV instalada)."""
    raw = subprocess.run([ffmpeg(), "-v", "error", "-i", str(arq), "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def transcrever(wav: Path, idioma: str = "pt") -> list[dict]:
    m = _modelo(os.environ.get("VIDEO_ASR_MODELO", "small"))
    segs, _ = m.transcribe(_pcm16k(wav), language=idioma.split("-")[0], word_timestamps=True, vad_filter=False,
                           condition_on_previous_text=False, temperature=0.0, beam_size=5)
    return [{"t": round(w.start, 3), "d": round(w.end - w.start, 3), "w": w.word.strip()} for s in segs for w in s.words]


def normalizar(texto: str) -> list[str]:
    t = unicodedata.normalize("NFD", texto.lower())
    t = "".join(c for c in t if not unicodedata.combining(c))
    return re.findall(r"[a-z0-9]+", t)


def divergencia(esperado: str, ouvido: str) -> dict:
    """Taxa de erro de palavras (WER) entre o roteiro e o que foi reconhecido."""
    a, b = normalizar(esperado), normalizar(ouvido)
    linha = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        ant, linha[0] = linha[0], i
        for j, y in enumerate(b, 1):
            ant, linha[j] = linha[j], min(linha[j] + 1, linha[j - 1] + 1, ant + (x != y))
    ops = difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes()
    trocas = [{"roteiro": " ".join(a[i1:i2]), "ouvido": " ".join(b[j1:j2])} for tag, i1, i2, j1, j2 in ops if tag != "equal"]
    return {"palavras": len(a), "erros": linha[-1], "wer": round(linha[-1] / max(1, len(a)), 3), "diferencas": trocas[:12]}


def casar(roteiro: str, reconhecidas: list[dict], duracao: float | None = None) -> list[dict]:
    """Dá a cada palavra do ROTEIRO um tempo, usando as reconhecidas; lacunas são interpoladas."""
    toks = [t for t in re.split(r"\s+", roteiro.strip()) if normalizar(t)]
    a = ["".join(normalizar(t)) for t in toks]
    b = ["".join(normalizar(w["w"])) for w in reconhecidas]
    tempos: list[tuple[float, float] | None] = [None] * len(toks)
    for i, j, n in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_matching_blocks():
        for k in range(n):
            w = reconhecidas[j + k]
            tempos[i + k] = (w["t"], w["t"] + w["d"])
    if not any(tempos):
        raise ValueError("o áudio não corresponde ao texto do roteiro (nenhuma palavra reconhecida em comum)")
    fim_total = duracao or max(w["t"] + w["d"] for w in reconhecidas)
    i = 0
    while i < len(toks):
        if tempos[i] is None:
            j = i
            while j < len(toks) and tempos[j] is None:
                j += 1
            ini = tempos[i - 1][1] if i else 0.0
            fim = tempos[j][0] if j < len(toks) else fim_total
            passo = max(0.05, (fim - ini) / (j - i))
            for k in range(i, j):
                tempos[k] = (ini + (k - i) * passo, ini + (k - i + 1) * passo)
            i = j
        else:
            i += 1
    return [{"t": round(s, 3), "d": round(max(0.05, e - s), 3), "w": t.strip(".,;:!?…\"'")} for t, (s, e) in zip(toks, tempos)]


def alinhar(wav: Path, texto: str, idioma: str = "pt") -> list[dict]:
    from .tts import duracao
    return casar(texto, transcrever(wav, idioma), duracao(wav))
