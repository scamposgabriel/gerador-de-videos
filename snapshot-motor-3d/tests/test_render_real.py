"""Testes de integração com RENDER REAL: Playwright + Microsoft Edge + GPU + FFmpeg. Nada é simulado.

Pulam sozinhos (com o motivo) se faltar Edge, FFmpeg ou o pacote playwright; para pular de propósito: GV_PULAR_RENDER=1.
Cada teste copia o exemplo para uma pasta temporária e roda o motor de verdade (cerca de 4 a 6 minutos no total em RTX 2060).

Rodar:  py -m unittest tests.test_render_real -v      (de dentro de snapshot-motor-3d/)
"""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
MOTOR = RAIZ / "motor"
EXEMPLO = RAIZ / "exemplos" / "exemplo-generico"


def _motivo_para_pular():
    if os.environ.get("GV_PULAR_RENDER") == "1":
        return "GV_PULAR_RENDER=1"
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        return "ffmpeg/ffprobe fora do PATH"
    try:
        import playwright  # noqa: F401
    except ImportError:
        return "pacote playwright não instalado"
    edge = [Path(os.environ.get(v, "")) / r"Microsoft\Edge\Application\msedge.exe" for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    if not any(p.exists() for p in edge):
        return "Microsoft Edge não encontrado"
    return None


PULAR = _motivo_para_pular()


def rodar(*args, esperado=0):
    r = subprocess.run([sys.executable, *map(str, args)], cwd=RAIZ, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if esperado is not None and r.returncode != esperado:
        raise AssertionError(f"{args} saiu com {r.returncode}\n--- stdout\n{r.stdout[-3000:]}\n--- stderr\n{r.stderr[-3000:]}")
    return r


def sonda(arq):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", str(arq)], capture_output=True, text=True, check=True).stdout)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    a = [s for s in j["streams"] if s["codec_type"] == "audio"]
    return dict(larg=int(v["width"]), alt=int(v["height"]), fps=eval(v["avg_frame_rate"]), dur=float(j["format"]["duration"]), audio=bool(a), cod=v["codec_name"])


def _pixels(png):
    import numpy as np
    cru = subprocess.run(["ffmpeg", "-v", "error", "-i", str(png), "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(cru, np.uint8).astype(np.int16)


@unittest.skipIf(PULAR, f"render real pulado: {PULAR}")
class RenderReal(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = Path(tempfile.mkdtemp(prefix="gv_snapshot_test_"))
        cls.tag = uuid.uuid4().hex[:8]

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.base, ignore_errors=True)
        trab = Path.home() / "AppData" / "Local" / "Temp" / "gerador_videos"      # áreas de trabalho que o motor criou para este teste
        for d in trab.glob(f"*-{cls.tag}"):
            shutil.rmtree(d, ignore_errors=True)

    def pasta(self, nome, ajustar=None):
        destino = self.base / f"{nome}-{self.tag}"
        shutil.copytree(EXEMPLO, destino, ignore=shutil.ignore_patterns("saida", "falas"))
        if ajustar:
            r = destino / "roteiro.py"; r.write_text(ajustar(r.read_text(encoding="utf-8")), encoding="utf-8")
        return destino

    # ------------------------------------------------------------------ fotos e determinismo
    def test_01_fotos_vertical_e_determinismo(self):
        p = self.pasta("fotos")
        rodar("motor/animar.py", p, "--fotos", "0.5,4")
        f1 = sorted((p / "saida" / "fotos").glob("*.png")); self.assertEqual(len(f1), 2)
        h1 = [hashlib.sha256(f.read_bytes()).hexdigest() for f in f1]
        for f in f1:
            self.assertGreater(f.stat().st_size, 100_000)
            self.assertEqual(f.read_bytes()[:8], b"\x89PNG\r\n\x1a\n")
        import numpy as np
        copia = self.base / "fotos_1"; shutil.copytree(p / "saida" / "fotos", copia)
        rodar("motor/animar.py", p, "--fotos", "0.5,4")           # segunda execução, mesma máquina
        for antes, depois in zip(sorted(copia.glob("*.png")), sorted((p / "saida" / "fotos").glob("*.png"))):
            a, b = _pixels(antes), _pixels(depois)
            d = np.abs(a - b)
            # MEDIDO (7/12/2026, RTX 2060): os bytes do PNG variam entre execuções (hashes diferentes), mas só em 0 a 3 valores de cor de
            # 6,2 milhões, por no máximo 1/255. Ou seja: determinismo VISUAL, não de bytes. O teste fixa essa tolerância.
            self.assertLessEqual(int(d.max()), 2, f"{depois.name}: diferença de pixel grande entre execuções")
            self.assertLess(float((d > 0).mean()), 1e-4, f"{depois.name}: muitos pixels diferentes entre execuções")

    # ------------------------------------------------------------------ vídeo inteiro vertical + QA + retenção
    def test_02_video_vertical_completo(self):
        p = self.pasta("vertical")
        r = rodar("motor/animar.py", p)
        self.assertIn("APROVADO", r.stdout)
        mp4 = p / "saida" / "exemplo-generico.mp4"; s = sonda(mp4)
        self.assertEqual((s["larg"], s["alt"]), (1080, 1920)); self.assertEqual(s["cod"], "h264"); self.assertTrue(s["audio"])
        self.assertAlmostEqual(s["fps"], 30, delta=0.01); self.assertGreater(s["dur"], 10)
        rel = json.loads((p / "saida" / "controle_de_qualidade.json").read_text(encoding="utf-8"))
        self.assertEqual(rel["quadros_repetidos_pct"], 0.0)
        # qa3d: os critérios técnicos e de cena precisam passar; os de RITMO/RETENÇÃO são de Shorts e o exemplo é uma demo lenta,
        # então ele é REPROVADO neles de propósito (relatado em docs/LIMITACOES_CONHECIDAS.md). Aqui se garante que o QA roda e mede.
        q = rodar("motor/qa3d.py", p, esperado=None)
        for linha in q.stdout.splitlines():
            if "(técnico)" in linha or "(cena)" in linha or "(imagem) exposição" in linha:
                self.assertIn("[ok]", linha, linha)
        self.assertRegex(q.stdout, r"NOTA \d+/100")
        rt = rodar("motor/retencao.py", p, esperado=None)
        self.assertRegex(rt.stdout, r"NOTA \d+/100")

    # ------------------------------------------------------------------ horizontal
    def test_03_horizontal(self):
        p = self.pasta("horizontal", lambda t: t.replace("tela=(1080, 1920)", "tela=(1920, 1080)").replace("exemplo-generico.mp4", "exemplo-horizontal.mp4"))
        rodar("motor/animar.py", p, "--ate", "3")                   # trecho de teste (grava saida/teste.mp4)
        s = sonda(p / "saida" / "teste.mp4")
        self.assertEqual((s["larg"], s["alt"]), (1920, 1080)); self.assertTrue(s["audio"]); self.assertAlmostEqual(s["dur"], 3, delta=0.2)

    # ------------------------------------------------------------------ partes + montagem
    def test_04_partes_e_montagem(self):
        p = self.pasta("partes")
        rodar("motor/animar.py", p, "--parte", "1/2")
        rodar("motor/animar.py", p, "--parte", "2/2")
        r = rodar("motor/animar.py", p, "--montar", "2")
        mp4 = p / "saida" / "exemplo-generico.mp4"; self.assertTrue(mp4.exists(), r.stdout[-1500:])
        s = sonda(mp4); self.assertEqual((s["larg"], s["alt"]), (1080, 1920)); self.assertTrue(s["audio"]); self.assertGreater(s["dur"], 10)

    # ------------------------------------------------------------------ reconhecimento de voz (modelo não vem no repositório)
    def test_05_qa_audio_com_modelo_local(self):
        modelo_ok = any((MOTOR / "vendor" / m / "model.bin").exists() for m in ("whisper-small", "whisper-small.en"))
        if not modelo_ok:
            self.skipTest("BLOQUEADO: modelo faster-whisper não incluído no snapshot (ver docs/DEPENDENCIAS_E_LICENCAS.md)")
        p = self.pasta("audio"); rodar("motor/animar.py", p)
        r = rodar("motor/qa_audio.py", p, esperado=None)
        self.assertRegex(r.stdout, r"(?i)aprovad|reprovad|nota")


if __name__ == "__main__":
    unittest.main()
