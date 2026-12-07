"""QA em dimensões independentes. Técnico e artístico são aprovados SEPARADAMENTE: a máquina nunca aprova a arte.

tecnico    arquivo, formato, quadros, integridade, sincronia, volume, picos, silêncios, congelamentos
visual     objetos principais enquadrados, textos nas áreas seguras, colisões com a legenda, exposição, nitidez
audio      presença da narração, clipping, voz acima do fundo, divergência roteiro×fala (se houver ASR), boca×áudio
editorial  gancho, ritmo da fala, fontes das afirmações (checagens objetivas; clareza e graça exigem gente)
retencao   estrutura associada a retenção — HEURÍSTICA, não é previsão de audiência
"""
import asyncio
import subprocess
import wave
from pathlib import Path

import numpy as np
from playwright.async_api import async_playwright

from ..audio import asr
from ..renderer import segments
from ..shared.paths import ffmpeg
from . import text_qa, video_qa


def _res(problemas, avisos, **extra):
    return {"resultado": "REPROVADO" if problemas else "APROVADO", "problemas": problemas, "avisos": avisos, **extra}


def janelas_de_transicao(TL: dict) -> list[tuple[float, float]]:
    out = []
    for c in TL["cenas"][1:]:
        tr = c.get("transicao") or {}
        if tr and tr.get("tipo") != "corte":
            meia = tr.get("dur", 0.45) / 2
            out.append((round(c["ini"] - meia, 3), round(c["ini"] + meia, 3)))
    return out


# ---------------------------------------------------------------- visual
def checar_enquadramento(amostras: list[dict], tolerancia: float = 4.0) -> tuple[list[str], list[str], dict]:
    """amostras = resultados de window.__qa() (um por instante). Função pura (testada com falhas injetadas)."""
    fora, botoes, colisoes, vistos = {}, {}, {}, set()
    for a in amostras:
        W, H = a["W"], a["H"]
        for s in a["subjects"]:
            r, nome = s["rect"], f'{s["scene"]}/{s["name"]}'
            vistos.add(nome)
            sangra = s.get("bleed", 0)
            mx, my = sangra * W + tolerancia, sangra * H + tolerancia
            if s.get("behind") or r["x0"] < -mx or r["y0"] < -my or r["x1"] > W + mx or r["y1"] > H + my:
                fora.setdefault(nome, []).append(s["t"])
            b = a.get("buttons")
            if b and not sangra and r["x1"] > b["x"] + tolerancia and r["y1"] > b["y"][0] and r["y0"] < b["y"][1] and s.get("critico", True):
                botoes.setdefault(nome, []).append(s["t"])
            if s.get("critico", True):
                for c in a.get("captions", []):
                    ix = min(r["x1"], c["x1"]) - max(r["x0"], c["x0"])
                    iy = min(r["y1"], c["y1"]) - max(r["y0"], c["y0"])
                    # sem limite por área: em objeto grande, uma fração pequena ainda é uma parte visivelmente coberta
                    if ix > tolerancia and iy > tolerancia:
                        colisoes.setdefault(nome, []).append(s["t"])
    faixa = lambda ts: f"t = {min(ts):.2f} a {max(ts):.2f} s ({len(ts)} amostras)"
    problemas = [f"objeto principal fora do quadro: {n}, {faixa(t)}" for n, t in fora.items()]
    problemas += [f"legenda cobre objeto principal: {n}, {faixa(t)}" for n, t in colisoes.items()]
    avisos = [f"objeto principal sob a coluna de botões do app: {n}, {faixa(t)}" for n, t in botoes.items()]
    return problemas, avisos, {"objetos_verificados": sorted(vistos), "instantes": len(amostras)}


async def _amostrar(p: dict, passo: float):
    prod = {**p["prod"], "escala": 1.0}
    async with async_playwright() as pw:
        nav, _, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], prod)
        out = []
        for i in range(int(p["TL"]["total"] / passo)):
            await pg.evaluate("t => window.render(t)", i * passo + 0.01)
            out.append(await pg.evaluate("window.__qa()"))
        if out:                                       # relatórios de câmera das cenas 3D (vão junto da 1ª amostra)
            out[0]["cameras"] = await pg.evaluate("window.__relatorios ? window.__relatorios() : []")
        await nav.close()
    return out


PLANO_LONGO_S = 6.0


def checar_cameras(relatorios: list[dict]) -> tuple[list[str], list[str]]:
    """Validação de câmera feita pelo motor cinema 3D. Câmera dentro do chão reprova; o resto é aviso para olhar.
    Plano muito longo é HEURÍSTICA de ritmo, nunca reprova. Função pura."""
    problemas, avisos = [], []
    for r in relatorios:
        for v in r.get("validacao", []):
            onde = f"{r['cenas'][0]}, plano '{v['plano']}' (t = {r['ini'] + v['de']:.2f} a {r['ini'] + v['ate']:.2f} s)"
            for x in v.get("problemas", []):
                (problemas if x == "câmera dentro do chão" else avisos).append(f"câmera: {x} em {onde}")
            if v["ate"] - v["de"] > PLANO_LONGO_S:
                avisos.append(f"ritmo: plano de {v['ate'] - v['de']:.1f} s sem corte em {onde}")
    return problemas, avisos


def medir_quadros(video: Path, fps_amostra: float = 4.0, largura: int = 270) -> dict:
    """Exposição e nitidez de quadros decodificados do arquivo final."""
    from .video_qa import _probe
    v = next(s for s in _probe(str(video))["streams"] if s["codec_type"] == "video")
    altura = round(largura * v["height"] / v["width"] / 2) * 2
    raw = subprocess.run([ffmpeg(), "-v", "error", "-i", str(video), "-vf", f"fps={fps_amostra},scale={largura}:{altura}",
                          "-f", "rawvideo", "-pix_fmt", "gray", "-"], capture_output=True, check=True).stdout
    q = np.frombuffer(raw, dtype=np.uint8).reshape(-1, altura, largura).astype(np.float32)
    lap = 4 * q[:, 1:-1, 1:-1] - q[:, :-2, 1:-1] - q[:, 2:, 1:-1] - q[:, 1:-1, :-2] - q[:, 1:-1, 2:]
    return {"fps_amostra": fps_amostra, "media": [round(float(x), 1) for x in q.mean(axis=(1, 2))],
            "contraste": [round(float(x), 1) for x in q.std(axis=(1, 2))],
            "estourado_pct": [round(float(x), 1) for x in 100 * (q >= 253).mean(axis=(1, 2))],
            "esmagado_pct": [round(float(x), 1) for x in 100 * (q <= 3).mean(axis=(1, 2))],
            "nitidez": [round(float(x), 1) for x in lap.var(axis=(1, 2))]}


def avaliar_quadros(m: dict, transicoes: list[tuple[float, float]] = ()) -> tuple[list[str], list[str]]:
    problemas, avisos = [], []
    t = lambda i: i / m["fps_amostra"]
    for i in range(len(m["media"])):
        if any(a <= t(i) <= b for a, b in transicoes):       # desfoque e fundo vazio fazem parte da transição
            continue
        if m["contraste"][i] < 4:
            problemas.append(f"quadro sem conteúdo (cor chapada) em t ≈ {t(i):.2f} s")
        elif m["estourado_pct"][i] > 45:
            avisos.append(f"{m['estourado_pct'][i]}% de branco estourado em t ≈ {t(i):.2f} s")
        elif m["esmagado_pct"][i] > 60:
            avisos.append(f"{m['esmagado_pct'][i]}% de preto esmagado em t ≈ {t(i):.2f} s")
        if m["contraste"][i] >= 4 and m["nitidez"][i] < 12:
            avisos.append(f"imagem pouco nítida em t ≈ {t(i):.2f} s (transição, desfoque ou fundo vazio)")
    return problemas[:8], avisos[:8]


# ---------------------------------------------------------------- áudio
def _pcm(arq: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(arq), "rb") as w:
        rate, ch = w.getframerate(), w.getnchannels()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32).reshape(-1, ch).mean(axis=1) / 32768
    return x, rate


def _db(x: np.ndarray) -> float:
    return float(20 * np.log10(max(1e-6, float(np.sqrt(np.mean(x ** 2))) if len(x) else 1e-6)))


def checar_audio(cenas: list[dict], mix_wav: Path, voz_wav: Path, fundo_wav: Path | None) -> tuple[list[str], list[str], dict]:
    problemas, avisos, med = [], [], {}
    mix, r = _pcm(mix_wav)
    voz, rv = _pcm(voz_wav)
    med["amostras_no_limite"] = int((np.abs(mix) >= 0.999).sum())
    if med["amostras_no_limite"] > 10:
        problemas.append(f"clipping: {med['amostras_no_limite']} amostras no limite")
    med["presenca_narracao"] = []
    janelas = []
    for c in cenas:
        a, b = int(c["voz_ini"] * rv), int(c["fim_fala"] * rv)
        nivel = _db(voz[a:b])
        med["presenca_narracao"].append({"cena": c["cena"], "dbfs": round(nivel, 1)})
        janelas.append((c["voz_ini"], c["fim_fala"]))
        if nivel < -40:
            problemas.append(f"sem narração audível na cena '{c['cena']}' ({nivel:.0f} dBFS)")
    if fundo_wav:
        bg, rb = _pcm(fundo_wav)
        passo = 0.2
        dif = []
        for a, b in janelas:
            for t in np.arange(a, b - passo, passo):
                v = _db(voz[int(t * rv): int((t + passo) * rv)])
                if v > -35:
                    dif.append(v - _db(bg[int(t * rb): int((t + passo) * rb)]))
        if dif:
            med["voz_acima_do_fundo_db"] = {"mediana": round(float(np.median(dif)), 1), "p10": round(float(np.percentile(dif, 10)), 1)}
            if med["voz_acima_do_fundo_db"]["p10"] < 8:
                avisos.append(f"fundo perto da voz em parte do vídeo (10% piores: {med['voz_acima_do_fundo_db']['p10']} dB)")
    return problemas, avisos, med


def checar_fala(cenas: list[dict], voz_wav: Path, idioma: str) -> tuple[list[str], list[str], dict]:
    if not asr.disponivel():
        return [], ["divergência roteiro × fala NÃO verificada (instale o extra `asr`)"], {"executado": False}
    try:
        ouvido = " ".join(w["w"] for w in asr.transcrever(voz_wav, idioma))
    except Exception as e:                                    # falha do reconhecedor não derruba o resto do QA
        return [], [f"divergência roteiro × fala NÃO verificada (o reconhecedor falhou: {e})"], {"executado": False}
    r = asr.divergencia(" ".join(c["fala"] for c in cenas), ouvido)
    r.update(executado=True, ouvido=ouvido)
    problemas = [f"fala diverge do roteiro: {r['erros']} de {r['palavras']} palavras ({r['diferencas'][:3]})"] if r["wer"] > 0.2 else []
    avisos = [f"reconhecedor ouviu diferente em {r['erros']} palavra(s): {r['diferencas'][:3]}"] if r["erros"] and not problemas else []
    return problemas, avisos, r


# ---------------------------------------------------------------- editorial e retenção
def checar_editorial(TL: dict, pesquisa: dict) -> tuple[list[str], list[str], dict]:
    problemas, avisos = [], []
    primeira = TL["cenas"][0]
    inicio_fala = primeira["voz_ini"] + (primeira["palavras"][0]["t"] if primeira["palavras"] else 0)
    if inicio_fala > 1.0:
        avisos.append(f"a primeira palavra só começa em {inicio_fala:.2f} s (gancho lento)")
    ritmo = [{"cena": c["cena"], "palavras_por_s": round(len(c["palavras"]) / max(c["dur"], 0.1), 2)} for c in TL["cenas"]]
    for r in ritmo:
        if not 1.8 <= r["palavras_por_s"] <= 3.6:
            avisos.append(f"ritmo da cena '{r['cena']}': {r['palavras_por_s']} palavras/s (natural: 2,4 a 3,2)")
    for a in pesquisa["afirmacoes"]:
        if a["status"] == "nao_verificado":
            problemas.append(f"afirmação não verificada no episódio: {a['id']}")
        elif not a.get("fontes"):
            problemas.append(f"afirmação sem fonte: {a['id']}")
    return problemas, avisos, {"inicio_da_fala_s": round(inicio_fala, 2), "ritmo": ritmo}


def checar_retencao(TL: dict) -> dict:
    texto = " ".join(c["fala"] for c in TL["cenas"])
    marcas = [c["ini"] for c in TL["cenas"]] + [TL["total"]]
    return {
        "natureza": "HEURÍSTICA estrutural. Não prevê retenção nem viralização; só dados reais de plataforma medem isso.",
        "gancho_nos_primeiros_3s": any(p in TL["cenas"][0]["fala"] for p in "!?"),
        "mudancas_de_cena": len(TL["cenas"]) - 1,
        "maior_trecho_sem_troca_de_cena_s": round(max(b - a for a, b in zip(marcas, marcas[1:])), 2),
        "tem_pergunta": "?" in texto,
        "tem_chamada_para_acao": any(p in texto.lower() for p in ("comenta", "segue", "salva", "compartilha", "conta pra")),
        "recompensa_narrativa": "exige avaliação humana",
    }


# ---------------------------------------------------------------- consolidação
def verificar(p: dict, video: Path, render_info: dict, audio: dict, passo: float = 0.25) -> dict:
    ep, TL, plat, prod = p["ep"], p["TL"], p["plat"], p["prod"]
    story = ep["storyboard"]
    pausas = [(x["de"], x["ate"]) for x in story.get("pausas_intencionais", [])]
    print("  QA técnico...", flush=True)
    limites = dict(prod["qa"])
    escala = prod.get("escala") or 1.0                       # prévias saem em resolução menor, de propósito
    plat_video = {**plat, "largura": round(plat["largura"] * escala), "altura": round(plat["altura"] * escala)}
    qv = video_qa.verificar(video, plat_video, limites, pausas)
    esperado = render_info["quadros"]
    if qv["medidas"].get("video", {}).get("quadros") != esperado:
        qv["problemas"].append(f"número de quadros {qv['medidas'].get('video', {}).get('quadros')} difere do planejado ({esperado})")
        qv["resultado"] = "REPROVADO"
    print("  QA visual...", flush=True)
    amostras = asyncio.run(_amostrar(p, passo))
    pv, av, mv = checar_enquadramento(amostras)
    cameras = amostras[0].get("cameras", []) if amostras else []
    pc, ac = checar_cameras(cameras)
    pv, av = pv + pc, av + ac
    transicoes = janelas_de_transicao(TL)
    qt = text_qa.verificar(p["pasta"] / "scenes" / "storyboard.yaml", TL, plat, prod, passo=passo,
                           toleradas=story.get("textos_tolerados", []), ignorar=transicoes)
    quadros = medir_quadros(video)
    pq, aq = avaliar_quadros(quadros, transicoes)
    pv += qt["problemas"] + pq
    av += aq
    if not mv["objetos_verificados"]:
        av.append("nenhum objeto principal declarado pelas cenas: enquadramento não verificado")
    print("  QA de áudio...", flush=True)
    pa, aa, ma = checar_audio(TL["cenas"], audio["mix"], audio["voz"], audio["fundo"])
    pf, af, mf = checar_fala(TL["cenas"], audio["voz"], ep["briefing"]["idioma"])
    lips = [{"cena": c["cena"], **c["lipsync"]} for c in TL["cenas"]]
    for c in lips:
        if c.get("fechada_no_silencio_pct") is not None and c["fechada_no_silencio_pct"] < 70:
            aa.append(f"boca aberta em silêncio na cena '{c['cena']}' ({c['fechada_no_silencio_pct']}% fechada)")
    pe, ae, me = checar_editorial(TL, ep["pesquisa"])
    humano = ["naturalidade e pronúncia da narração (ouvir)", "sincronia labial percebida (assistir)",
              "clareza, graça, ritmo editorial e originalidade", "fidelidade científica final (conferir as fontes)",
              "identidade do canal e qualidade artística geral", "leitura no celular, com a interface real de cada app"]
    return {
        "tecnico": _res(qv["problemas"], qv["avisos"], medidas=qv["medidas"]),
        "visual": _res(pv, av, enquadramento=mv, textos=qt["ocorrencias"], quadros=quadros, cameras=cameras),
        "audio": _res(pa + pf, aa + af, medidas=ma, fala=mf, lipsync=lips),
        "editorial": _res(pe, ae, medidas=me),
        "retencao": checar_retencao(TL),
        "artistico": {"resultado": "REVISÃO HUMANA PENDENTE", "exige_humano": humano,
                      "nota": "aprovação automática de arte não existe; use a folha de quadros e assista ao vídeo"},
    }
