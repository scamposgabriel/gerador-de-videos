"""Produção no modo `composicao`: contratos → voz → linha do tempo → segmentos (cache/retomada) → mixagem → QA → entrega.

Escreve `output/status.json` (andamento) e `reports/historico.jsonl` (uma linha por produção): contratos simples, sem
interface gráfica, para um painel externo ler. Nada é publicado.
"""
import asyncio
import datetime as dt
import json
import shutil
import subprocess
from pathlib import Path

from . import __version__, composition
from .assets import registry
from .audio import mix, mix_tracks, sfx, sfx_cinema, tts
from .pipeline import carregar
from .qa import composition_qa, manifest_qa
from .renderer import segments
from .shared.config import ler_yaml, mesclar, plataforma, producao
from .shared.contracts import ContratoInvalido
from .shared.paths import RAIZ, ffmpeg, pasta_trabalho, sha256
from .shared.project import marca_dir, projeto_de, relativo_ao

MODOS = ("preview", "homologacao", "producao")


def agora() -> str:
    return dt.datetime.now().astimezone().isoformat(timespec="seconds")


def salvar_json(obj, arq: Path):
    arq.parent.mkdir(parents=True, exist_ok=True)
    tmp = arq.with_name(arq.name + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=str), encoding="utf-8")
    tmp.replace(arq)


def dados_marca(nome: str, projeto: Path) -> tuple[dict, Path]:
    pasta = marca_dir(projeto, nome)
    m = ler_yaml(pasta / "marca.yaml")
    base = f"/brand/{pasta.name}"
    rig_arq = pasta / "personagem.yaml"
    return {
        "id": pasta.name, "nome": m["nome"], "cores": m.get("cores", {}), "fundo_claro": m.get("fundo_claro"),
        "fundo_escuro": m.get("fundo_escuro"), "base_url": base, "poses_url": f"{base}/{m.get('poses_pasta', 'poses')}",
        "prefixo_pose": m.get("prefixo_pose", ""), "extensao_pose": m.get("extensao_pose", "png"),
        "tamanho_pose": m.get("tamanho_pose"), "retrato_url": f"{base}/{m['retrato']}" if m.get("retrato") else "",
        "fonte_url": f"{base}/{m['fonte']}" if m.get("fonte") else "", "maos": m.get("maos", {}),
        "personagem": ler_yaml(rig_arq) if rig_arq.is_file() else {},
    }, pasta


def preparar(pasta: Path, formato: str | None = None, modo: str = "producao", params: dict | None = None,
             refazer_vozes: bool = False) -> dict:
    """Valida os contratos, gera/recupera a narração e monta a linha do tempo."""
    pasta = Path(pasta).resolve()
    ep = carregar(pasta)
    story, roteiro = ep["storyboard"], ep["roteiro"]
    erros = composition.validar_cenas(story, pasta)
    if erros:
        raise ContratoInvalido("\n  - ".join(["storyboard (composicao):"] + erros))
    projeto = projeto_de(pasta)
    plat = plataforma(formato or story["plataforma"])
    base = producao(story.get("producao"))
    if modo not in MODOS:
        raise ValueError(f"modo deve ser um de {MODOS}")
    prod = mesclar(base, base.get("modos", {}).get(modo, {}))
    plat["fps"] = prod["fps"] if modo == "preview" else base.get("fps", plat["fps"])
    marca, marca_pasta = dados_marca(ep["briefing"]["marca"], projeto)
    prod["montagens"] = {"episode": pasta / "scenes", "assets": pasta / "assets", "engine": RAIZ / "engine",
                         "brand": marca_pasta.parent, "node_modules": RAIZ / "node_modules"}
    if not all((RAIZ / "node_modules" / x).is_dir() for x in ("three", "@fontsource-variable/inter")):
        raise RuntimeError("Three.js ou a fonte padrão não instalados: rode `npm ci` na raiz do motor")
    audios = tts.sintetizar_cenas(roteiro["voz"], roteiro["cenas"], pasta / "assets" / "narracao", refazer_vozes)
    if params:                                  # variantes (ex.: com/sem camada de boca) sem duplicar o episódio
        for c in story["cenas"]:
            c["params"] = {**c.get("params", {}), **params}
    dados = {"plataforma": plat, "marca": marca, "storyboard": story, "titulo": roteiro["titulo"]}
    TL = composition.construir(roteiro, story, audios, dados)
    return {"pasta": pasta, "projeto": projeto, "ep": ep, "plat": plat, "prod": prod, "audios": audios, "TL": TL,
            "marca_pasta": marca_pasta, "modo": modo}


def _nomes(story: dict, formato: str, padrao: str, modo: str, variante: str | None, ext: str) -> str:
    base = Path(story["entrega"]["video" if ext == ".mp4" else "capa"]).stem
    partes = [base]
    if formato != padrao:
        partes.append(formato)
    if variante:
        partes.append(variante)
    if modo != "producao":
        partes.append(modo)
    return " - ".join(partes) + ext


def _faixas_de_audio(p: dict, eventos: list[dict], trab: Path) -> dict:
    TL, story = p["TL"], p["ep"]["storyboard"]
    voz = trab / "narracao.wav"
    mix.narracao([{**c, "ini": c["voz_ini"]} for c in TL["cenas"]], p["audios"], TL["total"], voz)
    cfg = story.get("audio", {})
    efx = amb = mus = None
    # "__musica" não é um efeito: são as seções de trilha que as cenas 3D pedem (usadas só com audio.trilha: cinema)
    secoes = [s for e in eventos if e["som"] == "__musica" for s in e["secoes"]]
    eventos = [e for e in eventos if e["som"] != "__musica"]
    if cfg.get("efeitos"):
        efx = trab / "efeitos.wav"
        sfx.faixa([e for e in eventos if e["t"] < TL["total"]], TL["total"], efx)
    if cfg.get("trilha") == "cinema":
        mus = trab / "trilha.wav"
        sfx_cinema.trilha(secoes or [[0, TL["total"], "suspense"]], TL["total"], mus)
    if cfg.get("ambiencia"):
        amb = trab / "ambiencia.wav"
        sfx.faixa([{"t": a["de"], "som": "ambiente", "dur": a["ate"] - a["de"], "vol": a.get("vol", 1.0)} for a in cfg["ambiencia"]],
                  TL["total"], amb)
    final = trab / "mix.wav"
    a = p["prod"]["audio"]
    # a trilha sintetizada já sai baixa (-23 dB RMS): o ganho padrão da faixa de música (-16 dB) a deixaria inaudível
    ganhos = {"musica": -6.0, **(cfg.get("ganhos") or {})} if mus else cfg.get("ganhos")
    info = mix_tracks.mixar(voz, final, TL["total"], efeitos=efx, ambiencia=amb, musica=mus, ganhos=ganhos,
                            lufs=a["lufs_alvo"], pico=a["pico_max_dbfs"])
    return {"mix": final, "voz": info["stem_voz"], "fundo": info["stem_fundo"], "info": info}


def produzir(pasta: Path, *, formato: str | None = None, modo: str = "producao", de: float = 0.0, ate: float | None = None,
             cena: str | None = None, faixas: int | None = None, variante: str | None = None, params: dict | None = None,
             refazer_vozes: bool = False, com_qa: bool = True) -> dict:
    p = preparar(pasta, formato, modo, params, refazer_vozes)
    pasta, TL, plat, prod = p["pasta"], p["TL"], p["plat"], p["prod"]
    story, brief = p["ep"]["storyboard"], p["ep"]["briefing"]
    if cena:
        c = next((c for c in TL["cenas"] if c["cena"] == cena), None)
        if not c:
            raise ContratoInvalido(f"cena '{cena}' não existe (há: {', '.join(c['cena'] for c in TL['cenas'])})")
        de, ate = c["ini"], c["fim"]
    parcial = de > 0 or (ate is not None and ate < TL["total"])
    out = pasta / "output"
    out.mkdir(exist_ok=True)
    trab = pasta_trabalho(f"{brief['id']}-{plat['nome']}-{modo}" + (f"-{variante}" if variante else ""))
    status_arq = out / "status.json"
    status = {"episodio": brief["id"], "formato": plat["nome"], "modo": modo, "variante": variante, "iniciado_em": agora(),
              "configuracao": {k: prod.get(k) for k in ("motor", "perfil_webgl", "preset", "crf", "escala", "segmento_s", "faixas_paralelas")} | {"fps": plat["fps"]}}

    def andamento(feitos, total, estado):
        salvar_json({**status, "estado": estado, "quadros_prontos": feitos, "quadros_total": total,
                     "progresso": round(feitos / total, 4), "atualizado_em": agora()}, status_arq)

    salvar_json(TL, out / "linha_do_tempo.json")
    digital = segments.impressao_digital(TL, pasta, p["marca_pasta"])
    cache = out / ".cache" / f"{plat['nome']}-{modo}" if not variante else out / ".cache" / f"{plat['nome']}-{modo}-{variante}"
    print(f"{brief['id']}: {TL['total']:.2f} s, {plat['largura']}x{plat['altura']} @ {plat['fps']} q/s, modo {modo}", flush=True)
    so_img = trab / "so_imagem.mp4"
    r = asyncio.run(segments.render(pasta / "scenes" / story["pagina"], TL, plat, prod, so_img, cache, digital,
                                    de=de, ate=ate, faixas=faixas, progresso=andamento))
    print(f"  imagem: {r['quadros_renderizados']} quadros novos, {r['segmentos_reaproveitados']}/{r['segmentos']} segmentos do cache, {r['segundos']} s", flush=True)
    audio = _faixas_de_audio(p, r["eventos"], trab)
    nome = _nomes(story, plat["nome"], story["plataforma"], modo, variante, ".mp4")
    if parcial:
        trecho = cena or "{:.0f}-{:.0f}s".format(de, ate or TL["total"])
        nome = f"trecho - {trecho} - {plat['nome']}.mp4"
        corte = trab / "mix_corte.wav"
        subprocess.run([ffmpeg(), "-y", "-v", "error", "-ss", f"{de:.4f}", "-i", str(audio["mix"]), "-t",
                        f"{r['quadros'] / plat['fps']:.4f}", str(corte)], check=True)
        audio["mix"] = corte
    local = trab / "final.mp4"
    mix_tracks.juntar(so_img, audio["mix"], local, r["quadros"] / plat["fps"])
    destino = out / nome
    shutil.copyfile(local, destino)
    segments.limpar(cache)
    print(f"  pronto: {destino}", flush=True)
    resultado = {"video": destino, "render": r, "preparo": p, "audio": audio}
    if parcial or not com_qa:
        return resultado

    capa = out / _nomes(story, plat["nome"], story["plataforma"], modo, variante, ".png")
    asyncio.run(_capa(p, capa, trab))
    rep = pasta / "reports"
    sufixo = "" if (plat["nome"] == story["plataforma"] and not variante and modo == "producao") else \
        "_" + "_".join(x for x in (plat["nome"], variante, modo if modo != "producao" else None) if x)
    qa = composition_qa.verificar(p, destino, r, audio)
    manifesto = _manifesto(p, r, destino, capa, qa, variante)
    qm = manifest_qa.verificar(manifesto, raiz=p["projeto"])
    erros_assets = manifesto.pop("_erros_assets")
    qm["problemas"] += erros_assets
    if qm["problemas"]:
        qm["resultado"] = "REPROVADO"
        qa["tecnico"]["resultado"] = "REPROVADO"
        qa["tecnico"]["problemas"] += qm["problemas"]
    qa["manifesto"] = qm
    manifesto["status"]["qa"] = f"técnico {qa['tecnico']['resultado'].lower()}; artístico: {qa['artistico']['resultado'].lower()}"
    salvar_json(qa, rep / f"QA_FINAL{sufixo}.json")
    salvar_json(manifesto, rep / f"manifest{sufixo}.json")
    rep.mkdir(exist_ok=True)
    with open(rep / "historico.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps({"em": agora(), "formato": plat["nome"], "modo": modo, "variante": variante, "video": destino.name,
                            "sha256": sha256(destino), "tecnico": qa["tecnico"]["resultado"], "artistico": qa["artistico"]["resultado"],
                            "segundos_render": r["segundos"], "versao_motor": __version__}, ensure_ascii=False) + "\n")
    salvar_json({**status, "estado": "concluido", "progresso": 1.0, "atualizado_em": agora(),
                 "arquivos": {"video": relativo_ao(p["projeto"], destino), "capa": relativo_ao(p["projeto"], capa),
                              "qa": relativo_ao(p["projeto"], rep / f"QA_FINAL{sufixo}.json"),
                              "manifesto": relativo_ao(p["projeto"], rep / f"manifest{sufixo}.json")},
                 "qa": {"tecnico": qa["tecnico"]["resultado"], "artistico": qa["artistico"]["resultado"]}}, status_arq)
    for dim in ("tecnico", "visual", "audio", "editorial"):
        d = qa[dim]
        print(f"  QA {dim}: {d['resultado']}", flush=True)
        for x in d.get("problemas", []):
            print(f"    PROBLEMA: {x}", flush=True)
        for x in d.get("avisos", []):
            print(f"    aviso: {x}", flush=True)
    return {**resultado, "capa": capa, "qa": qa, "manifesto": manifesto}


async def _capa(p: dict, destino: Path, trab: Path):
    from playwright.async_api import async_playwright
    prod = {**p["prod"], "escala": 1.0}
    async with async_playwright() as pw:
        nav, _, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], prod)
        await pg.evaluate("window.render(-1)" if p["ep"]["storyboard"]["capa"].get("modulo") else f"window.render({p['ep']['storyboard']['capa'].get('instante_s', 1.2)})")
        await pg.screenshot(path=str(destino))
        await nav.close()


def fotos(pasta: Path, instantes: list[float], formato: str | None = None, params: dict | None = None,
          destino: Path | None = None, escala: float = 1.0) -> list[Path]:
    from playwright.async_api import async_playwright
    p = preparar(pasta, formato, "producao", params)
    out = destino or p["pasta"] / "output" / "fotos" / p["plat"]["nome"]
    out.mkdir(parents=True, exist_ok=True)

    async def run():
        feitos = []
        async with async_playwright() as pw:
            nav, _, pg, _ = await segments.abrir_pagina(pw, p["pasta"] / "scenes" / "storyboard.yaml", p["TL"], p["plat"], {**p["prod"], "escala": escala})
            for t in instantes:
                await pg.evaluate("t => window.render(t)", t)
                arq = out / ("capa.png" if t < 0 else f"foto_{t:06.2f}.png")
                await pg.screenshot(path=str(arq))
                feitos.append(arq)
            await nav.close()
        return feitos
    return asyncio.run(run())


def folha(pasta: Path, formato: str | None = None, quadros: int = 12, colunas: int = 6, params: dict | None = None,
          instantes: list[float] | None = None) -> Path:
    """Folha de contato: quadros representativos lado a lado (para olhar enquadramento e ritmo de uma vez)."""
    p = preparar(pasta, formato, "producao", params)
    total = p["TL"]["total"]
    ts = instantes or [round((i + 0.5) * total / quadros, 2) for i in range(quadros)]
    tmp = pasta_trabalho(f"folha-{p['ep']['briefing']['id']}-{p['plat']['nome']}")
    for a in tmp.glob("*.png"):
        a.unlink()
    arqs = fotos(pasta, ts, formato, params, destino=tmp)
    destino = p["pasta"] / "output" / f"folha - {p['plat']['nome']}.png"
    destino.parent.mkdir(exist_ok=True)
    linhas = -(-len(arqs) // colunas)
    larg = 360 if p["plat"]["altura"] > p["plat"]["largura"] else 640
    lista = tmp / "lista.txt"
    lista.write_text("".join(f"file '{a.as_posix()}'\nduration 1\n" for a in arqs), encoding="utf-8")
    subprocess.run([ffmpeg(), "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", str(lista), "-vf",
                    f"scale={larg}:-1,tile={colunas}x{linhas}:padding=6:color=white", "-frames:v", "1", str(destino)], check=True)
    return destino


PROVEDORES_DE_VOZ = {
    "edge": ("Microsoft Edge TTS via edge-tts", "serviço não oficial, sem SLA; o texto da fala é enviado à Microsoft"),
    "piper": ("Piper TTS local (piper-tts, GPL-3.0)", "voz sintetizada na própria máquina"),
    "windows": ("voz do Windows (offline)", "voz sintetizada na própria máquina; tempo das palavras ESTIMADO"),
    "arquivo": ("narração importada", "áudio fornecido no episódio"),
}


def _versao(pacote_json: Path) -> str | None:
    return json.loads(pacote_json.read_text(encoding="utf-8")).get("version") if pacote_json.is_file() else None


def _descricao_da_producao(p: dict, r: dict, qa: dict) -> dict:
    """O que foi produzido e como: modo, formato, cenas, câmera, luz, som, voz, parâmetros e checagens."""
    ep, plat, prod, TL = p["ep"], p["plat"], p["prod"], p["TL"]
    story, voz = ep["storyboard"], ep["roteiro"]["voz"]
    cfg_audio = story.get("audio", {})
    vozes = {c["id"]: {**voz, **(c.get("voz") or {})} for c in ep["roteiro"]["cenas"]}
    cameras = qa.get("visual", {}).get("cameras", [])
    return {
        "modo": p["modo"], "motor": "composicao",
        "orientacao": "vertical" if plat["altura"] > plat["largura"] else "horizontal" if plat["largura"] > plat["altura"] else "quadrado",
        "resolucao": [plat["largura"], plat["altura"]], "fps": plat["fps"], "duracao_s": TL["total"],
        "tipos_de_cena": sorted({c["tecnica"] for c in TL["cenas"]}),
        "recursos_visuais": sorted({c["modulo"] for c in TL["cenas"]}),
        "personagens": sorted({c["quem"] for c in TL["cenas"] if c.get("quem")}),
        "mundos_3d": [{"cenas": x["cenas"], "motor": x.get("motor"), "planos_de_camera": len(x.get("planos", [])),
                       "luzes": x.get("luzes", []), "atores": x.get("atores", [])} for x in cameras],
        "audio": {"efeitos": bool(cfg_audio.get("efeitos")), "sons_usados": sorted({e["som"] for e in r.get("eventos", []) if e["som"] != "__musica"}),
                  "trilha": cfg_audio.get("trilha") or None, "ambiencia": bool(cfg_audio.get("ambiencia"))},
        "narracao": [{"cena": c["cena"], "provedor": vozes[c["id"]]["provedor"], "voz": vozes[c["id"]].get("nome"),
                      "tempo_das_palavras": "estimado" if c.get("palavras_estimadas") else "medido ou alinhado"} for c in TL["cenas"]],
        "sincronia_labial": "visemas por grafema (pt-BR); ver cenas[].lipsync",
        "render": {"faixas_paralelas": r.get("faixas"), "perfil_webgl": prod.get("perfil_webgl"), "preset": prod.get("preset"),
                   "crf": prod.get("crf"), "escala": prod.get("escala"), "densidade": prod.get("densidade"), "webgl": r.get("webgl")},
        "dependencias": {"three": _versao(RAIZ / "node_modules" / "three" / "package.json"),
                         "inter": _versao(RAIZ / "node_modules" / "@fontsource-variable" / "inter" / "package.json"),
                         "navegador": r.get("navegador")},
        "checagens_de_qa": sorted(k for k in qa if k != "manifesto"),
    }


def _manifesto(p: dict, r: dict, video: Path, capa: Path, qa: dict, variante: str | None) -> dict:
    ep, plat, proj = p["ep"], p["plat"], p["projeto"]
    brief, voz = ep["briefing"], ep["roteiro"]["voz"]
    arquivos, erros = registry.entradas(ep["assets"]["itens"], raiz=proj)
    gerados = [{"caminho": relativo_ao(proj, a), "tipo": t, "sha256": sha256(a), "origem": f"renderizado por este motor (v{__version__})",
                "licenca": "propriedade do autor do episódio"} for a, t in ((video, "video-final"), (capa, "capa"))]
    usadas = []
    for c in ep["roteiro"]["cenas"]:
        v = {**voz, **(c.get("voz") or {})}
        if (v["provedor"], v.get("nome", "-")) not in usadas:
            usadas.append((v["provedor"], v.get("nome", "-")))
    narracao = [{"etapa": "narracao", "provedor": PROVEDORES_DE_VOZ.get(prov, (prov, ""))[0], "modelo": nome,
                 "observacao": PROVEDORES_DE_VOZ.get(prov, (prov, ""))[1]} for prov, nome in usadas]
    return {
        "id_episodio": brief["id"], "tema": brief["tema"], "idioma": brief["idioma"], "plataforma": plat["nome"],
        "atende": plat.get("atende", [plat["nome"]]), "variante": variante,
        "dimensoes": {"largura": plat["largura"], "altura": plat["altura"]}, "fps": plat["fps"],
        "duracao_s": qa["tecnico"]["medidas"].get("duracao_s", p["TL"]["total"]),
        "arquivos": gerados + arquivos,
        "cenas": [{"cena": c["cena"], "tecnica": c["tecnica"], "ini": c["ini"], "fim": c["fim"], "lipsync": c["lipsync"]} for c in p["TL"]["cenas"]],
        "descricao_producao": _descricao_da_producao(p, r, qa),
        "provedores": [
            *narracao,
            {"etapa": "efeitos", "provedor": "sintetizados pelo motor", "modelo": "numpy", "observacao": "sem amostras de terceiros"},
            {"etapa": "render", "provedor": f"Playwright + {r.get('navegador')} + Three.js + FFmpeg", "modelo": f"motor v{__version__}",
             "observacao": f"WebGL: {r.get('webgl')}"},
        ],
        "custos_externos": [{"servico": "nenhum serviço pago usado", "valor": "0"}],
        "status": {"producao": "renderizado", "qa": "pendente"},
        "gerado_em": agora(), "versao_motor": __version__, "_erros_assets": erros,
    }
