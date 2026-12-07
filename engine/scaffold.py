"""Criação de episódios do modo `composicao` e do storyboard a partir do roteiro. Nunca sobrescreve arquivo existente."""
from pathlib import Path

import yaml

from . import composition
from .pipeline import carregar
from .shared.config import ler_yaml
from .shared.contracts import ContratoInvalido, exigir
from .shared.project import marca_dir, projeto_de

CENA = """// Módulo de cena: render(t) depende SÓ de t. Veja docs/07_MODO_COMPOSICAO.md.
import { el, title } from "/engine/web/lib/d2.js";

export default async function (ctx) {
  const { W, vertical } = ctx.layout;
  el("div", "position:absolute;inset:0;background:var(--fundo)", "", ctx.root);
  const head = title(ctx.root, ctx.cena.texto_tela?.[0] || ctx.cena.cena, { x: 40, y: vertical ? 300 : 120, w: W - 80, size: 100, t0: ctx.ini });
  ctx.subject("título", head.el);
  return { render(t) { head.update(t); } };
}
"""


def _gravar(arq: Path, texto: str, criados: list[Path]):
    if arq.exists():
        return
    arq.parent.mkdir(parents=True, exist_ok=True)
    arq.write_text(texto, encoding="utf-8")
    criados.append(arq)


def _yaml(dados: dict) -> str:
    return yaml.safe_dump(dados, allow_unicode=True, sort_keys=False, width=120)


def storyboard(pasta: Path) -> list[Path]:
    """Gera scenes/storyboard.yaml e um módulo por cena a partir de scripts/roteiro.yaml (rascunho para dirigir à mão)."""
    pasta = Path(pasta)
    roteiro = exigir("roteiro", ler_yaml(pasta / "scripts" / "roteiro.yaml"))
    criados: list[Path] = []
    cenas = []
    for i, c in enumerate(roteiro["cenas"]):
        cena = {"cena": c["cena"], "tecnica": "2d", "modulo": f"{c['cena']}.js", "visual": [c["objetivo"]]}
        if i:
            cena["transicao"] = {"tipo": "fade", "dur": 0.4}
        cenas.append(cena)
        _gravar(pasta / "scenes" / cena["modulo"], CENA, criados)
    _gravar(pasta / "scenes" / "storyboard.yaml", _yaml({
        "episodio": roteiro["episodio"], "plataforma": "vertical_universal", "pagina": "compositor",
        "producao": {"motor": "composicao", "fps": 60},
        "tempos": {"intro_s": 0.15, "folga_s": 0.3, "fim_s": 0.6},
        "audio": {"musica": False, "efeitos": True},
        "cenas": cenas,
        "capa": {"titulo": roteiro["titulo"], "instante_s": 1.0},
        "entrega": {"video": f"{roteiro['episodio']}.mp4", "capa": f"{roteiro['episodio']} - capa.png"},
    }), criados)
    return criados


def novo(pasta: Path, marca: str, titulo: str | None = None) -> list[Path]:
    """Esqueleto de episódio com todos os contratos. A pesquisa nasce como 'nao_verificado' de propósito."""
    pasta = Path(pasta).resolve()
    marca_dir(projeto_de(pasta), marca)                       # falha cedo se a marca não existir
    nome = pasta.name
    titulo = titulo or nome.replace("-", " ").capitalize()
    criados: list[Path] = []
    _gravar(pasta / "briefing" / "briefing.yaml", _yaml({
        "id": nome, "titulo": titulo, "tema": titulo, "nicho": "a definir", "publico": "a definir", "objetivo": "a definir",
        "idioma": "pt-BR", "plataformas": ["vertical_universal"], "duracao_alvo_s": [8, 60], "marca": marca,
        "musica_de_fundo": False}), criados)
    _gravar(pasta / "research" / "pesquisa.yaml", _yaml({
        "episodio": nome, "afirmacoes": [{"id": "A1", "texto": "substitua pela afirmação do roteiro", "status": "nao_verificado",
                                          "fontes": [{"titulo": "a preencher", "url": "a preencher"}]}]}), criados)
    _gravar(pasta / "scripts" / "roteiro.yaml", _yaml({
        "episodio": nome, "titulo": titulo, "voz": {"provedor": "edge", "nome": "pt-BR-AntonioNeural", "ritmo": "+0%"},
        "cenas": [{"id": "01", "cena": "abertura", "objetivo": "gancho", "narracao": "Escreva aqui a primeira fala.",
                   "texto_tela": [titulo]}]}), criados)
    _gravar(pasta / "assets" / "assets.yaml", _yaml({"itens": [{
        "caminho": f"brand/{marca}/marca.yaml", "tipo": "marca", "origem": "marca do projeto", "licenca": "a conferir"}]}), criados)
    (pasta / "reports").mkdir(exist_ok=True)
    return criados + storyboard(pasta)


def validar(pasta: Path) -> dict:
    """Confere os contratos sem gerar voz nem renderizar."""
    pasta = Path(pasta).resolve()
    ep = carregar(pasta)
    story = ep["storyboard"]
    erros, avisos = [], []
    if (story.get("producao") or {}).get("motor") == "composicao":
        erros += composition.validar_cenas(story, pasta)
    elif not (pasta / "scenes" / story["pagina"]).is_file():
        erros.append(f"página não encontrada: scenes/{story['pagina']}")
    projeto = projeto_de(pasta)
    try:
        marca_dir(projeto, ep["briefing"]["marca"])
    except FileNotFoundError as e:
        erros.append(str(e))
    for item in ep["assets"]["itens"]:
        if not (projeto / item["caminho"]).is_file():
            avisos.append(f"asset ainda não existe: {item['caminho']}")
    avisos += [f"afirmação não verificada: {a['id']}" for a in ep["pesquisa"]["afirmacoes"] if a["status"] == "nao_verificado"]
    if erros:
        raise ContratoInvalido("episódio inválido:\n  - " + "\n  - ".join(erros))
    return {"episodio": ep["briefing"]["id"], "cenas": [c["cena"] for c in story["cenas"]], "avisos": avisos}
