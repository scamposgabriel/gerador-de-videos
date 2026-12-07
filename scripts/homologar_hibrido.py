"""Render técnico de dez segundos em dois formatos, sem rede de voz.
Áudio de teste sintetizado não representa narração; não aprova conteúdo editorial.
"""
import asyncio
import json
import math
import subprocess
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.renderer import render
from engine.shared.config import producao, plataforma
from engine.shared.paths import RAIZ, ffmpeg, ffprobe

async def main():
    out = RAIZ / "homologacao-output"
    out.mkdir(exist_ok=True)
    prod = producao({"motor":"hibrido", "fps":60, "densidade":1, "preset":"ultrafast"})
    timeline = {"total":10, "cenas":[]}
    results = {}
    for name in ("reels", "youtube_longo"):
        p = plataforma(name)
        p["fps"] = 60
        work = out / name
        work.mkdir(exist_ok=True)
        silent = work / "imagem.mp4"
        final = out / (name + "-10s.mp4")
        info = await render.video(RAIZ/"engine/renderer/demo3d.html", timeline,p,prod,silent,work,faixas=1)
        subprocess.run([ffmpeg(),"-y","-v","error","-i",str(silent),"-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=10","-af","volume=0.08","-c:v","copy","-c:a","aac","-shortest",str(final)],check=True)
        raw = subprocess.check_output([ffprobe(),"-v","error","-show_streams","-show_format","-of","json",str(final)])
        report = json.loads(raw)
        v = next(s for s in report["streams"] if s["codec_type"]=="video")
        a = next(s for s in report["streams"] if s["codec_type"]=="audio")
        assert v["width"]==p["largura"] and v["height"]==p["altura"]
        assert v["avg_frame_rate"]=="60/1" and int(v["nb_frames"])==600
        assert abs(float(report["format"]["duration"])-10)<0.1 and a["codec_name"]=="aac"
        subprocess.run([ffmpeg(),"-v","error","-i",str(final),"-f","null","-"],check=True)
        results[name]={"render":info,"probe":report,"resultado":"formato e decodificacao aprovados; revisao visual pendente"}
        silent.unlink()
        (out/"relatorio.json").write_text(json.dumps(results,indent=2),encoding="utf-8")
if __name__=="__main__": asyncio.run(main())
