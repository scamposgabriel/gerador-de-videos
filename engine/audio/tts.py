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
import os
import re
import subprocess
import sys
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


class Arquivo(ProvedorVoz):
    """Narração gravada fora do motor. No roteiro: voz: {provedor: arquivo} e, em cada cena, `audio: assets/voz/01.wav`.

    O tempo das palavras vem de `<audio>.palavras.json` (se existir) ou do reconhecimento de fala local (faster-whisper,
    extra opcional `asr`), alinhado ao texto do roteiro.
    """
    nome = "arquivo"

    def __init__(self, idioma: str = "pt"):
        self.idioma = idioma

    def sintetizar(self, falas, pasta, refazer=False):
        pasta.mkdir(parents=True, exist_ok=True)
        base = pasta.parent.parent
        out = {}
        for f in falas:
            if not f.get("audio"):
                raise ValueError(f"cena {f['id']}: voz 'arquivo' exige o campo 'audio' no roteiro")
            origem = (base / f["audio"]).resolve()
            if not origem.is_file():
                raise FileNotFoundError(f"áudio da cena {f['id']} não encontrado: {f['audio']}")
            chave = hashlib.sha256(origem.read_bytes() + f["narracao"].encode()).hexdigest()[:16]
            wav, pj = pasta / f"{f['id']}.wav", pasta / f"{f['id']}.palavras.json"
            marca = pasta / f"{f['id']}.chave"
            if refazer or not (wav.exists() and pj.exists() and marca.exists() and marca.read_text() == chave):
                _gravar_wav(wav, _ler_pcm(origem))
                lateral = origem.with_suffix(".palavras.json")
                if lateral.is_file():
                    palavras = json.loads(lateral.read_text(encoding="utf-8"))
                else:
                    from .asr import alinhar
                    palavras = alinhar(wav, f["narracao"], self.idioma)
                pj.write_text(json.dumps(palavras, ensure_ascii=False), encoding="utf-8")
                marca.write_text(chave)
            out[f["id"]] = {"wav": wav, "palavras": json.loads(pj.read_text(encoding="utf-8")), "dur": duracao(wav)}
        return out


class PiperTTS(ProvedorVoz):
    """Voz neural LOCAL (extra opcional `piper`; piper-tts é GPL-3.0 e roda como processo separado).
    No roteiro: voz: {provedor: piper, nome: pt_BR-faber-medium}. O modelo .onnx fica em VIDEO_VOZES (fora do Git).
    O Piper não informa o tempo das palavras: ele é obtido por reconhecimento de fala local (extra `asr`)."""
    nome = "piper"

    def __init__(self, voz: str, ritmo: str = "+0%", respiro_ms: int = 220, idioma: str = "pt"):
        self.voz, self.respiro_ms, self.idioma = voz, respiro_ms, idioma
        self.escala = 1.0 / (1.0 + float(str(ritmo or "0").replace("%", "")) / 100)

    def sintetizar(self, falas, pasta, refazer=False):
        pasta.mkdir(parents=True, exist_ok=True)
        modelos = Path(os.environ.get("VIDEO_VOZES") or Path.home() / ".cache" / "gerador-videos" / "vozes")
        modelo = modelos / f"{self.voz}.onnx"
        if not modelo.is_file():
            raise FileNotFoundError(f"modelo Piper ausente: {modelo} — baixe com: python -m piper.download_voices {self.voz} --data-dir {modelos}")
        out = {}
        for f in falas:
            chave = hashlib.sha256(f"piper|{self.voz}|{self.escala}|{self.respiro_ms}|{f['narracao']}".encode()).hexdigest()[:16]
            wav, pj, marca = pasta / f"{f['id']}.wav", pasta / f"{f['id']}.palavras.json", pasta / f"{f['id']}.chave"
            if refazer or not (wav.exists() and pj.exists() and marca.exists() and marca.read_text() == chave):
                partes = []
                for i, frase in enumerate(frases(f["narracao"])):
                    tmp = pasta / f"{f['id']}_{i:02d}.piper.wav"
                    subprocess.run([sys.executable, "-m", "piper", "-m", str(modelo), "-f", str(tmp), "--length-scale", f"{self.escala:.3f}"],
                                   input=frase, text=True, check=True, capture_output=True)
                    x, _ = _aparar(_ler_pcm(tmp))
                    tmp.unlink(missing_ok=True)
                    if i:
                        partes.append(np.zeros(int(self.respiro_ms / 1000 * TAXA), dtype=np.float32))
                    partes.append(x)
                _gravar_wav(wav, np.concatenate(partes))
                from .asr import alinhar
                pj.write_text(json.dumps(alinhar(wav, f["narracao"], self.idioma), ensure_ascii=False), encoding="utf-8")
                marca.write_text(chave)
            out[f["id"]] = {"wav": wav, "palavras": json.loads(pj.read_text(encoding="utf-8")), "dur": duracao(wav)}
        return out


def palavras_estimadas(texto: str, dur: float) -> list[dict]:
    """Sem o tempo de cada palavra (voz do Windows): reparte a duração pelo tamanho das palavras. É ESTIMATIVA."""
    ws = [w for w in texto.split() if w.strip(".,!?;:…\"'—-")]
    total = sum(len(w) + 2 for w in ws) or 1
    t, out = 0.0, []
    for w in ws:
        d = dur * (len(w) + 2) / total
        out.append({"t": round(t, 3), "d": round(d, 3), "w": w.strip(".,!?;:…\"'")})
        t += d
    return out


class WindowsTTS(ProvedorVoz):
    """Voz que já vem no Windows: offline e sem chave, mas robótica (boa para rascunho e teste).
    No roteiro: voz: {provedor: windows, nome: Maria}. O tempo das palavras é ESTIMADO e fica marcado no manifesto."""
    nome = "windows"

    def __init__(self, voz: str = "", ritmo: str = "+0%", idioma: str = "pt"):
        self.voz = voz or ""
        self.idioma = "pt-BR" if idioma in ("", "pt", None) else idioma
        self.taxa = 1.0 + float(str(ritmo or "0").replace("%", "")) / 100

    def sintetizar(self, falas, pasta, refazer=False):
        pasta.mkdir(parents=True, exist_ok=True)
        chaves = {f["id"]: hashlib.sha256(f"windows|{self.voz}|{self.idioma}|{self.taxa}|{f['narracao']}".encode()).hexdigest()[:16] for f in falas}
        arqs = lambda i: (pasta / f"{i}.wav", pasta / f"{i}.palavras.json", pasta / f"{i}.chave")
        faltam = [f for f in falas if refazer or not (all(a.exists() for a in arqs(f["id"])) and arqs(f["id"])[2].read_text() == chaves[f["id"]])]
        if faltam:
            if os.name != "nt":
                raise RuntimeError("o provedor de voz 'windows' só funciona no Windows (use edge, piper ou arquivo)")
            entrada, bruto = pasta / "_windows.json", pasta / "_windows"
            entrada.write_text(json.dumps([{"id": f["id"], "texto": f["narracao"]} for f in faltam], ensure_ascii=False), encoding="utf-8")
            r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(Path(__file__).with_name("tts_windows.ps1")),
                                "-Entrada", str(entrada), "-Pasta", str(bruto), "-Voz", self.voz, "-Idioma", self.idioma, "-Taxa", f"{self.taxa:.2f}"],
                               capture_output=True, text=True, errors="replace")
            if r.returncode:
                raise RuntimeError("voz do Windows falhou: " + (r.stderr or r.stdout).strip()[-400:])
            # o índice do Edge não pode continuar apontando para um WAV que outra voz sobrescreveu
            indice_arq = pasta / "indice.json"
            indice = json.loads(indice_arq.read_text(encoding="utf-8")) if indice_arq.exists() else {}
            for f in faltam:
                wav, pj, marca = arqs(f["id"])
                x, _ = _aparar(_ler_pcm(bruto / f"{f['id']}.wav"))
                _gravar_wav(wav, x)
                (bruto / f"{f['id']}.wav").unlink(missing_ok=True)
                pj.write_text(json.dumps(palavras_estimadas(f["narracao"], len(x) / TAXA), ensure_ascii=False), encoding="utf-8")
                marca.write_text(chaves[f["id"]])
                indice.pop(f["id"], None)
            if indice_arq.exists():
                indice_arq.write_text(json.dumps(indice, indent=1), encoding="utf-8")
            entrada.unlink(missing_ok=True)
            if bruto.is_dir() and not any(bruto.iterdir()):
                bruto.rmdir()
        out = {}
        for f in falas:
            wav, pj, _ = arqs(f["id"])
            out[f["id"]] = {"wav": wav, "palavras": json.loads(pj.read_text(encoding="utf-8")), "dur": duracao(wav), "tempos_estimados": True}
        return out


def sintetizar_cenas(cfg_voz: dict, cenas: list[dict], pasta: Path, refazer: bool = False) -> dict:
    """Narração de um roteiro. Cada cena pode ter `voz` própria, que completa ou substitui a voz do episódio."""
    lotes: dict[str, tuple[dict, list[dict]]] = {}
    for c in cenas:
        cfg = {**cfg_voz, **(c.get("voz") or {})}
        chave = json.dumps(cfg, sort_keys=True, ensure_ascii=False)
        lotes.setdefault(chave, (cfg, []))[1].append(
            {"id": c["id"], "narracao": aplicar_pronuncia(c["narracao"], cfg.get("pronuncia")), "audio": c.get("audio")})
    out = {}
    for cfg, falas in lotes.values():
        out.update(provedor(cfg).sintetizar(falas, pasta, refazer))
    return out


def aplicar_pronuncia(texto: str, tabela: dict | None) -> str:
    """Troca grafias só na FALA enviada à voz (a legenda mantém o texto original). Ex.: {"NASA": "nasa"}."""
    for de, para in (tabela or {}).items():
        texto = re.sub(rf"(?<!\w){re.escape(de)}(?!\w)", para, texto)
    return texto


def provedor(cfg_voz: dict) -> ProvedorVoz:
    p = cfg_voz.get("provedor", "edge")
    if p == "edge":
        return EdgeTTS(cfg_voz["nome"], cfg_voz.get("ritmo", "+0%"), int(cfg_voz.get("respiro_ms", 280)))
    if p == "windows":
        return WindowsTTS(cfg_voz.get("nome", ""), cfg_voz.get("ritmo", "+0%"), cfg_voz.get("idioma", "pt"))
    if p == "arquivo":
        return Arquivo(cfg_voz.get("idioma", "pt"))
    if p == "piper":
        return PiperTTS(cfg_voz["nome"], cfg_voz.get("ritmo", "+0%"), int(cfg_voz.get("respiro_ms", 220)), cfg_voz.get("idioma", "pt"))
    if p == "azure":
        return AzureTTS()
    raise ValueError(f"provedor de voz desconhecido: {p}")
