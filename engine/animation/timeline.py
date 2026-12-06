"""Linha do tempo: cada fala do roteiro vira uma cena com início, duração e o tempo de cada palavra.

intro → fala 1 → folga → fala 2 → ... → fala N → fim. A página recebe isto em iniciar(TL) e desenha render(t).
"""


def construir(roteiro: dict, audios: dict, tempos: dict, dados: dict | None = None, pausas_cena: dict | None = None) -> dict:
    """pausas_cena = {cena: segundos} — respiro sem fala DEPOIS da cena (o visual continua); não muda o ritmo da voz."""
    t = float(tempos.get("intro_s", 0.35))
    folga = float(tempos.get("folga_s", 0.32))
    pausas_cena = pausas_cena or {}
    cenas = []
    for i, c in enumerate(roteiro["cenas"]):
        a = audios[c["id"]]
        extra = float(pausas_cena.get(c["cena"], 0)) if i < len(roteiro["cenas"]) - 1 else 0.0
        cenas.append({"id": c["id"], "cena": c["cena"], "ini": round(t, 3), "dur": round(a["dur"], 3), "pausa_depois": extra,
                      "fala": c["narracao"], "palavras": a["palavras"], "texto_tela": c.get("texto_tela", [])})
        t += a["dur"] + folga + extra
    total = t - folga + float(tempos.get("fim_s", 3.5))
    for i, c in enumerate(cenas):
        c["fim"] = cenas[i + 1]["ini"] if i + 1 < len(cenas) else round(total, 3)
    return {"cenas": cenas, "total": round(total, 3), "dados": dados or {}}


def ritmo(cenas: list[dict]) -> list[dict]:
    """Palavras por segundo de cada fala (natural: 2,4 a 3,2)."""
    return [{"id": c["id"], "cena": c["cena"], "palavras": len(c["palavras"]),
             "dur_s": c["dur"], "palavras_por_s": round(len(c["palavras"]) / max(c["dur"], 0.01), 2)} for c in cenas]
