"""Linha do tempo do modo `composicao`: cada cena escolhe técnica (2d, 3d, hibrido), módulo, duração e transição.

Os dados de fala (palavras, visemas, amplitude) vão dentro de cada cena. Quando o storyboard fixa `duracao_s` e
`ini_s`, a fala precisa caber: se não couber, é erro (nunca aceleramos a voz).
"""
import re
from pathlib import Path

from .audio import visemes
from .audio.envelope import envelope
from .shared.contracts import ContratoInvalido

TECNICAS = ("2d", "3d", "hibrido")


def grupos(cenas: list[dict]) -> list[list[dict]]:
    """Cenas seguidas com `continua: true` e o mesmo módulo formam um grupo: um mundo só, montado uma vez.
    A mesma regra existe em engine/web/compositor.js (agrupar)."""
    out: list[list[dict]] = []
    for c in cenas:
        antes = out[-1][-1] if out else None
        if antes and c.get("continua") and antes.get("continua") and antes["modulo"] == c["modulo"]:
            out[-1].append(c)
        else:
            out.append([c])
    return out


def validar_cenas(storyboard: dict, pasta: Path) -> list[str]:
    erros = []
    anterior = -1.0
    for c in storyboard["cenas"]:
        nome = c["cena"]
        if c.get("tecnica") not in TECNICAS:
            erros.append(f"storyboard.cenas[{nome}].tecnica: use {TECNICAS}")
        mod = c.get("modulo")
        if not mod:
            erros.append(f"storyboard.cenas[{nome}].modulo: obrigatório no modo composicao")
        else:
            arq = (pasta / "scenes" / mod).resolve()
            if not arq.is_relative_to((pasta / "scenes").resolve()) or not arq.is_file():
                erros.append(f"storyboard.cenas[{nome}].modulo: arquivo não encontrado em scenes/: {mod}")
        if "ini_s" in c:
            if c["ini_s"] <= anterior:
                erros.append(f"storyboard.cenas[{nome}].ini_s: deve ser maior que o da cena anterior")
            anterior = c["ini_s"]
        tr = c.get("transicao") or {}
        if tr and tr.get("tipo") not in ("corte", "fade", "zoom", "deslizar", "iris"):
            erros.append(f"storyboard.cenas[{nome}].transicao.tipo inválido: {tr.get('tipo')}")
        if "continua" in c and not isinstance(c["continua"], bool):
            erros.append(f"storyboard.cenas[{nome}].continua: use true ou false")
    trilha = (storyboard.get("audio") or {}).get("trilha")
    if trilha not in (None, False, "cinema"):
        erros.append(f"storyboard.audio.trilha: use cinema (ou omita), não {trilha!r}")
    return erros


def _chave(palavra: str) -> str:
    return "".join(ch for ch in palavra.lower() if ch.isalnum())


def grafia_original(palavras: list[dict], tabela: dict | None, texto: str) -> list[dict]:
    """A voz recebe a grafia de pronúncia; a legenda precisa da original. Junta as palavras faladas de cada troca em uma só."""
    saida = list(palavras)
    for de, para in (tabela or {}).items():
        alvo = [k for k in map(_chave, str(para).split()) if k]
        restam = len(re.findall(rf"(?<!\w){re.escape(de)}(?!\w)", texto))
        i = 0
        while alvo and restam and i + len(alvo) <= len(saida):
            trecho = saida[i:i + len(alvo)]
            if [_chave(p["w"]) for p in trecho] == alvo:
                saida[i:i + len(alvo)] = [{"t": trecho[0]["t"], "d": round(trecho[-1]["t"] + trecho[-1]["d"] - trecho[0]["t"], 3), "w": de}]
                restam -= 1
            i += 1
    return saida


def construir(roteiro: dict, storyboard: dict, audios: dict, dados: dict) -> dict:
    sb = {c["cena"]: c for c in storyboard["cenas"]}
    cfg = storyboard.get("tempos", {})
    t_auto = 0.0
    cenas = []
    for c in roteiro["cenas"]:
        s, a = sb[c["cena"]], audios[c["id"]]
        ini = float(s.get("ini_s", t_auto))
        offset = float(s.get("voz_offset_s", cfg.get("intro_s", 0.15)))
        pausa = float(s.get("pausa_depois_s", 0))
        voz_ini = round(ini + offset, 3)
        palavras = a["palavras"]
        fim_fala = voz_ini + a["dur"]
        trilha, info = visemes.trilha(palavras, a["wav"], voz_ini)
        cenas.append({
            "id": c["id"], "cena": c["cena"], "tecnica": s["tecnica"], "modulo": s["modulo"], "params": s.get("params", {}),
            "transicao": s.get("transicao"), "ini": round(ini, 3), "voz_ini": voz_ini, "dur": round(a["dur"], 3),
            "fim_fala": round(fim_fala, 3), "pausa_depois": pausa, "fala": c["narracao"],
            "palavras": grafia_original(palavras, {**(roteiro.get("voz") or {}), **(c.get("voz") or {})}.get("pronuncia"), c["narracao"]),
            "texto_tela": c.get("texto_tela", []), "visemas": trilha, "amp": envelope(a["wav"]), "ampFps": 60,
            "lipsync": {**info, **visemes.metricas(trilha, a["wav"], voz_ini)},
        })
        # chaves opcionais só entram quando usadas: episódios antigos continuam com a mesma linha do tempo
        if s.get("continua"):
            cenas[-1]["continua"] = True
        if c.get("quem"):
            cenas[-1]["quem"] = c["quem"]
        if a.get("tempos_estimados"):
            cenas[-1]["palavras_estimadas"] = True
        t_auto = fim_fala + float(cfg.get("folga_s", 0.2)) + pausa
    total = float(storyboard.get("duracao_s") or (cenas[-1]["fim_fala"] + float(cfg.get("fim_s", 0.6))))
    erros = []
    for i, c in enumerate(cenas):
        c["fim"] = cenas[i + 1]["ini"] if i + 1 < len(cenas) else round(total, 3)
        prox = cenas[i + 1]["voz_ini"] if i + 1 < len(cenas) else total
        if c["fim_fala"] > prox + 0.001:
            erros.append(f"cena '{c['cena']}': a fala termina em {c['fim_fala']:.2f} s, depois de {prox:.2f} s "
                         "(encurte o texto ou mude ini_s/duracao_s; a voz não é acelerada)")
        if c["fim"] <= c["ini"]:
            erros.append(f"cena '{c['cena']}': duração não positiva")
    for grupo in grupos(cenas):
        for c in grupo[1:]:
            if (c.get("transicao") or {}).get("tipo", "corte") != "corte":
                erros.append(f"cena '{c['cena']}': dentro de um grupo contínuo não há transição (a câmera é do mundo 3D)")
            if c["tecnica"] != grupo[0]["tecnica"]:
                erros.append(f"cena '{c['cena']}': todas as cenas de um grupo contínuo usam a mesma tecnica")
    if erros:
        raise ContratoInvalido("linha do tempo:\n  - " + "\n  - ".join(erros))
    return {"cenas": cenas, "total": round(total, 3), "dados": dados}
