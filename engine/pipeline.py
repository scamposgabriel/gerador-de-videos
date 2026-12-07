"""Fluxo de produção de um episódio: briefing → pesquisa → roteiro → storyboard → assets → render → QA → entrega.

Cada etapa lê um contrato (YAML na pasta do episódio) e falha cedo, com mensagem clara, se o contrato estiver errado.
"""
import asyncio
import datetime as dt
import json
import shutil
from pathlib import Path

from . import __version__
from .animation import timeline
from .assets import registry
from .audio import mix, sfx, tts
from .qa import manifest_qa, text_qa, video_qa
from .renderer import render
from .shared.config import ler_yaml, plataforma, producao
from .shared.contracts import ContratoInvalido, cruzar_roteiro_storyboard, exigir
from .shared.paths import RAIZ, pasta_trabalho, relativo, sha256
from .shared.project import marca_dir, projeto_de


def carregar(pasta: Path) -> dict:
    ep = {
        "briefing": exigir("briefing", ler_yaml(pasta / "briefing" / "briefing.yaml")),
        "pesquisa": exigir("pesquisa", ler_yaml(pasta / "research" / "pesquisa.yaml")),
        "roteiro": exigir("roteiro", ler_yaml(pasta / "scripts" / "roteiro.yaml")),
        "storyboard": exigir("storyboard", ler_yaml(pasta / "scenes" / "storyboard.yaml")),
        "assets": exigir("assets", ler_yaml(pasta / "assets" / "assets.yaml")),
    }
    erros = cruzar_roteiro_storyboard(ep["roteiro"], ep["storyboard"])
    if erros:
        raise ContratoInvalido("roteiro × storyboard:\n  - " + "\n  - ".join(erros))
    pend = [a["id"] for a in ep["pesquisa"]["afirmacoes"] if a["status"] == "nao_verificado"]
    if pend:
        print(f"  aviso: afirmações ainda não verificadas na pesquisa: {', '.join(pend)}", flush=True)
    return ep


def dados_marca(nome: str, projeto: Path = RAIZ) -> dict:
    pasta = marca_dir(projeto, nome)
    m = ler_yaml(pasta / "marca.yaml")
    return {"nome": m["nome"], "cores": m.get("cores", {}), "fundo_claro": m.get("fundo_claro"), "fundo_escuro": m.get("fundo_escuro"),
            "poses_url": (pasta / m["poses_pasta"]).as_uri(), "prefixo_pose": m.get("prefixo_pose", ""), "extensao_pose": m.get("extensao_pose", "png"),
            "retrato_url": (pasta / m["retrato"]).as_uri(), "fonte_url": ((pasta / m["fonte"]).as_uri() if m.get("fonte") else ""), "maos": m.get("maos", {})}


def preparar(pasta: Path, refazer_vozes=False) -> tuple[dict, dict, dict, dict, dict]:
    ep = carregar(pasta)
    story, roteiro = ep["storyboard"], ep["roteiro"]
    if (story.get("producao") or {}).get("motor") == "composicao":
        raise ContratoInvalido("episódio no modo composicao: use engine.produce (o comando `episodio` já faz isso)")
    plat = plataforma(story["plataforma"])
    prod = producao(story.get("producao"))
    plat['fps'] = prod.get('fps', plat['fps'])
    voz = tts.provedor(roteiro["voz"])
    audios = voz.sintetizar([{"id": c["id"], "narracao": c["narracao"]} for c in roteiro["cenas"]],
                            pasta / "assets" / "narracao", refazer_vozes)
    dados = {"plataforma": plat, "marca": dados_marca(ep["briefing"]["marca"], projeto_de(pasta)), "storyboard": story, "titulo": roteiro["titulo"]}
    pausas = {c["cena"]: c.get("pausa_depois_s", 0) for c in story["cenas"]}
    TL = timeline.construir(roteiro, audios, story["tempos"], dados, pausas)
    if prod['motor'] != '2d':
        from .audio.envelope import envelope
        for c in TL['cenas']:
            c['amp'], c['ampFps'] = envelope(audios[c['id']]['wav']), 60
    return ep, plat, prod, audios, TL


def composicao(pasta: Path) -> bool:
    story = ler_yaml(Path(pasta) / "scenes" / "storyboard.yaml")
    return (story.get("producao") or {}).get("motor") == "composicao"


def fotos(pasta: Path, instantes: list[float]) -> list[Path]:
    ep, plat, prod, _, TL = preparar(pasta)
    pagina = pasta / "scenes" / ep["storyboard"]["pagina"]
    return asyncio.run(render.fotos(pagina, TL, plat, prod, instantes, pasta / "output" / "fotos"))


def produzir(pasta: Path, ate: float | None = None, faixas: int | None = None, refazer_vozes=False) -> dict:
    ep, plat, prod, audios, TL = preparar(pasta, refazer_vozes)
    story, brief = ep["storyboard"], ep["briefing"]
    trab = pasta_trabalho(brief["id"])
    render.salvar_json(TL, trab / "linha_do_tempo.json")
    pagina = pasta / "scenes" / story["pagina"]
    teste = ate is not None
    print(f"{brief['id']}: {TL['total']:.1f} s, {len(TL['cenas'])} cenas; renderizando{' teste até ' + str(ate) + ' s' if teste else ''}...", flush=True)
    so_img = trab / "so_imagem.mp4"
    r = asyncio.run(render.video(pagina, TL, plat, prod, so_img, trab, 0.0, ate, faixas))
    voz_wav, efx = trab / "narracao.wav", trab / "efeitos.wav"
    mix.narracao(TL["cenas"], audios, TL["total"], voz_wav)
    sfx.faixa(r["eventos"] if story["audio"]["efeitos"] else [], TL["total"], efx)
    dur = min(ate, TL["total"]) if teste else TL["total"]
    out = pasta / "output"; out.mkdir(exist_ok=True)
    nome = "teste.mp4" if teste else story["entrega"]["video"]
    local = trab / nome
    a = prod["audio"]
    mix.mixar(so_img, voz_wav, efx, local, musica=None, lufs=a["lufs_alvo"], pico=a["pico_max_dbfs"], compressor_voz=a["compressor_voz"], dur=dur)
    destino = out / nome
    shutil.copyfile(local, destino)                         # monta no disco local e copia para a pasta do projeto
    print(f"pronto: {relativo(destino)} ({destino.stat().st_size / 1e6:.1f} MB, {dur:.1f} s; {r['faixas']} faixas em {r['segundos']} s)", flush=True)
    if teste:
        return {"video": destino, "render": r}
    capa = render.capa(pagina, TL, plat, prod, out / story["entrega"]["capa"], trab)
    return finalizar(pasta, ep, plat, prod, TL, r, destino, capa)


def finalizar(pasta, ep, plat, prod, TL, r, video, capa) -> dict:
    story, brief = ep["storyboard"], ep["briefing"]
    rep = pasta / "reports"; rep.mkdir(exist_ok=True)
    pausas = [(p["de"], p["ate"]) for p in story.get("pausas_intencionais", [])]
    for i, c in enumerate(TL["cenas"][:-1]):                    # respiros declarados no storyboard (sem fala, visual andando)
        if c.get("pausa_depois"):
            pausas.append((c["ini"] + c["dur"], TL["cenas"][i + 1]["ini"] + 0.1))
    if story["audio"].get("silencio_final_intencional"):       # cartão final sem fala (e sem música): silêncio esperado
        ult = TL["cenas"][-1]
        pausas.append((ult["ini"] + ult["dur"], TL["total"] + 0.1))
    print("QA do vídeo...", flush=True)
    qv = video_qa.verificar(video, plat, prod["qa"], pausas)
    print("QA dos textos na tela...", flush=True)
    qt = text_qa.verificar(pasta / "scenes" / story["pagina"], TL, plat, prod, toleradas=story.get("textos_tolerados", []))
    arquivos, erros_assets = registry.entradas(ep["assets"]["itens"])
    arquivos = [
        {"caminho": relativo(video), "tipo": "video-final", "sha256": sha256(video), "origem": f"renderizado por este motor (v{__version__})", "licenca": "propriedade do autor"},
        {"caminho": relativo(capa), "tipo": "capa", "sha256": sha256(capa), "origem": f"renderizado por este motor (v{__version__})", "licenca": "propriedade do autor"},
    ] + arquivos
    voz = ep["roteiro"]["voz"]
    manifesto = {
        "id_episodio": brief["id"], "tema": brief["tema"], "idioma": brief["idioma"], "plataforma": story["plataforma"],
        "dimensoes": {"largura": plat["largura"], "altura": plat["altura"]}, "fps": plat["fps"], "duracao_s": qv["medidas"].get("duracao_s", TL["total"]),
        "arquivos": arquivos,
        "provedores": [
            {"etapa": "narracao", "provedor": "Microsoft Edge TTS via biblioteca edge-tts", "modelo": voz["nome"],
             "observacao": "serviço não oficial, sem SLA nem termos publicados para este uso; ritmo " + voz.get("ritmo", "+0%")},
            {"etapa": "efeitos", "provedor": "sintetizados pelo motor (engine/audio/sfx.py)", "modelo": "numpy", "observacao": "sem amostras de terceiros"},
            {"etapa": "render", "provedor": f"Playwright + {r['navegador']} + FFmpeg (libx264, AAC)", "modelo": f"motor v{__version__}"},
        ],
        "custos_externos": [{"servico": "nenhum serviço pago usado", "valor": "0", "observacao": "Edge TTS sem cobrança; nenhuma API paga chamada"}],
        "status": {"producao": "renderizado", "qa": "pendente"},
        "gerado_em": dt.datetime.now().astimezone().isoformat(timespec="seconds"), "versao_motor": __version__,
    }
    qm = manifest_qa.verificar(manifesto)
    if erros_assets:
        qm["problemas"] += erros_assets; qm["resultado"] = "REPROVADO"
    geral = "APROVADO" if all(q["resultado"] == "APROVADO" for q in (qv, qt, qm)) else "REPROVADO"
    manifesto["status"]["qa"] = f"técnico {geral.lower()}; revisão humana pendente (narração, ciência, narrativa)"
    render.salvar_json(manifesto, rep / "manifest.json")
    qa_final = {
        "episodio": brief["id"], "gerado_em": manifesto["gerado_em"], "resultado_tecnico": geral,
        "video": qv, "textos": qt, "manifesto": qm, "ritmo_da_fala": timeline.ritmo(TL["cenas"]),
        "render": {"navegador": r["navegador"], "faixas_paralelas": r["faixas"], "quadros": r["quadros"], "segundos": r["segundos"],
                   "textos_pequenos": r["textos_pequenos"], "motor": prod.get("motor", "2d")},
        "pesquisa": [{"id": a["id"], "status": a["status"]} for a in ep["pesquisa"]["afirmacoes"]],
        "nao_verificado_por_maquina": [
            "naturalidade e pronúncia da narração (exige ouvir)", "fidelidade científica final (exige revisão humana das fontes)",
            "qualidade narrativa, humor e ritmo editorial", "leitura da capa no recorte da grade do perfil, no celular"],
    }
    render.salvar_json(qa_final, rep / "QA_FINAL.json")
    print(f"QA técnico: {geral} (vídeo {qv['resultado']}, textos {qt['resultado']}, manifesto {qm['resultado']})", flush=True)
    for p in qv["problemas"] + qt["problemas"] + qm["problemas"]:
        print("  PROBLEMA:", p, flush=True)
    for a in qv["avisos"] + qm["avisos"]:
        print("  aviso:", a, flush=True)
    return {"video": video, "capa": capa, "qa": qa_final, "manifesto": manifesto}
