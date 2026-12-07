# Inventário de módulos do snapshot do motor 3D

Origem: cópia do motor 3D local (pasta de trabalho sem git), sanitizada (ver `SNAPSHOT_3D.md`). Estado de cada módulo:
**Verificado** = exercitado pelo render real do exemplo genérico e pelos testes desta pasta; **Presente, não exercitado** = copiado e
compila, mas nenhum teste automatizado o executa ainda.

## Motor Python (`motor/`)

| Arquivo | Função | Estado |
|---|---|---|
| `animar.py` | Orquestrador: roteiro → vozes → linha do tempo → página 3D (Playwright + Edge) → quadros → FFmpeg; `--fotos`, `--de/--ate`, `--parte K/N`, `--montar N`, `--refazer-vozes` | Verificado (`--fotos`, vídeo inteiro, `--ate`, partes + montagem) |
| `vozes.py` | TTS por fala (cache por id): motores `edge` (online), `elevenlabs` (chave do usuário), `windows` (offline) | `windows` verificado; `edge` e `elevenlabs` presentes, não exercitados |
| `tts_windows.ps1` | Síntese offline com `Windows.Media.SpeechSynthesis` | Verificado |
| `sons_cine.py` | Efeitos e trilha "cinema" sintetizados (sem direitos autorais) e mixagem | Verificado (render do exemplo) |
| `trilha.py` | Efeitos/trilhas sintetizados dos modos antigos (suave, batida, lofi) | Efeitos verificados; estilos de trilha `batida`/`lofi`/`suave` não exercitados |
| `qa.py` | Controle de qualidade do MP4 (resolução, FPS, LUFS, congelamento, quadros repetidos) | Verificado |
| `qa3d.py` | Nota 0–100 técnica e visual, usa `plano_render.json` | Verificado (roda e mede; ver limitações sobre o exemplo) |
| `retencao.py` | Confere BATIDAS/LINHAS do roteiro contra critérios de retenção | Verificado (roda e mede) |
| `qa_audio.py` | Transcreve voz e mixagem com faster-whisper e compara com o roteiro | **Bloqueado**: precisa de modelo não incluído; falha com mensagem clara sem ele |
| `gravar.py`, `camada.js` | Modo tutorial (grava uma página web real com cursor e zoom) | Presente, não exercitado |

## Motor 3D em JavaScript (`motor/motor3d/`, Three.js)

| Arquivo | Função | Estado |
|---|---|---|
| `base.js` | Renderizador, pipeline (desfoque de movimento, profundidade de campo, bloom, cor), ruído com semente, materiais, utilidades de tempo | Verificado |
| `atores.js` | Humano articulado (poses, expressões, boca pelo volume da voz, corrida) e **mascote genérico** `criarMascote` | Verificado (humano e mascote) |
| `diretor.js` | Planos de câmera, legendas, letreiros e **validação de cena** (enquadramento, pés no chão, teleporte, legenda sobre rosto) | Verificado |
| `serie.js` | Esqueleto de episódio: HUD, tempos presos à narração, atuação, fechamento; identidade (marca, avatar, selo) por parâmetro | Verificado |
| `mundo.js` | Céu, sol, nuvens, mar, praia, vegetação, objetos | `criarCeu` e `criarNuvens` verificados; demais presentes |
| `campo.js` | Chão, árvores, cercas, casas, época | `criarChao` e `criarCasa` verificados; demais presentes |
| `bichos.js`, `cidade.js`, `efeitos.js` | Animais, cidade/torre/chuva, explosões/fumaça/poeira | Presente, não exercitado |

## Ferramentas (`ferramentas/`)

| Arquivo | Função | Estado |
|---|---|---|
| `capa.py`, `thumb.py` | Capa vertical e miniaturas 3D (a página do vídeo define `render(t<0)` / `window.thumb(n)`) | Presente, não exercitado |
| `folha_linhas.py` | Folha de contato por fala (vídeos longos) | Presente, não exercitado |
| `verificar_textos.py` | Texto cortado, fora da tela ou em áreas cobertas pelas redes | Presente, não exercitado |
| `pesquisa_youtube.py`, `radar.py` | Pesquisa de temas (YouTube Data API v3 com chave do próprio usuário) e pontuação de ideias | Presente, não exercitado; precisam de chave/rede e **não** vão para a integração de render |

## Exemplo e testes

| Caminho | Função |
|---|---|
| `exemplos/exemplo-generico/` | Episódio de molde (campo, uma pessoa e o mascote), voz offline |
| `tests/test_snapshot_unitarios.py` | 13 testes sem GPU: sanitização, compilação, contrato do exemplo, licença do three.js |
| `tests/test_render_real.py` | Testes com render real (fotos, determinismo, vertical, horizontal, partes + montagem, QA, voz) |

## Fora do snapshot (de propósito)

Vídeos e Shorts do canal, modelos Whisper (centenas de MB), personagem exclusivo do canal (guardado em pacote privado fora do repositório), habilidades
e documentos do canal, pesquisas e segredos. A lista completa e a justificativa estão em `AUDITORIA_INICIAL.md` (na pasta de trabalho do autor).
