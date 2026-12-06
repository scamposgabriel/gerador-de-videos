"""Narração. Interface de provedor de voz + provedor Edge TTS (biblioteca edge-tts).

ATENÇÃO: o edge-tts usa o serviço de leitura em voz alta do navegador Edge. Não é API oficial da Microsoft, não tem SLA nem
contrato de uso e pode parar sem aviso. Alternativa oficial planejada: Azure AI Speech (provedor "azure", ainda não implementado).

Cada fala vira <id>.wav (48 kHz, mono, 16 bits) + <id>.palavras.json (tempo de cada palavra, para legenda e sincronia).
A fala é gerada frase por frase e colada com um respiro fixo: a voz não "atropela" as frases (lição do motor anterior).
O resultado fica em cache: só gera de novo o que mudou (texto, voz, ritmo ou respiro).
"""
import asyncio
import hashlib
import json
import re
import subprocess
import wave
from pathlib import Path

import numpy as np

from ..shared.paths import ffmpeg

TAXA = 48000


class ProvedorVoz:
    nome = "base"

    def sintetizar(self, falas: list[dict], pasta: Path, refazer: bool = False) -> dict:
        """falas = [{id, narracao}] → {id: {"wav": Path, "palavras": [{t, d, w}], "dur": s}}"""
        raise NotImplementedError


def frases(texto: str) -> list[str]:
    return [f.strip() for f in re.split(r"(?<=[.!?])\s+", texto.strip()) if f.strip()]


def duracao(arq: Path) -> float:
    with wave.open(str(arq)) as w:
        return w.getnframes() / w.getframerate()


def _ler_pcm(arq_mp3: Path) -> np.ndarray:
    out = subprocess.run([ffmpeg(), "-v", "error", "-i", str(arq_mp3), "-f", "s16le", "-ac", "1", "-ar", str(TAXA), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(out, dtype=np.int16).astype(np.float32) / 32768.0


def _aparar(x: np.ndarray, limiar_db=-45.0, margem_s=0.04):
    """Tira silêncio do começo e do fim da frase; devolve (trecho, segundos cortados no começo)."""
    lim = 10 ** (limiar_db / 20)
    ativo = np.flatnonzero(np.abs(x) > lim)
    if not len(ativo):
        return x, 0.0
    m = int(margem_s * TAXA)
    a, b = max(0, ativo[0] - m), min(len(x), ativo[-1] + m)
    return x[a:b], a / TAXA


def _gravar_wav(arq: Path, x: np.ndarray):
    with wave.open(str(arq), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(TAXA)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


class EdgeTTS(ProvedorVoz):
    nome = "edge"

    def __init__(self, voz: str, ritmo: str = "+0%", respiro_ms: int = 280, tentativas: int = 3):
        self.voz, self.ritmo, self.respiro_ms, self.tentativas = voz, ritmo or "+0%", respiro_ms, tentativas

    def _chave(self, texto: str) -> str:
        return hashlib.sha256(f"{self.nome}|{self.voz}|{self.ritmo}|{self.respiro_ms}|{texto}".encode()).hexdigest()[:16]

    async def _frase(self, texto: str, mp3: Path) -> list[dict]:
        import edge_tts                                   # importado aqui: os outros módulos não dependem dele
        com = edge_tts.Communicate(texto, self.voz, rate=self.ritmo, boundary="WordBoundary")
        palavras = []
        with open(mp3, "wb") as f:
            async for ch in com.stream():
                if ch["type"] == "audio":
                    f.write(ch["data"])
                elif ch["type"] == "WordBoundary":
                    palavras.append({"t": ch["offset"] / 1e7, "d": ch["duration"] / 1e7, "w": ch["text"]})
        return palavras

    def _uma(self, fala: dict, pasta: Path) -> dict:
        partes, palavras, t = [], [], 0.0
        pausa = np.zeros(int(self.respiro_ms / 1000 * TAXA), dtype=np.float32)
        for i, fr in enumerate(frases(fala["narracao"])):
            mp3 = pasta / f"{fala['id']}_{i:02d}.mp3"
            for tentativa in range(self.tentativas):
                try:
                    pal = asyncio.run(self._frase(fr, mp3))
                    break
                except Exception as e:                      # rede instável: tenta de novo
                    if tentativa == self.tentativas - 1:
                        raise RuntimeError(f"Edge TTS falhou na fala {fala['id']}: {e}") from e
            x, corte = _aparar(_ler_pcm(mp3))
            mp3.unlink(missing_ok=True)
            if i:
                partes.append(pausa); t += len(pausa) / TAXA
            palavras += [{"t": round(t + p["t"] - corte, 3), "d": round(p["d"], 3), "w": p["w"]} for p in pal]
            partes.append(x); t += len(x) / TAXA
        wav = pasta / f"{fala['id']}.wav"
        _gravar_wav(wav, np.concatenate(partes))
        (pasta / f"{fala['id']}.palavras.json").write_text(json.dumps(palavras, ensure_ascii=False), encoding="utf-8")
        return {"wav": wav, "palavras": palavras, "dur": duracao(wav)}

    def sintetizar(self, falas, pasta, refazer=False):
        pasta.mkdir(parents=True, exist_ok=True)
        indice_arq = pasta / "indice.json"
        indice = json.loads(indice_arq.read_text(encoding="utf-8")) if indice_arq.exists() else {}
        out = {}
        for f in falas:
            chave = self._chave(f["narracao"])
            wav, pj = pasta / f"{f['id']}.wav", pasta / f"{f['id']}.palavras.json"
            if not refazer and indice.get(f["id"]) == chave and wav.exists() and pj.exists():
                out[f["id"]] = {"wav": wav, "palavras": json.loads(pj.read_text(encoding="utf-8")), "dur": duracao(wav)}
                continue
            out[f["id"]] = self._uma(f, pasta)
            indice[f["id"]] = chave
            print(f"  voz: fala {f['id']} ok ({out[f['id']]['dur']:.1f} s)", flush=True)
        indice_arq.write_text(json.dumps(indice, indent=1), encoding="utf-8")
        return out


class AzureTTS(ProvedorVoz):
    """Provedor oficial planejado (Azure AI Speech: tem cota gratuita, vozes pt-BR, eventos de palavra e visemas).
    Não implementado nesta versão: precisa de conta e chave em ~/.secrets (nunca no repositório)."""
    nome = "azure"

    def sintetizar(self, falas, pasta, refazer=False):
        raise NotImplementedError("provedor 'azure' ainda não implementado — use 'edge' ou implemente aqui (ver docs/DECISOES.md)")


def provedor(cfg_voz: dict) -> ProvedorVoz:
    p = cfg_voz.get("provedor", "edge")
    if p == "edge":
        return EdgeTTS(cfg_voz["nome"], cfg_voz.get("ritmo", "+0%"), int(cfg_voz.get("respiro_ms", 280)))
    if p == "azure":
        return AzureTTS()
    raise ValueError(f"provedor de voz desconhecido: {p}")
