"""Folha de contato por FALAS do vídeo longo: py ferramentas/folha_linhas.py videos/meu-video 1,2,3,36-40 [--ponto 0.5] [--col 4] [--larg 480]
Grava uma foto no meio de cada fala (ou em --ponto da duração) com o motor e monta uma grade em saida/folha_linhas.png."""
import argparse, json, subprocess, sys
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("pasta"); ap.add_argument("linhas"); ap.add_argument("--ponto", type=float, default=0.5); ap.add_argument("--col", type=int, default=4); ap.add_argument("--larg", type=int, default=480)
a = ap.parse_args()
pasta = Path(a.pasta)
tl = json.loads((Path.home() / "AppData/Local/Temp/gerador_videos" / pasta.name / "linha_do_tempo.json").read_text(encoding="utf-8"))
ns = []
for parte in a.linhas.split(","):
    if "-" in parte:
        x, y = parte.split("-"); ns += list(range(int(x), int(y) + 1))
    else:
        ns.append(int(parte))
tempos = []
for n in ns:
    c = tl["cenas"][n - 1]; tempos.append(round(c["ini"] + c["dur"] * a.ponto, 2))
motor = Path(__file__).resolve().parent.parent / "motor" / "animar.py"
r = subprocess.run([sys.executable, str(motor), str(pasta), "--fotos", ",".join(str(t) for t in tempos)], capture_output=True, text=True)
print("\n".join(l for l in (r.stdout + r.stderr).splitlines() if "validação" in l or "rror" in l or "Traceback" in l)[:3000])
fotos = [pasta / "saida" / "fotos" / f"foto_{t:06.2f}.png" for t in tempos]
ok = [f for f in fotos if f.exists()]
if not ok:
    sys.exit("sem fotos")
lin = (len(ok) + a.col - 1) // a.col
cmd = ["ffmpeg", "-y", "-loglevel", "error"]
for f in ok:
    cmd += ["-i", str(f)]
filtros = ";".join(f"[{i}:v]scale={a.larg}:-1[s{i}]" for i in range(len(ok)))
ent = "".join(f"[s{i}]" for i in range(len(ok)))
layout = "|".join(f"{(i % a.col) * a.larg}_{(i // a.col) * int(a.larg * 9 / 16)}" for i in range(len(ok)))
cmd += ["-filter_complex", f"{filtros};{ent}xstack=inputs={len(ok)}:layout={layout}[o]", "-map", "[o]", str(pasta / "saida" / "folha_linhas.png")]
subprocess.run(cmd, check=True)
print("folha:", pasta / "saida" / "folha_linhas.png")
