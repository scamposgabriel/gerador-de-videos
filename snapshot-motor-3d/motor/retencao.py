# Engenharia de retenção: confere o roteiro de um vídeo 3D ANTES de gravar.
#   py motor/retencao.py videos/<pasta>
# Lê LINHAS, BATIDAS e CONFIG do roteiro.py e, se já existirem as vozes e o saida/plano_render.json (planos e impactos
# reais da cena), mede os tempos de verdade. Nota de 0 a 100; aprovado com 85 ou mais e nenhum item obrigatório reprovado.
#
# BATIDAS = [(linha, tipo, o que aparece, efeito sonoro, câmera, transição), ...]
# tipos: gancho, promessa, escala, reacao, plano, alerta, tensao, impacto, revelacao, virada, loop
import importlib.util
import json
import sys
from pathlib import Path

TIPOS = {"gancho", "promessa", "escala", "reacao", "plano", "alerta", "tensao", "impacto", "revelacao", "virada", "loop"}


def carregar(pasta: Path):
    spec = importlib.util.spec_from_file_location("roteiro", pasta / "roteiro.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def avaliar(pasta: Path) -> dict:
    R = carregar(pasta)
    batidas, linhas = getattr(R, "BATIDAS", []), getattr(R, "LINHAS", [])
    itens = []

    def item(nome, ok, peso, detalhe, obrigatorio=False):
        itens.append({"item": nome, "ok": bool(ok), "peso": peso, "detalhe": detalhe, "obrigatorio": obrigatorio})

    tipos = [b[1] for b in batidas]
    item("estrutura marcada (BATIDAS com cena, tipo, imagem, som, câmera e transição)",
         batidas and all(len(b) == 6 and b[1] in TIPOS and all(b) for b in batidas), 10, f"{len(batidas)} batidas", True)
    item("abre no gancho", tipos[:1] == ["gancho"], 8, tipos[0] if tipos else "-", True)
    item("fecha em loop, virada ou revelação", tipos[-1:] and tipos[-1] in ("loop", "virada", "revelacao"), 5, tipos[-1] if tipos else "-")
    item("tem tensão antes do primeiro impacto", "impacto" in tipos and "tensao" in tipos[: tipos.index("impacto")], 7, "")
    item("pelo menos 2 impactos e 1 revelação", tipos.count("impacto") >= 2 and "revelacao" in tipos, 8,
         f"{tipos.count('impacto')} impactos, {tipos.count('revelacao')} revelações")
    item("cada batida aponta para uma fala que existe", all(b[0] in {l[0] for l in linhas} for b in batidas), 5, "", True)

    palavras = sum(len(l[2].replace("|", " ").split()) for l in linhas)
    primeira = linhas[0][2] if linhas else ""
    item("primeira fala direta (até 14 palavras, sem apresentação)",
         len(primeira.split()) <= 14 and not primeira.lower().startswith(("hi ", "hello", "welcome", "today", "in this video")), 8, primeira, True)
    item("última fala pede reação (pergunta ou convite a comentar)", linhas and "?" in linhas[-1][2], 5, linhas[-1][2] if linhas else "")

    plano = pasta / "saida" / "plano_render.json"
    if plano.exists():
        p = json.loads(plano.read_text(encoding="utf-8"))
        dur, planos, impactos = p["duracao"], p["planos"], p["impactos"]
        maiores = max(x["ate"] - x["de"] for x in planos)
        media = dur / len(planos)
        item("nenhum plano passa de 4,5 s", maiores <= 4.5, 10, f"maior plano {maiores:.2f} s", True)
        item("ritmo de corte (média de 2,2 s ou menos por plano)", media <= 2.2, 8, f"{len(planos)} planos, média {media:.2f} s")
        item("primeiro corte antes de 2,5 s", planos[0]["ate"] <= 2.5, 5, f"{planos[0]['ate']:.2f} s")
        item("primeiro impacto até a metade do vídeo (+5%)", impactos and impactos[0] <= dur * 0.55, 6, f"{impactos[0]:.1f} s de {dur:.1f} s" if impactos else "sem impacto")
        item("segundo impacto depois do primeiro (a história não acaba no estouro)", len(impactos) >= 2 and impactos[1] - impactos[0] >= 2, 5,
             ", ".join(f"{x:.1f}" for x in impactos))
        densidade = palavras / dur
        item("fala em ritmo de Short (2,0 a 3,4 palavras por segundo)", 2.0 <= densidade <= 3.4, 5, f"{densidade:.2f} palavras/s")
        vertical = R.CONFIG.get("tela", (1080, 1920))[1] > R.CONFIG.get("tela", (1080, 1920))[0]
        if vertical:
            item("duração de Short (20 a 45 s; cena-piloto 15 a 30 s)", 15 <= dur <= 45, 5, f"{dur:.1f} s")
    else:
        item("tempos reais medidos (rode o animar.py antes)", False, 44, "falta saida/plano_render.json", True)

    total = sum(i["peso"] for i in itens)
    nota = round(100 * sum(i["peso"] for i in itens if i["ok"]) / total)
    reprovados = [i["item"] for i in itens if i["obrigatorio"] and not i["ok"]]
    return {"nota": nota, "aprovado": nota >= 85 and not reprovados, "obrigatorios_reprovados": reprovados, "itens": itens}


def imprimir(rel):
    print("\n== Retenção e roteiro")
    for i in rel["itens"]:
        print(f"   [{'ok' if i['ok'] else 'FALHOU'}] {i['item']}  {i['detalhe']}")
    print(f"   NOTA {rel['nota']}/100 — {'APROVADO' if rel['aprovado'] else 'REPROVADO'}", flush=True)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    pasta = Path(sys.argv[1]).resolve()
    rel = avaliar(pasta)
    imprimir(rel)
    (pasta / "saida").mkdir(exist_ok=True)
    (pasta / "saida" / "retencao.json").write_text(json.dumps(rel, ensure_ascii=False, indent=1), encoding="utf-8")
    sys.exit(0 if rel["aprovado"] else 1)
