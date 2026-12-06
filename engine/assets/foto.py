"""Interface da skill de FOTO (geração e edição de imagens) — preparada, SEM geração paga nesta versão.

Plano (ver .claude/skills/foto/SKILL.md): pedido estruturado → prompt → API OFICIAL (Google Gemini API, modelos de imagem) →
arquivo + manifesto (modelo, prompt, referências, custo real informado pela fatura/console, aprovação humana).
Proibido: cookies de sessão, endpoints não oficiais, chave no repositório. Custo: nunca estimado "de cabeça"; o valor só entra
no manifesto depois de conferido na tabela oficial do dia e no faturamento.
"""
from dataclasses import asdict, dataclass, field
from pathlib import Path


@dataclass
class PedidoImagem:
    descricao: str                       # o que a imagem precisa mostrar
    finalidade: str                      # capa, cena, pose nova do personagem...
    proporcao: str = "9:16"
    largura: int = 1080
    altura: int = 1920
    referencias: list[str] = field(default_factory=list)   # caminhos de imagens autorizadas (ex.: poses de personagem)
    restricoes: list[str] = field(default_factory=list)
    modelo: str | None = None            # escolhido pela skill conforme a tarefa
    orcamento_usd: float | None = None   # teto aprovado pelo usuário; None = não gerar


@dataclass
class ResultadoImagem:
    arquivo: Path
    provedor: str
    modelo: str
    prompt: str
    custo_informado_usd: float | None    # só valor conferido; None se não houver
    aprovado_por_humano: bool = False


class ProvedorImagem:
    nome = "base"

    def gerar(self, pedido: PedidoImagem, destino: Path) -> ResultadoImagem:
        raise NotImplementedError


class GoogleGeminiImagem(ProvedorImagem):
    """Provedor oficial planejado. Desligado de propósito nesta versão (gera custo e exige chave)."""
    nome = "google-gemini-api"

    def gerar(self, pedido, destino):
        if pedido.orcamento_usd is None:
            raise PermissionError("geração paga exige orçamento aprovado pelo usuário (orcamento_usd)")
        raise NotImplementedError("POC v0.1: geração de imagem não implementada — ver .claude/skills/foto/SKILL.md")


def manifesto_pedido(pedido: PedidoImagem) -> dict:
    return {"pedido": asdict(pedido), "status": "planejado (sem geração)"}
