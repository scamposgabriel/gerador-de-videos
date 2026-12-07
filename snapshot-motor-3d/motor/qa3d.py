# Aprovação técnica e visual — nota de 0 a 100. Renderizar sem erro NÃO aprova o vídeo.
#   py motor/qa3d.py videos/<pasta>              vídeo do roteiro, com a validação de cena (plano_render.json)
#   py motor/qa3d.py --video <arquivo.mp4>       só as medidas de imagem e áudio (serve para comparar com vídeos antigos)
#
# Mede no arquivo pronto: formato, integridade, tela preta, congelamento, movimento, cortes, buracos sem novidade, piscadas
# de um quadro (glitch), exposição, contraste, cor, nitidez, sincronia de impacto entre som e imagem e o volume.
# Soma a validação feita dentro da cena (enquadramento, rosto sem legenda, pés no chão, movimento sem teleporte) e a nota
# de retenção. APROVADO = nota >= 85 e nenhum item obrigatório reprovado. Cada falha diz em que segundo está.
# O que nenhuma máquina mede (graça, naturalidade da voz, emoção) fica na lista "conferir a olho e ouvido".
import argparse
import importlib.util
import json
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

MOTOR = Path(__file__).resolve().parent
sys.path.insert(0, str(MOTOR))
import qa  # noqa: E402
import qa_audio  # noqa: E402
import retencao  # noqa: E402

LARG, ALT, TAXA_AM = 108, 192, 30


def quadros(video, larg, alt, fps):
    """Gera um quadro por vez (float32 0..1): vídeos longos não cabem inteiros na memória."""
    proc = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(video), "-vf", f"fps={fps},scale={larg}:{alt}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                            stdout=subprocess.PIPE)
    n = larg * alt * 3
    while True:
        cru = proc.stdout.read(n)
        if len(cru) < n:
            break
        yield np.frombuffer(cru, np.uint8).reshape(alt, larg, 3).astype(np.float32) / 255
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg não leu {video}")


def audio(video):
    cru = subprocess.run(["ffmpeg", "-v", "error", "-i", str(video), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(cru, np.int16).astype(np.float32) / 32768


def medir(video, tela, fps, claroes=(), impactos=(), cortes_planejados=(), faixa_efeitos=None):
    base = qa.verificar(video, tela, fps)
    w, h = (LARG, ALT) if tela[1] > tela[0] else (ALT, LARG)
    PESOS = np.array([0.299, 0.587, 0.114], np.float32)
    cinzas, saturacoes = [], []
    for q in quadros(video, w, h, TAXA_AM):
        cinzas.append(q @ PESOS)
        mx, mn = q.max(2), q.min(2)
        saturacoes.append(((mx - mn) / (mx + 1e-6)).mean())
    cinza = np.stack(cinzas)
    del cinzas
    n = len(cinza)
    t = np.arange(n) / TAXA_AM
    dif = np.concatenate([[0], np.abs(np.diff(cinza, axis=0)).mean((1, 2))])
    # cortes: salto de histograma + diferença forte
    hist = np.stack([np.histogram(c, 24, (0, 1))[0] / c.size for c in cinza])
    salto = np.concatenate([[0], np.abs(np.diff(hist, axis=0)).sum(1)])
    cortes = []
    for i in range(1, n):
        if dif[i] > 0.075 and (dif[i] > 2.4 * np.median(dif[max(1, i - 12):i + 12]) or salto[i] > 0.45) and (not cortes or t[i] - cortes[-1] > 0.25):
            cortes.append(float(t[i]))
    if cortes_planejados:                      # modo 3D: vale o plano marcado que de fato muda a imagem (tremor não conta como corte)
        cortes = [float(c) for c in cortes_planejados if any(dif[max(0, min(n - 1, int(c * TAXA_AM) + k))] > 0.035 for k in range(-2, 3))]
    dentro = lambda s: any(a <= s <= b for a, b in claroes)
    # glitch: quadro isolado muito diferente dos dois vizinhos, que são parecidos entre si
    glitches = []
    for i in range(1, n - 1):
        a = np.abs(cinza[i] - cinza[i - 1]).mean(); b = np.abs(cinza[i] - cinza[i + 1]).mean(); c = np.abs(cinza[i + 1] - cinza[i - 1]).mean()
        if a > 0.09 and b > 0.09 and c < 0.035 and not dentro(t[i]):
            glitches.append(round(float(t[i]), 2))
    luz = cinza.mean((1, 2))
    estouro = [round(float(t[i]), 2) for i in range(n) if (cinza[i] > 0.97).mean() > 0.35 and not dentro(t[i])]
    escuros = [round(float(t[i]), 2) for i in range(n) if luz[i] < 0.08 and not dentro(t[i])]
    contraste = float(np.median(cinza.std((1, 2))))
    saturacao = float(np.median(saturacoes))
    lap = []
    for q in quadros(video, w * 5, h * 5, 2):
        g = q @ PESOS
        lap.append(float(np.var(4 * g[1:-1, 1:-1] - g[:-2, 1:-1] - g[2:, 1:-1] - g[1:-1, :-2] - g[1:-1, 2:])))
    nitidez = float(np.median(lap))
    # movimento
    parado = dif < 0.0025
    maior_parado, seq = 0.0, 0
    for p in parado[1:]:
        seq = seq + 1 if p else 0
        maior_parado = max(maior_parado, seq / TAXA_AM)
    marcos = [0.0] + cortes + [float(i) for i in impactos] + [float(t[-1])]
    marcos.sort()
    buraco, onde = max((b - a, a) for a, b in zip(marcos, marcos[1:]))
    # gancho: movimento no primeiro segundo e imagem com contraste já no quadro 0
    gancho_mov = float(dif[1:TAXA_AM].mean())
    # sincronia: para cada impacto, o ataque do som e a mudança da imagem perto do instante marcado
    som = audio(faixa_efeitos or video)        # sincronia medida na faixa de música+efeitos (a voz confundia a medida)
    passo = 80  # 10 ms
    env = np.array([np.sqrt(np.mean(som[i:i + passo] ** 2)) for i in range(0, len(som) - passo, passo)])
    sinc = []
    for ti in impactos:
        i0, i1 = int((ti - 0.25) * 100), int((ti + 0.25) * 100)
        d_env = np.diff(env[max(0, i0):i1])
        t_som = max(0, i0) / 100 + float(np.argmax(d_env)) / 100 if len(d_env) else None
        j0, j1 = int((ti - 0.2) * TAXA_AM), int((ti + 0.25) * TAXA_AM)
        t_img = max(0, j0) / TAXA_AM + float(np.argmax(dif[max(0, j0):j1])) / TAXA_AM
        sinc.append({"impacto_s": round(float(ti), 2), "som_s": round(t_som, 2), "imagem_s": round(t_img, 2), "diferenca_ms": round(abs(t_som - t_img) * 1000)})
    return {"base": base, "duracao": float(t[-1]), "cortes": [round(c, 2) for c in cortes], "movimento_medio": float(dif[1:].mean()),
            "quadros_parados_pct": float(100 * parado[1:].mean()), "maior_trecho_parado_s": maior_parado, "maior_buraco_sem_novidade_s": float(buraco),
            "buraco_em_s": float(onde), "gancho_movimento": gancho_mov, "glitches": glitches, "estourados": estouro, "escuros": escuros,
            "contraste": contraste, "saturacao": saturacao, "nitidez": nitidez, "sincronia": sinc}


def pontuar(m, tela, plano=None, ret=None, audio_rel=None):
    itens = []

    def item(grupo, nome, ok, peso, detalhe="", obrigatorio=False):
        itens.append({"grupo": grupo, "item": nome, "ok": bool(ok), "peso": peso, "detalhe": detalhe, "obrigatorio": obrigatorio})

    b = m["base"]
    item("técnico", "resolução, proporção e FPS certos; arquivo íntegro; com áudio",
         not any(k in p for p in b["problemas"] for k in ("resolução", "FPS", "decodificar", "sem áudio", "sem vídeo")), 10, b.get("video", ""), True)
    item("técnico", "volume entre -16 e -12,5 LUFS e sem distorção", -16.5 <= b.get("volume_lufs", -99) <= -12.5 and b.get("pico_dbfs", 0) <= -0.5, 6,
         f"{b.get('volume_lufs')} LUFS, pico {b.get('pico_dbfs')} dB", True)
    item("técnico", "sem tela preta", not any("tela preta" in p for p in b["problemas"]) and not m["escuros"], 4, str(m["escuros"][:5]), True)
    item("técnico", "sem piscadas de um quadro (glitch)", not m["glitches"], 6, str(m["glitches"][:6]), True)
    item("movimento", "nenhum trecho parado de mais de 0,5 s", m["maior_trecho_parado_s"] <= 0.5, 8, f"{m['maior_trecho_parado_s']:.2f} s", True)
    item("movimento", "movimento de verdade (menos de 8% dos quadros quase parados)", m["quadros_parados_pct"] <= 8, 6, f"{m['quadros_parados_pct']:.1f}%")
    item("ritmo", "novidade (corte ou impacto) a cada 4,5 s ou menos", m["maior_buraco_sem_novidade_s"] <= 4.5, 7,
         f"maior intervalo {m['maior_buraco_sem_novidade_s']:.1f} s a partir de {m['buraco_em_s']:.1f} s")
    item("ritmo", "média de 2,5 s ou menos entre cortes", m["duracao"] / (len(m["cortes"]) + 1) <= 2.5, 5, f"{len(m['cortes'])} cortes detectados")
    item("ritmo", "gancho: a imagem se mexe no primeiro segundo", m["gancho_movimento"] >= 0.01, 5, f"{m['gancho_movimento']:.3f}")
    item("imagem", "exposição: sem quadros estourados fora dos clarões planejados", len(m["estourados"]) <= 2, 5, str(m["estourados"][:6]))
    item("imagem", "contraste (claro e escuro dão volume)", m["contraste"] >= 0.15, 4, f"{m['contraste']:.3f}")
    item("imagem", "cor viva", 0.28 <= m["saturacao"] <= 0.85, 3, f"{m['saturacao']:.2f}")
    item("imagem", "nitidez", m["nitidez"] >= 0.0006, 4, f"{m['nitidez']:.4f}")
    if m["sincronia"]:
        pior = max(s["diferenca_ms"] for s in m["sincronia"])
        item("som", "impactos: som e imagem juntos (até 100 ms)", pior <= 100, 7, f"pior diferença {pior} ms", True)
    if plano is not None:
        val = plano.get("validacao", [])
        problemas = [f"[{v['plano']}] {p}" for v in val for p in v["problemas"]]

        def sem(*chaves):
            achados = [p for p in problemas if any(k in p for k in chaves)]
            return not achados, "; ".join(achados[:4])

        item("cena", "erros de página", not plano.get("erros_de_pagina"), 3, str(plano.get("erros_de_pagina", []))[:120], True)
        ok, d = sem("dentro do quadro", "pequeno demais", "encoberto", "câmera dentro"); item("cena", "assuntos enquadrados e visíveis", ok, 8, d, True)
        ok, d = sem("legenda cobre"); item("cena", "legenda nunca cobre um rosto", ok, 5, d)
        ok, d = sem("pé afundado"); item("cena", "pés no chão", ok, 4, d)
        ok, d = sem("brusco"); item("cena", "movimentos sem teleporte de pose", ok, 5, d)
    if audio_rel is not None:
        item("som", "narração entendida na mixagem final (reconhecedor de voz, 95% ou mais)", audio_rel["acerto_mixagem"] >= 0.95, 8, f"{audio_rel['acerto_mixagem']:.1%}", True)
        v = audio_rel.get("voz_acima_do_fundo_dB")
        if v:
            item("som", "voz bem acima da música e dos efeitos (mediana 12 dB, 10% piores 6 dB)", v["mediana"] >= 12 and v["pior_10pct"] >= 6, 8, f"mediana {v['mediana']} dB, 10% piores {v['pior_10pct']} dB", True)
    if ret is not None:
        item("retenção", "roteiro aprovado na estrutura de retenção", ret["aprovado"], 10, f"nota {ret['nota']}/100", True)
    total = sum(i["peso"] for i in itens)
    nota = round(100 * sum(i["peso"] for i in itens if i["ok"]) / total)
    reprovados = [i["item"] for i in itens if i["obrigatorio"] and not i["ok"]]
    return {"nota": nota, "aprovado": nota >= 85 and not reprovados, "obrigatorios_reprovados": reprovados, "itens": itens}


def imprimir(rel, nome):
    print(f"\n== Aprovação técnica e visual: {nome}  (mede defeitos; NÃO mede potencial viral)")
    for i in rel["itens"]:
        print(f"   [{'ok' if i['ok'] else 'FALHOU'}] ({i['grupo']}) {i['item']}  {i['detalhe']}")
    print(f"   NOTA {rel['nota']}/100 — {'APROVADO' if rel['aprovado'] else 'REPROVADO'}")
    print("   conferir a olho e ouvido: naturalidade da voz, expressões, graça da piada, volume da música.", flush=True)


def avaliar_pasta(pasta: Path):
    R = retencao.carregar(pasta); cfg = R.CONFIG
    video = pasta / "saida" / cfg["saida"]
    arq = pasta / "saida" / "plano_render.json"
    plano = json.loads(arq.read_text(encoding="utf-8")) if arq.exists() else {"validacao": [], "erros_de_pagina": ["sem plano_render.json"]}
    tela = tuple(cfg.get("tela", (1080, 1920)))
    planos = plano.get("planos", [])
    fundo = qa_audio.trabalho_de(pasta) / "fundo.wav"
    m = medir(video, tela, cfg.get("fps", 30), plano.get("claroes", []), plano.get("impactos", []), [p["de"] for p in planos[1:]], fundo if fundo.exists() else None)
    ret = retencao.avaliar(pasta)
    audio_rel = qa_audio.avaliar(pasta) if qa_audio.MODELO.exists() else None
    if audio_rel:
        (pasta / "saida" / "audio.json").write_text(json.dumps(audio_rel, ensure_ascii=False, indent=1), encoding="utf-8")
        qa_audio.imprimir(audio_rel)
    rel = pontuar(m, tela, plano, ret, audio_rel)
    rel["medidas"] = {k: v for k, v in m.items() if k != "base"}
    rel["controle_basico"] = m["base"]
    (pasta / "saida" / "aprovacao.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")
    return rel, video


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("pasta", nargs="?"); ap.add_argument("--video")
    a = ap.parse_args()
    if a.video:
        info = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate", "-of", "json", a.video],
                                         capture_output=True, text=True).stdout)["streams"][0]
        num, den = (int(v) for v in info["r_frame_rate"].split("/"))
        tela = (info["width"], info["height"])
        m = medir(Path(a.video), tela, num / den)
        imprimir(pontuar(m, tela), Path(a.video).name)
        print("   medidas:", json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in m.items() if k not in ("base", "cortes", "sincronia")}, ensure_ascii=False)[:900])
    else:
        rel, video = avaliar_pasta(Path(a.pasta).resolve())
        imprimir(rel, video.name)
        sys.exit(0 if rel["aprovado"] else 1)
