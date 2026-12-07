# Relatório de testes — integração v0.5 (cinema 3D no modo composição)

Estado em 07/12/2026, branch `feature/integracao-engine-v05`. Cobre a integração (checkpoint 4). Skills, agentes e os
exemplos genéricos restantes ainda não foram feitos e não estão testados.

## Ambiente medido

Windows 11, Python 3.12.10, FFmpeg 9.1, Edge 158, i5-9400F, RTX 2060 (4 GB), Three.js 0.180.0. Sem Node.
`HF_HUB_OFFLINE=1` e cache vazio do Hugging Face: nenhum modelo foi baixado nem usado.

Comando: `python -m pytest tests creative-intelligence/tests -q -rs`

## Aprovados

| Execução | Aprovados | Pulados | Reprovados |
|---|---|---|---|
| Antes da integração (linha de base) | 87 | 2 | 0 |
| Depois da integração | 100 | 2 | 0 |

A diferença são os testes de `tests/test_cinema3d.py`. Os testes que já existiam não foram alterados.

| O que os testes novos conferem | Tipo |
|---|---|
| Quais cenas formam um mundo contínuo | unitário |
| Chave de cache: mudar a 1ª fala regrava o grupo; mudar uma cena 2D distante não | contrato do cache |
| Transição dentro do grupo, trilha desconhecida e voz por cena inválida são erros | contrato YAML |
| 23 sons novos determinísticos, sem substituir os antigos; trilha em seções | áudio |
| Voz por cena e tempos estimados de palavra (a síntese é um dublê neste teste) | unitário |
| Voz do Windows gera áudio de verdade | áudio, só Windows |
| Validação de câmera vira problema ou aviso no QA | QA |
| O mundo monta uma vez e o mesmo instante não depende da ordem | render real no navegador, GPU |
| 1 faixa e 2 faixas: mesmos quadros (média < 1/255 por quadro) e áudio idêntico | montagem por partes, render real |
| Vídeo completo com trilha: quadros, QA e manifesto | integração, render real |

## Exemplo `episodes/exemplo-cinema3d` (render real, fora do pytest)

| Formato | Duração | QA técnico, visual, áudio, editorial | Imagem |
|---|---|---|---|
| 1080×1920, 30 q/s | 21,6 s | aprovado | 650 quadros em 62 s (2 faixas, sem cache) |
| 1920×1080, 30 q/s | 21,6 s | aprovado | 540 quadros novos em 67 s (2 segmentos do cache) |

Avisos que permanecem: fala × roteiro **não verificada** (reconhecedor offline) e uma fala com 1,78 palavra/s.
O QA artístico é sempre humano e **não foi feito**.

Defeitos achados olhando os quadros, que o QA não apontou: letreiro sobre a cabeça no horizontal e título escuro em fundo
escuro. Os dois foram corrigidos. O QA não confere letreiros contra rostos nem contraste.

## Não executados

- `tests/js/libs.test.mjs`: precisa de Node, que não está instalado.
- Linux e macOS: nada foi rodado neles.
- Perfil CPU (SwiftShader) com o motor cinema 3D.
- Voz Edge TTS por cena com rede.
- Vídeo longo (minutos) com o motor cinema 3D.

## Bloqueados por dependências

- Conferência de PNG (`tests/test_composicao.py`): sem Pillow (já era pulado na linha de base).
- Igualdade byte a byte: o teste só vale no macOS (já era pulado na linha de base).
- Gerar o pacote (`pip wheel`) para confirmar que `tts_windows.ps1` e `web/cinema3d/*.js` vão junto: sem `setuptools` no
  ambiente. As regras estão em `pyproject.toml`, mas **não foram verificadas**.
- Conferência da fala pelo faster-whisper: modelo não usado de propósito.

## Exigem GPU ou recursos específicos

- Os três testes de render do `test_cinema3d.py` pedem `perfil_webgl: gpu`. Sem GPU o comportamento não foi medido.
- Testes marcados `navegador` precisam de Edge ou Chromium do Playwright e dos pacotes do `npm` em `node_modules`.
- O teste da voz do Windows é pulado em outros sistemas ou sem voz em português.
