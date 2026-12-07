# Exemplos reproduzíveis

Todos são fictícios ou falam do próprio motor, usam a marca genérica `orbi` e geram cenário, personagens, sons e trilha por
código: não há mídia no repositório. Instalação em `docs/08_CLAUDE_CODE_E_CODEX.md`.

**Voz:** os roteiros usam `provedor: windows` (offline). Em macOS ou Linux troque o campo `voz` do `roteiro.yaml`, por
exemplo por `{provedor: edge, nome: pt-BR-FranciscaNeural, idioma: pt-BR}` (precisa de internet).

**Tempos medidos** em 07/12/2026: Windows 11, i5-9400F, RTX 2060, Edge 158, sem cache. Em outra máquina serão diferentes.

| # | Exemplo | Comando | Resultado esperado (medido) | Teste |
|---|---|---|---|---|
| 1 | Short 2D | `python -m engine episodio episodes/exemplo-short-2d` | MP4 1080×1920, 16,1 s, QA aprovado; 2 a 3,5 min de imagem (CPU) | `test_exemplos.py` |
| 2 | Short 3D | `python -m engine episodio episodes/exemplo-short-3d` | MP4 1080×1920, 14,9 s, QA aprovado; cerca de 1 min (GPU, 2 faixas) | `test_exemplos.py` |
| 3 | Híbrido 2D/3D | `python -m engine episodio episodes/exemplo-cinema3d` | MP4 21,6 s: cartões 2D e mundo 3D contínuo; cerca de 1 min (GPU) | `test_exemplos.py`, `test_cinema3d.py` |
| 4 | Horizontal | `python -m engine episodio episodes/exemplo-cinema3d --formato youtube_longo` | MP4 1920×1080 com layout próprio, QA aprovado | `test_exemplos.py` |
| 5 | Gravação por partes | `python -m engine episodio episodes/exemplo-short-3d --faixas 2` | 11 segmentos em 2 navegadores; rodar `retomar` reaproveita o que não mudou | `test_cinema3d.py`, `test_composicao_navegador.py` |
| 6 | Mixagem cinematográfica | `python -m engine episodio episodes/exemplo-mixagem` | 20 s, cinco climas de trilha; voz 22 dB acima do fundo (mediana), 10 dB nos piores 10% | `test_exemplos.py` |
| 7 | QA automatizado | `python -m engine episodio episodes/exemplo-short-2d --param empurrar=900 --variante defeito` | **Reprova de propósito** (código de saída 1): o número sai do quadro nas 4 cenas; cerca de 4,5 min com o QA (CPU) | `test_exemplos.py` |

**2D é lento sem placa de vídeo.** No perfil CPU (padrão das cenas 2D), 3 s de prévia levaram 67 s nesta máquina; com
`VIDEO_PERFIL_WEBGL=gpu`, 11 s. Com CPU, o `--modo preview` do Short 2D levou cerca de 5 min, mais que a gravação final:
para conferir quadros, prefira `folha`. A GPU não garante quadros idênticos byte a byte.

Os relatórios saem em `episodes/<nome>/reports/` e o vídeo em `episodes/<nome>/output/`. Para ver quadros sem gravar:
`python -m engine folha episodes/<nome>`.

Outros exemplos do repositório: `exemplo-composicao` (personagem 3D em GLB e técnica híbrida, voz Edge), `teste-mini-video`
e `saneamento-10s` (motor clássico 2D, voz Edge).

**O que o QA não vê** (achado olhando os quadros destes exemplos): letreiro sobre um rosto, título sem contraste e um
personagem na frente do assunto principal. Sempre olhe a folha de contato.
