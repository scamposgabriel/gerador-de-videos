"""Contratos entre os módulos (briefing → pesquisa → roteiro → storyboard → assets → render → QA → entrega).

Cada contrato é um esquema pequeno e explícito. `validar(nome, dados)` devolve a lista de erros (vazia = válido);
`exigir(nome, dados)` levanta ContratoInvalido. Sem dependência externa: as regras ficam legíveis aqui mesmo.
Tipos: str, int, float, bool, list, dict; "num" = int ou float; sufixo "?" = opcional; [esquema] = lista de itens.
"""

NUM = (int, float)

ESQUEMAS = {
    "briefing": {
        "id": str, "titulo": str, "tema": str, "nicho": str, "publico": str, "objetivo": str, "idioma": str,
        "plataformas": [str], "duracao_alvo_s": [NUM], "marca": str, "musica_de_fundo": bool, "restricoes?": [str],
    },
    "pesquisa": {
        "episodio": str,
        "afirmacoes": [{"id": str, "texto": str, "status": str, "fontes": [{"titulo": str, "url": str, "observacao?": str}]}],
        "limitacoes?": [str],
    },
    "roteiro": {
        "episodio": str, "titulo": str,
        "voz": {"provedor": str, "nome?": str, "ritmo?": str, "respiro_ms?": int, "idioma?": str, "pronuncia?": dict},
        "cenas": [{"id": str, "cena": str, "objetivo": str, "narracao": str, "texto_tela?": [str], "audio?": str, "quem?": str,
                   "voz?": {"provedor?": str, "nome?": str, "ritmo?": str, "respiro_ms?": int, "idioma?": str, "pronuncia?": dict}}],
    },
    "storyboard": {
        "episodio": str, "plataforma": str, "pagina": str,
        "tempos": {"intro_s": NUM, "folga_s": NUM, "fim_s": NUM},
        "audio": {"musica": bool, "efeitos": bool},
        "cenas": [{"cena": str, "visual": [str], "gatilhos?": [{"palavra": str, "acao": str}], "pausa_depois_s?": NUM}],
        "capa": {"titulo": str, "modulo?": str},
        "producao?": dict, "duracao_s?": NUM, "legendas?": dict,
        "entrega": {"video": str, "capa": str},
        "pausas_intencionais?": [{"de": NUM, "ate": NUM, "motivo": str}],
    },
    "assets": {
        "itens": [{"caminho": str, "tipo": str, "origem": str, "licenca": str, "observacao?": str}],
    },
    "manifesto": {
        "id_episodio": str, "tema": str, "idioma": str, "plataforma": str,
        "dimensoes": {"largura": int, "altura": int}, "fps": int, "duracao_s": NUM,
        "arquivos": [{"caminho": str, "tipo": str, "sha256": str, "origem": str, "licenca": str}],
        "provedores": [{"etapa": str, "provedor": str, "modelo": str, "observacao?": str}],
        "custos_externos": [{"servico": str, "valor": str, "observacao?": str}],
        "status": {"producao": str, "qa": str},
        "gerado_em": str, "versao_motor": str,
    },
}

STATUS_AFIRMACAO = {"verificado", "parcial", "nao_verificado"}


class ContratoInvalido(ValueError):
    pass


def _tipo_ok(v, t):
    if t is bool:
        return isinstance(v, bool)
    if t is int:
        return isinstance(v, int) and not isinstance(v, bool)
    if t == NUM:
        return isinstance(v, NUM) and not isinstance(v, bool)
    return isinstance(v, t)


def _checar(v, esq, onde, erros):
    if isinstance(esq, dict):
        if not isinstance(v, dict):
            erros.append(f"{onde}: esperado objeto, veio {type(v).__name__}")
            return
        for chave, sub in esq.items():
            opc = chave.endswith("?")
            k = chave.rstrip("?")
            if k not in v or v[k] is None:
                if not opc:
                    erros.append(f"{onde}.{k}: obrigatório")
                continue
            _checar(v[k], sub, f"{onde}.{k}", erros)
    elif isinstance(esq, list):
        if not isinstance(v, list):
            erros.append(f"{onde}: esperado lista, veio {type(v).__name__}")
            return
        if not v:
            erros.append(f"{onde}: lista vazia")
        for i, item in enumerate(v):
            _checar(item, esq[0], f"{onde}[{i}]", erros)
    else:
        if not _tipo_ok(v, esq):
            erros.append(f"{onde}: tipo errado ({type(v).__name__})")
        elif isinstance(v, str) and not v.strip():
            erros.append(f"{onde}: texto vazio")


def validar(nome: str, dados) -> list[str]:
    erros: list[str] = []
    _checar(dados, ESQUEMAS[nome], nome, erros)
    if not erros:                                    # regras que não são só de tipo
        if nome == "pesquisa":
            for a in dados["afirmacoes"]:
                if a["status"] not in STATUS_AFIRMACAO:
                    erros.append(f"pesquisa.afirmacoes[{a['id']}].status: use {sorted(STATUS_AFIRMACAO)}")
        if nome == "briefing" and len(dados["duracao_alvo_s"]) != 2:
            erros.append("briefing.duracao_alvo_s: use [mínimo, máximo]")
        if nome == "roteiro":
            if dados["voz"]["provedor"] in ("edge", "piper") and not dados["voz"].get("nome"):
                erros.append("roteiro.voz.nome: obrigatório para este provedor")
            for c in dados["cenas"]:
                v = {**dados["voz"], **(c.get("voz") or {})}
                if c.get("voz") and v["provedor"] in ("edge", "piper") and not v.get("nome"):
                    erros.append(f"roteiro.cenas[{c['id']}].voz.nome: obrigatório para este provedor")
            ids = [c["id"] for c in dados["cenas"]]
            if len(set(ids)) != len(ids):
                erros.append("roteiro.cenas: ids repetidos")
        if nome == "storyboard":
            for p in dados.get("pausas_intencionais", []):
                if p["ate"] <= p["de"]:
                    erros.append(f"storyboard.pausas_intencionais: 'ate' deve ser maior que 'de' ({p})")
    return erros


def exigir(nome: str, dados):
    erros = validar(nome, dados)
    if erros:
        raise ContratoInvalido(f"contrato '{nome}' inválido:\n  - " + "\n  - ".join(erros))
    return dados


def cruzar_roteiro_storyboard(roteiro: dict, storyboard: dict) -> list[str]:
    """Toda cena do roteiro precisa de instrução no storyboard (e vice-versa)."""
    a = {c["cena"] for c in roteiro["cenas"]}
    b = {c["cena"] for c in storyboard["cenas"]}
    erros = [f"cena '{c}' está no roteiro mas não no storyboard" for c in sorted(a - b)]
    erros += [f"cena '{c}' está no storyboard mas não no roteiro" for c in sorted(b - a)]
    return erros
