# Licenças, requisitos de máquina e limitações

Levantado em 07/12/2026. **Isto não é parecer jurídico.** Licença de biblioteca não é o mesmo que direito sobre a voz, a
música, a marca ou o conteúdo de um vídeo: confira antes de uso comercial.

Fontes: *metadados* = o que o pacote instalado declara; *arquivo* = LICENSE instalado; *página* = página oficial lida na
data acima; *não verificado* = não conferido.

## Código deste repositório

MIT (`LICENSE` na raiz). Personagens, cenários, efeitos sonoros e trilha do cinema 3D são gerados por esse código.

## Navegador (npm) — copiados para `node_modules`, usados no render

| Pacote | Versão | Licença (arquivo) | Uso | Link | Restrições conhecidas |
|---|---|---|---|---|---|
| three | 0.180.0 | MIT | Cenas 3D | <https://threejs.org/> | manter o aviso de licença ao redistribuir |
| @fontsource-variable/inter | 5.3.1 | OFL-1.1 | Fonte das legendas e letreiros | <https://fontsource.org/fonts/inter> | a fonte não pode ser vendida sozinha; manter a licença |

## Python — base (`requirements.lock`), licença dos metadados

| Pacote | Versão instalada | Licença | Uso | Link |
|---|---|---|---|---|
| playwright | 1.65.2 | Apache-2.0 | controla o navegador | <https://github.com/Microsoft/playwright-python> |
| numpy | 2.5.5 | BSD-3-Clause e outras permissivas | áudio e medidas | <https://numpy.org> |
| PyYAML | 6.0.4 | MIT | contratos | <https://pyyaml.org/> |
| edge-tts | 7.3.1 | **LGPL-3.0** (a página informa também MIT) | voz online | <https://github.com/rany2/edge-tts> |
| aiohttp | 3.14.5 | Apache-2.0 e MIT | usado pelo edge-tts | <https://github.com/aio-libs/aiohttp> |
| certifi | 2026.11.20 | **MPL-2.0** | certificados | <https://github.com/certifi/python-certifi> |
| aiosignal, frozenlist, multidict, propcache, yarl | ver lock | Apache-2.0 | dependências do aiohttp | <https://github.com/aio-libs> |
| aiohappyeyeballs, typing_extensions | ver lock | PSF-2.0 | dependências | <https://github.com/aio-libs/aiohappyeyeballs> |
| greenlet | 3.5.6 | MIT e PSF-2.0 | usado pelo playwright | <https://greenlet.readthedocs.io> |
| attrs, tabulate | ver lock | MIT | utilidades | <https://www.attrs.org/> |
| idna | 3.20 | BSD-3-Clause | dependência | <https://github.com/kjd/idna> |
| colorama | 0.4.6 | BSD (classificador) | terminal no Windows | <https://github.com/tartley/colorama> |

Só para testes: pytest (MIT), pluggy (MIT), iniconfig (MIT), Pygments (BSD-2-Clause), packaging (Apache-2.0 ou BSD-2-Clause).
Na máquina de teste havia pytest 9.0.3 e packaging 26.4 (o lock pede 9.2.0 e 26.3).

## Python — extras opcionais

| Pacote | Versão | Licença | Observação |
|---|---|---|---|
| faster-whisper | 1.2.1 | MIT | conferência da fala |
| ctranslate2 | 4.9.2 | MIT | motor do reconhecedor |
| onnxruntime | 1.32.0 | MIT | dependência |
| tokenizers, huggingface-hub, hf-xet, flatbuffers | ver lock | Apache-2.0 | dependências |
| av (PyAV) | 19.0.2 | BSD-3-Clause no código | **o pacote traz DLLs do FFmpeg com `libx264` e `libx265`, que são GPL**: não redistribua o ambiente junto de produto fechado sem avaliar |
| protobuf, click, fsspec, h11, httpx2, httpcore2 | ver lock | BSD-3-Clause ou MIT | dependências |
| anyio, filelock, truststore | ver lock | MIT | dependências |
| tqdm | 4.70.1 | MPL-2.0 e MIT | dependência |
| pillow | não instalado aqui | MIT-CMU (página) | só `camadas-boca` |
| piper-tts | não instalado aqui | **GPL-3.0-or-later** (página) | voz local experimental, nunca testada |

## Programas externos (não vêm no repositório)

| Programa | Versão testada | Licença | Restrições conhecidas |
|---|---|---|---|
| FFmpeg | 9.1, build "full" de gyan.dev | o build usa `--enable-gpl --enable-version3`: **GPL** | a [página legal](https://ffmpeg.org/legal.html) trata de GPL/LGPL e alerta para patentes de codecs em produto comercial |
| Microsoft Edge | 158 | proprietária | usado o já instalado; não é redistribuído |
| Chromium do Playwright | não usado nesta máquina | não verificado | alternativa em macOS e Linux |
| Vozes do Windows (`provedor: windows`) | pt-BR | **termos de uso comercial não verificados** | confirme na Microsoft antes de publicar com essa voz |

## Modelos e serviços externos

| Item | Situação | Restrições conhecidas |
|---|---|---|
| `Systran/faster-whisper-small` | selo MIT na [página do modelo](https://huggingface.co/Systran/faster-whisper-small); termos do modelo original não verificados | cerca de 460 MB, **baixado sozinho** no primeiro uso |
| Voz Edge (serviço da Microsoft) | usado por uma biblioteca **não oficial**; os termos do serviço não são informados | pode parar sem aviso; envia o texto das falas para fora; **não presuma uso comercial** |
| YouTube Data API (opcional) | [termos](https://developers.google.com/youtube/terms/api-services-terms-of-service) | não dá direito de reproduzir ou distribuir vídeos de terceiros; tem cota |
| Higgsfield, vidIQ (opcionais) | termos não verificados | só com conta própria e autorização |

## Requisitos de máquina

### Medido

Windows 11 Pro, Intel i5-9400F (6 núcleos), 15,9 GB de RAM, RTX 2060 com 4 GB, Python 3.12.10, FFmpeg 9.1, Edge 158.

| Trabalho | Tempo de imagem |
|---|---|
| Cinema 3D, 1080×1920, 650 quadros, GPU, 2 faixas | 62 s |
| Short 3D, 447 quadros, GPU, 2 faixas | 62 s |
| Short 2D, 483 quadros, CPU, 1 faixa | 130 a 196 s |
| Mixagem 2D, 599 quadros, CPU, 1 faixa | 197 s |
| 90 quadros 2D em prévia | CPU 67 s; GPU 11 s |
| Suíte de testes completa | cerca de 8 min |

Disco: `node_modules` 31 MB; a pasta `output/` de um episódio curto ficou entre 8 e 260 MB (inclui o cache de segmentos).
O repositório registra, em `requirements-extras.lock`, testes em macOS arm64; eles não foram repetidos aqui.

**Não medido:** pico de RAM e de VRAM, vídeo longo, 60 q/s no cinema 3D, máquina sem GPU no cinema 3D, Linux.

### Estimado (nunca testado)

- **Mínimo:** 4 núcleos, 8 GB de RAM, 5 GB livres. Para cinema 3D, GPU com WebGL 2 e cerca de 4 GB de VRAM.
- **Recomendado:** 6 núcleos ou mais, 16 GB de RAM, SSD, GPU da classe RTX 2060 ou melhor.

## Limitações conhecidas

As do modo composição estão na tabela e na seção 10 de `docs/07_MODO_COMPOSICAO.md`; o que não foi testado, em
`RELATORIO_TESTES_V05.md`. As principais: determinismo com GPU não é byte a byte; tempos de palavra da voz do Windows são
estimados; o QA não aprova arte nem vê letreiro sobre rosto; um bug herdado na correção automática de câmera foi mantido.
