"""Controle de qualidade técnico do MP4: o que a máquina consegue medir. NÃO aprova narrativa, naturalidade da voz nem ciência.

Problema = reprova. Aviso = alguém precisa olhar. Pausa intencional (declarada no storyboard) vira aviso, não problema.
"""
import json
import re
import subprocess
from pathlib import Path

import numpy as np

from ..shared.paths import ffmpeg, ffprobe


def _ff(args) -> str:
    return subprocess.run([ffmpeg(), "-hide_banner", "-nostats", *args], capture_output=True, text=True, encoding="utf-8", errors="replace").stderr


def _probe(v: str) -> dict:
    out = subprocess.run([ffprobe(), "-v", "error", "-show_entries",
                          "format=duration,size:stream=codec_type,codec_name,profile,width,height,r_frame_rate,avg_frame_rate,pix_fmt,"
                          "sample_rate,channels,nb_frames,duration,start_time", "-of", "json", v], capture_output=True, text=True).stdout
    return json.loads(out or "{}")


def _fps(s: str) -> float:
    a, b = (int(x) for x in s.split("/"))
    return a / b if b else 0.0


def _dentro(a, b, janelas):
    return any(x <= a + 0.05 and b <= y + 0.05 for x, y in janelas)


def verificar(video: Path, plat: dict, limites: dict, pausas: list[tuple[float, float]] = ()) -> dict:
    v = str(video)
    rel = {"arquivo": Path(v).name, "problemas": [], "avisos": [], "medidas": {}}
    pr = _probe(v)
    vid = next((s for s in pr.get("streams", []) if s["codec_type"] == "video"), None)
    aud = next((s for s in pr.get("streams", []) if s["codec_type"] == "audio"), None)
    M = rel["medidas"]
    if not vid:
        rel["problemas"].append("arquivo sem vídeo (ou corrompido)")
        return rel
    M["duracao_s"] = round(float(pr["format"]["duration"]), 3)
    M["tamanho_mb"] = round(int(pr["format"]["size"]) / 1e6, 1)
    M["video"] = {"codec": vid["codec_name"], "perfil": vid.get("profile"), "largura": vid["width"], "altura": vid["height"],
                  "fps_nominal": round(_fps(vid["r_frame_rate"]), 3), "fps_medio": round(_fps(vid["avg_frame_rate"]), 3),
                  "pix_fmt": vid.get("pix_fmt"), "quadros": int(vid.get("nb_frames", 0) or 0)}
    M["audio"] = {"codec": aud["codec_name"], "taxa": int(aud["sample_rate"]), "canais": aud["channels"]} if aud else None
    # formato
    if (vid["width"], vid["height"]) != (plat["largura"], plat["altura"]):
        rel["problemas"].append(f'resolução {vid["width"]}x{vid["height"]} (esperado {plat["largura"]}x{plat["altura"]})')
    if vid["codec_name"] != "h264" or vid.get("pix_fmt") != "yuv420p":
        rel["problemas"].append(f'vídeo {vid["codec_name"]}/{vid.get("pix_fmt")} (esperado h264/yuv420p)')
    if not aud:
        rel["problemas"].append("sem áudio")
    elif aud["codec_name"] != "aac":
        rel["problemas"].append(f'áudio {aud["codec_name"]} (esperado aac)')
    # FPS constante: nominal = médio = alvo, e nº de quadros = duração × fps (± 1)
    fps = plat["fps"]
    if abs(M["video"]["fps_nominal"] - fps) > 0.01 or abs(M["video"]["fps_medio"] - fps) > 0.01:
        rel["problemas"].append(f'FPS nominal {M["video"]["fps_nominal"]} / médio {M["video"]["fps_medio"]} (esperado {fps} constante)')
    esperado = round(float(vid.get("duration", M["duracao_s"])) * fps)
    if M["video"]["quadros"] and abs(M["video"]["quadros"] - esperado) > 1:
        rel["problemas"].append(f'{M["video"]["quadros"]} quadros para {vid.get("duration")} s (esperado {esperado}): FPS variável')
    # integridade
    erros = _ff(["-v", "error", "-i", v, "-f", "null", "-"]).strip()
    if erros:
        rel["problemas"].append("erros ao decodificar: " + erros.splitlines()[0][:160])
    # sincronia: início e duração das faixas
    if aud:
        dv, da = float(vid.get("duration", 0)), float(aud.get("duration", 0))
        iv, ia = float(vid.get("start_time", 0)), float(aud.get("start_time", 0))
        M["sincronia"] = {"dif_inicio_ms": round(abs(iv - ia) * 1000, 1), "dif_duracao_ms": round(abs(dv - da) * 1000, 1)}
        if abs(iv - ia) > 0.02:
            rel["problemas"].append(f"áudio e vídeo começam em tempos diferentes ({M['sincronia']['dif_inicio_ms']} ms)")
        if abs(dv - da) > limites.get("dif_duracao_max_s", 0.1):
            rel["problemas"].append(f"durações de áudio e vídeo diferem {M['sincronia']['dif_duracao_ms']} ms")
    # congelamentos
    lim = limites.get("congelado_s", 1.0)
    out = _ff(["-i", v, "-vf", f"freezedetect=n=-50dB:d={lim}", "-map", "0:v", "-f", "null", "-"])
    ini = [float(x) for x in re.findall(r"freeze_start: ([\d.]+)", out)]
    fim = [float(x) for x in re.findall(r"freeze_end: ([\d.]+)", out)]
    M["congelamentos"] = []
    for i, a in enumerate(ini):
        b = fim[i] if i < len(fim) else M["duracao_s"]
        intenc = _dentro(a, b, pausas)
        M["congelamentos"].append({"de": round(a, 2), "ate": round(b, 2), "intencional": intenc})
        (rel["avisos"] if intenc else rel["problemas"]).append(f"imagem parada de {a:.2f} a {b:.2f} s" + (" (pausa intencional)" if intenc else ""))
    # quadros repetidos
    out = _ff(["-i", v, "-vf", "mpdecimate=hi=200:lo=64:frac=0.33,showinfo", "-map", "0:v", "-f", "null", "-"])
    mantidos = len(re.findall(r"\] n:\s*\d+", out))
    total = M["video"]["quadros"] or round(M["duracao_s"] * fps)
    M["quadros_repetidos_pct"] = round(100 * max(0, total - mantidos) / total, 1) if total else None
    if M["quadros_repetidos_pct"] and M["quadros_repetidos_pct"] > limites.get("repetidos_pct_max", 25):
        rel["avisos"].append(f'{M["quadros_repetidos_pct"]}% de quadros quase iguais ao anterior')
    # tela preta
    out = _ff(["-i", v, "-vf", "blackdetect=d=0.3:pix_th=0.06", "-map", "0:v", "-f", "null", "-"])
    M["telas_pretas"] = [[float(a), float(b)] for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", out)]
    for a, b in M["telas_pretas"]:
        rel["problemas"].append(f"tela preta de {a:.2f} a {b:.2f} s")
    if aud:
        # silêncios longos
        ls = limites.get("silencio_s", 1.2)
        out = _ff(["-i", v, "-af", f"silencedetect=n={limites.get('silencio_db', -40)}dB:d={ls}", "-f", "null", "-"])
        si = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", out)]
        sf = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", out)]
        M["silencios"] = []
        for i, a in enumerate(si):
            b = sf[i] if i < len(sf) else M["duracao_s"]
            intenc = _dentro(max(0, a), b, pausas)
            M["silencios"].append({"de": round(max(0, a), 2), "ate": round(b, 2), "intencional": intenc})
            (rel["avisos"] if intenc else rel["problemas"]).append(f"silêncio de {max(0, a):.2f} a {b:.2f} s" + (" (pausa intencional)" if intenc else ""))
        # volume integrado e pico
        out = _ff(["-i", v, "-af", "ebur128=peak=true", "-f", "null", "-"])
        m = re.findall(r"I:\s+(-?[\d.]+) LUFS", out); p = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", out)
        if m:
            M["volume_lufs"] = float(m[-1])
            alvo = limites.get("lufs_alvo", -14)
            if abs(M["volume_lufs"] - alvo) > limites.get("lufs_tolerancia", 1.5):
                rel["avisos"].append(f'volume {M["volume_lufs"]} LUFS (alvo {alvo})')
        if p:
            M["pico_dbfs"] = float(p[-1])
            if M["pico_dbfs"] > limites.get("pico_max_dbfs", -0.5):
                rel["problemas"].append(f'pico de áudio {M["pico_dbfs"]} dBFS (pode distorcer)')
    rel["resultado"] = "APROVADO" if not rel["problemas"] else "REPROVADO"
    return rel


def sincronia_marcadores(video: Path, fps: int, n_marcas: int) -> dict:
    """Teste forte de sincronia (POC): a página pisca a tela inteira de branco num quadro e a faixa de áudio tem um bipe no
    mesmo instante. Mede o início de cada bipe no áudio e o quadro de cada clarão no vídeo e compara."""
    pcm = subprocess.run([ffmpeg(), "-v", "error", "-i", str(video), "-f", "s16le", "-ac", "1", "-ar", "48000", "-"],
                         capture_output=True, check=True).stdout
    x = np.abs(np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768)
    jan = 48                                           # 1 ms
    env = x[: len(x) // jan * jan].reshape(-1, jan).max(axis=1)
    lim = 0.2 * env.max()
    bipes, i = [], 0
    while i < len(env):
        if env[i] > lim:
            bipes.append(i / 1000.0); i += 300           # pula 300 ms (o resto do bipe)
        else:
            i += 1
    gray = subprocess.run([ffmpeg(), "-v", "error", "-i", str(video), "-vf", "scale=32:56", "-f", "rawvideo", "-pix_fmt", "gray", "-"],
                          capture_output=True, check=True).stdout
    q = np.frombuffer(gray, dtype=np.uint8).reshape(-1, 32 * 56).mean(axis=1)
    clarões = [k / fps for k in np.flatnonzero(q > 235)]
    clarões = [c for j, c in enumerate(clarões) if j == 0 or c - clarões[j - 1] > 0.2]
    pares = [(b, c, round((b - c) * 1000, 1)) for b, c in zip(bipes, clarões)]
    pior = max((abs(p[2]) for p in pares), default=None)
    ok = len(pares) == n_marcas and pior is not None and pior <= 1000 / fps + 5
    return {"bipes_s": [round(b, 3) for b in bipes], "claroes_s": [round(c, 3) for c in clarões],
            "desvios_ms": [p[2] for p in pares], "pior_desvio_ms": pior, "tolerancia_ms": round(1000 / fps + 5, 1), "ok": bool(ok)}
