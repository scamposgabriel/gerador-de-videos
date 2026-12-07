"""Mixagem por faixas: voz (dominante), efeitos, ambiência e música opcional.

Cadeia: voz → corte de graves, presença e compressão; efeitos/ambiência/música → ganho por faixa e *ducking* (abaixam
sozinhos quando há voz); soma → loudnorm em duas passagens (volume integrado) → limitador de pico → fades.
Também grava os "stems" (voz tratada e fundo) para o QA medir quanto a voz fica acima do resto.
"""
import json
import re
import subprocess
from pathlib import Path

from ..shared.paths import ffmpeg

TAXA = 48000
VOZ = ("highpass=f=75,equalizer=f=250:t=q:w=1.0:g=-1.5,equalizer=f=3400:t=q:w=1.1:g=2.0,"
       "acompressor=threshold=-20dB:ratio=3:attack=6:release=150:makeup=2")


def _run(args: list[str]) -> str:
    r = subprocess.run([ffmpeg(), "-hide_banner", "-nostats", "-y", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        raise RuntimeError("ffmpeg (mixagem): " + r.stderr.strip()[-600:])
    return r.stderr


def mixar(voz: Path, saida_wav: Path, duracao: float, *, efeitos: Path | None = None, ambiencia: Path | None = None,
          musica: Path | None = None, ganhos: dict | None = None, lufs=-14.0, pico=-1.5, fade_out_s=0.12) -> dict:
    """Gera o WAV final estéreo de `duracao` segundos. Devolve medidas e os caminhos dos stems."""
    g = {"voz": 0.0, "efeitos": -4.0, "ambiencia": -13.0, "musica": -16.0, **(ganhos or {})}
    stem_voz = saida_wav.with_name(saida_wav.stem + "_voz.wav")
    stem_fundo = saida_wav.with_name(saida_wav.stem + "_fundo.wav")
    _run(["-i", str(voz), "-af", f"aresample={TAXA},{VOZ},volume={g['voz']}dB,apad,atrim=0:{duracao:.4f},pan=stereo|c0=c0|c1=c0",
          "-ar", str(TAXA), str(stem_voz)])
    fundos = [(n, p) for n, p in (("efeitos", efeitos), ("ambiencia", ambiencia), ("musica", musica)) if p]
    if fundos:
        args, filtro = ["-i", str(stem_voz)], []
        for i, (nome, p) in enumerate(fundos, 1):
            args += ["-i", str(p)]
            filtro.append(f"[{i}:a]aresample={TAXA},aformat=channel_layouts=stereo,volume={g[nome]}dB,apad,atrim=0:{duracao:.4f}[f{i}]")
        junta = "".join(f"[f{i}]" for i in range(1, len(fundos) + 1))
        filtro.append(f"{junta}amix=inputs={len(fundos)}:normalize=0:duration=longest[bg]" if len(fundos) > 1 else "[f1]anull[bg]")
        filtro.append("[bg][0:a]sidechaincompress=threshold=0.02:ratio=4:attack=15:release=300[duck]")
        _run([*args, "-filter_complex", ";".join(filtro), "-map", "[duck]", "-ar", str(TAXA), "-t", f"{duracao:.4f}", str(stem_fundo)])
        entradas = ["-i", str(stem_voz), "-i", str(stem_fundo)]
        soma = "[0:a][1:a]amix=inputs=2:normalize=0:duration=first[s]"
    else:
        stem_fundo = None
        entradas, soma = ["-i", str(stem_voz)], "[0:a]anull[s]"
    medida = _run([*entradas, "-filter_complex", f"{soma};[s]loudnorm=I={lufs}:TP={pico}:LRA=11:print_format=json[o]", "-map", "[o]", "-f", "null", "-"])
    m = json.loads(re.findall(r"\{[^{}]*\"input_i\"[^{}]*\}", medida, re.S)[-1])
    limite = 10 ** (pico / 20)
    fade = f",afade=t=out:st={max(0, duracao - fade_out_s):.4f}:d={fade_out_s}" if fade_out_s else ""
    # ganho linear até o alvo + limitador: mantém a dinâmica (sem "bombear" como o loudnorm dinâmico)
    ganho = lufs - float(m["input_i"])
    final = f"{soma};[s]volume={ganho:.2f}dB,alimiter=limit={limite:.4f}:attack=3:release=60:level=disabled,afade=t=in:d=0.02{fade}[o]"
    _run([*entradas, "-filter_complex", final, "-map", "[o]", "-ar", str(TAXA), "-c:a", "pcm_s16le", "-t", f"{duracao:.4f}", str(saida_wav)])
    return {"ganho_aplicado_db": round(ganho, 2), "entrada_lufs": float(m["input_i"]), "stem_voz": stem_voz, "stem_fundo": stem_fundo}


def juntar(video: Path, audio: Path, saida: Path, duracao: float):
    """A duração é a da imagem (quadros / fps): o áudio é completado com silêncio, nunca se corta um quadro."""
    _run(["-i", str(video), "-i", str(audio), "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", "apad", "-c:a", "aac",
          "-b:a", "192k", "-ar", str(TAXA), "-movflags", "+faststart", "-t", f"{duracao:.6f}", str(saida)])
