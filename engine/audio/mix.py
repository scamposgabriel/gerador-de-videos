"""Mixagem final: narração + efeitos (+ música opcional, que abaixa sozinha sob a voz). Volume final em LUFS (padrão -14)."""
import subprocess
import wave
from pathlib import Path

import numpy as np

from ..shared.paths import ffmpeg

TAXA = 48000


def narracao(cenas: list[dict], audios: dict, duracao: float, arq: Path):
    """Põe cada fala no instante 'ini' da cena correspondente, numa faixa mono 48 kHz."""
    buf = np.zeros(int(duracao * TAXA) + TAXA, dtype=np.int16)
    for c in cenas:
        with wave.open(str(audios[c["id"]]["wav"])) as w:
            dados = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16)
        i = int(round(c["ini"] * TAXA))
        j = min(len(buf), i + len(dados))
        buf[i:j] = dados[: j - i]
    with wave.open(str(arq), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAXA)
        w.writeframes(buf[: int(duracao * TAXA)].tobytes())


def mixar(video: Path, voz: Path, efeitos: Path, saida: Path, musica: Path | None = None, lufs=-14.0, pico=-1.5,
          compressor_voz=True, duck_ratio=3, de=0.0, dur=None):
    trecho = ["-ss", f"{de:.3f}"] + (["-t", f"{dur:.3f}"] if dur else [])
    cmd = [ffmpeg(), "-y", "-loglevel", "error", "-i", str(video), *trecho, "-i", str(voz), *trecho, "-i", str(efeitos)]
    comp = ",acompressor=threshold=-22dB:ratio=3:attack=6:release=140:makeup=3" if compressor_voz else ""
    v = f"[1:a]aresample={TAXA}{comp},pan=stereo|c0=c0|c1=c0"
    norm = f"loudnorm=I={lufs}:TP={pico}:LRA=11"
    if musica:
        cmd += [*trecho, "-i", str(musica)]
        filtro = (f"{v},asplit=2[voz][sc];[3:a]aresample={TAXA}[m];[m][sc]sidechaincompress=threshold=0.015:ratio={duck_ratio}"
                  f":attack=20:release=450[duck];[voz][2:a][duck]amix=inputs=3:normalize=0:duration=first,{norm}[a]")
    else:
        filtro = f"{v}[voz];[voz][2:a]amix=inputs=2:normalize=0:duration=first,{norm}[a]"
    cmd += ["-filter_complex", filtro, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k",
            "-ar", str(TAXA), "-movflags", "+faststart", "-shortest", str(saida)]
    subprocess.run(cmd, check=True)
