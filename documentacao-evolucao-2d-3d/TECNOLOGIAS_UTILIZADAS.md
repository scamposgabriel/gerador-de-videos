# Tecnologias utilizadas

Inventário auditado em 6/12/2026. Nenhum arquivo do projeto foi alterado para produzir este documento.

**Legenda de confiança**
- **Confirmada**: aparece no código, no `requirements.txt`, em arquivos do disco ou foi executada nesta máquina.
- **Indireta**: deduzida de um arquivo ou de uma saída (por exemplo, o formato de um MP4), sem o código que a chama.
- **Hipótese**: não há prova no projeto; está listada só para ficar claro que não foi assumida.

Paths são relativos à raiz do projeto (a pasta `gv`). "Original" = arquivo com data de modificação 21/11/2026 12:09:28, igual à do pacote recebido (ver `HISTORICO_DE_MUDANCAS.md`).

---

## 1. Linguagens

| Linguagem | Onde | Papel | Origem | Confiança |
|---|---|---|---|---|
| Python | `motor/*.py`, `ferramentas/*.py`, `videos/*/roteiro.py` | orquestra tudo: vozes, linha do tempo, navegador, ffmpeg, mixagem, QA | original; ampliado no 3D | Confirmada |
| JavaScript (módulos ES) | `motor/motor3d/*.js`, `videos/*/cena.js`, `thumb.js` | desenha o mundo 3D e a câmera | **acrescentada no 3D** | Confirmada |
| JavaScript (script comum) | `motor/camada.js`, `videos/*/pagina.html` | camada do tutorial e páginas do modo 2D | original | Confirmada |
| HTML / CSS / SVG | `videos/*/pagina.html` (2D) | desenho dos vídeos 2D (o 2D usa 2 a 4 ocorrências de `<svg`/`createElementNS` por página e muito HTML/CSS) | original | Confirmada |
| GLSL (shaders) | `motor/motor3d/base.js` (oclusão de ambiente, profundidade de campo, passe final), `efeitos.js` (fumaça/fogo), `mundo.js` (céu) | pós-processamento e efeitos | **acrescentada no 3D** | Confirmada |
| PowerShell | `motor/tts_windows.ps1` | voz do Windows (rascunho) | original | Confirmada |

## 2. Bibliotecas e frameworks

| Tecnologia | Versão | Onde | Função | Etapa | Origem | Confiança |
|---|---|---|---|---|---|---|
| Playwright (Python) | pedida: 1.62.0 (`requirements.txt`); **instalada nesta máquina: 1.65.2** | `motor/animar.py:22,146`, `motor/gravar.py` | abre o Edge, entrega os arquivos, tira o "retrato" de cada quadro | renderização | original | Confirmada |
| Microsoft Edge (Chromium) | README: 158 | `animar.py:146` (`channel="msedge"`) | motor do navegador; no 3D usa `--ignore-gpu-blocklist --enable-gpu` | renderização | original; flags de GPU no 3D | Confirmada |
| edge-tts | 7.3.1 (pedida e instalada) | `motor/vozes.py` | narração neural (serviço não oficial da Microsoft) | voz | original | Confirmada |
| NumPy | pedida 2.5.2; instalada 2.5.5 | `animar.py:123`, `trilha.py`, `sons_cine.py`, `qa3d.py` | áudio sintetizado, volume/formato da boca, medidas do QA | som, QA | original; uso ampliado | Confirmada |
| **Three.js** | **0.187.0, licença MIT** (`motor/vendor/three/package.json`) | `motor/vendor/three/build`, `jsm` (147 arquivos) | gráficos 3D em WebGL | renderização 3D | **acrescentada no 3D** | Confirmada |
| Three.js addons usados | — | `base.js:4-6` | `UnrealBloomPass`, `FullScreenQuad`, `RoomEnvironment` | brilho, quad de pós-processo, reflexos de estúdio | acrescentada | Confirmada |
| **faster-whisper** | 1.2.1 (instalado) | `motor/qa_audio.py:46` | reconhecedor de voz local para conferir a narração | QA de áudio | **acrescentada** | Confirmada |
| ctranslate2 4.9.2, onnxruntime 1.32.0, av 19.0.2 | instaladas | dependências do faster-whisper | inferência do modelo | QA de áudio | acrescentada | Indireta (vêm como dependência; `av` é citado em comentário de `qa_audio.py:49`) |
| Modelo `whisper-small.en` | ~480 MB | `motor/vendor/whisper-small.en` | modelo de reconhecimento | QA de áudio | acrescentado | Confirmada |
| urllib (biblioteca padrão) | — | `motor/vozes.py`, `ferramentas/pesquisa_youtube.py`, `radar.py` | chamadas HTTP (ElevenLabs, YouTube Data API, tendências) | voz, pesquisa | original/ampliado | Confirmada |

> **Lacuna encontrada:** `requirements.txt` (data 21/11) **não lista** `faster-whisper`, que `motor/qa_audio.py` importa. Quem clonar o projeto e rodar `qa3d.py` sem instalar essa biblioteca terá erro. Isso é um fato do repositório, não uma sugestão de mudança; nada foi alterado.

## 3. Ferramentas de linha de comando

| Ferramenta | Versão | Onde | Função | Origem | Confiança |
|---|---|---|---|---|---|
| ffmpeg / ffprobe | README: 9.0.2; **instalado: 9.1-full (gyan.dev)** | `animar.py`, `qa.py`, `qa3d.py`, `qa_audio.py` | codificação H.264 (`libx264`, CRF 16 por padrão, CRF 18 no longo), união de partes (`concat`), mixagem (`sidechaincompress`, `acompressor`, `loudnorm`), medições (`freezedetect`, volume) | original; ampliado | Confirmada |
| Python | README: 3.14.6; **instalado: 3.12.10** | todo o motor | execução | original | Confirmada |
| Windows 11 + GPU | README: Windows 11; docs/3d: "RTX 2060" | — | o 3D depende de GPU (flags acima) | — | docs/3d/3-motor-3d.md; não reconferi a GPU |

## 4. APIs e serviços externos

| Serviço | Onde | O que sai da máquina | Confiança |
|---|---|---|---|
| Edge TTS (Microsoft, não oficial) | `vozes.py` | o texto de cada fala | Confirmada |
| ElevenLabs (opcional, chave em `~/.secrets`) | `vozes.py:129-165` | o texto das falas | Confirmada (código); **uso real em vídeo não verificado** |
| YouTube Data API v3 (opcional) | `ferramentas/pesquisa_youtube.py` | termos de busca; chave em `~/.secrets/youtube/.env` | Confirmada (código) |
| Google Trends / Wikipedia (leituras de artigo) | `ferramentas/radar.py` (cabeçalho, linhas 2-4) | consultas HTTP | Confirmada (código); resultados não auditados |
| Banco de imagens (Mixkit) | `docs/04_VIDEO_ANIMADO.md` (original) | só download manual de clipes | Confirmada (documento); não usado no 3D |

O desenho do 3D **não** usa internet: `animar.py:101-118` serve os arquivos do disco no endereço fictício `http://motor.local/` via `ctx.route`.

## 5. Motor gráfico 3D (o que existe de fato)

Arquivos em `motor/motor3d/` (linhas não vazias entre parênteses):

| Módulo | Linhas | Função comprovada |
|---|---|---|
| `base.js` | 182 | matemática, ruído com semente (mulberry32), materiais com luz de contorno, **pipeline de render** (ver seção 6) |
| `atores.js` | 399 | boneco articulado (`criarHumano`), mascote (`criarMascote`), poses, expressões, rosto desenhado em textura de canvas, boca guiada pelo som |
| `mundo.js` | 269 | céu em shader, sol e sombras, neblina, praia e mar (plano com ondas), nuvens, gaivotas, baleia, carro, caixas de dinamite, detonador |
| `efeitos.js` | 202 | explosão (bola de fogo por shader de ruído, fumaça, onda de choque, areia, destroços com física pré-calculada), faíscas, fedor, poeira, cacos |
| `diretor.js` | 214 | planos de câmera (Catmull-Rom, dolly, órbita), legendas e carimbos (HUD HTML sobre o canvas), **validação** automática de cada plano |
| `serie.js` | 68 | identidade da série e fechamento do episódio (marca, selo de jogo recorrente, `render(t)`) |
| `campo.js` | 182 | chão, árvores, cerca, casa, torcida, faixa, carro de 1904, emu, metralhadora |
| `cidade.js` | 88 | quarteirões, torre sobre pernas, igreja, chuva, raio |
| `bichos.js` | 88 | vaca/zebra com listras, moscas |

Específicos de episódio (não fazem parte do motor): `videos/longo3d-B/enchente.js` (onda de líquido viscoso), `videos/longo3d-B/cenarios.js`, `videos/longo3d-A/cenarios.js`.

**Não encontrado no código** (busca textual em `motor/motor3d` e `videos/*/*.js`): `GLTFLoader`, `.glb`, `SkinnedMesh`, `AnimationMixer`, bibliotecas de física (`rapier`, `cannon`). Ou seja: nada de modelos importados, esqueleto com pele, captura de movimento ou motor de física de terceiros.

## 6. Pipeline de pós-processamento (de `motor/motor3d/base.js`)

| Etapa | Evidência |
|---|---|
| Renderizador WebGL, sem antialias do canvas, `preserveDrawingBuffer` | `base.js:74` |
| Sombras (mapa de sombras `PCFShadowMap`) | `base.js:76` |
| Alvo de cena em ponto flutuante de 16 bits com **MSAA 4×** e textura de profundidade | `base.js:77-78` |
| Reflexos suaves de estúdio (PMREM de `RoomEnvironment`) | `base.js:81-83` |
| **Oclusão de ambiente** própria (20 amostras em espiral pela profundidade) | `base.js:86-107` |
| **Profundidade de campo** própria (disco de 40 amostras; raio pela distância ao foco) | `base.js:114-131` |
| **Desfoque de movimento** por acumulação de subquadros (`amostras`, `obturador`), sem atravessar cortes | `base.js:167-176` |
| Bloom (`UnrealBloomPass`) | `base.js:108` |
| Final: tonemapping ACES, correção de cor, vinheta, aberração cromática, granulação, clarão, letterbox, desfoque de zoom | `base.js:133-159` |

## 7. Processamento de áudio

| Peça | Arquivo | Função | Origem |
|---|---|---|---|
| Narração frase a frase com respiro, aparo de silêncio, tempo de cada palavra | `vozes.py` | gera `<id>.wav` e `<id>.palavras.json` | original (respiro 20/11; voz por fala 28/11; `frase_inteira` 5/12) |
| Trilhas sintetizadas `suave`, `batida`, `lofi` e efeitos básicos | `trilha.py` | música e sons sem direitos autorais | original |
| Efeitos "de cinema" e trilha em seções (`suspense`, `contagem`, `silencio`, `caos`, `comico`) | `sons_cine.py` | explosão, pavio, ondas, gaivota, splat, queda, esmaga, alarme, tambor, alerta, womp, pio, alavanca | **acrescentado** |
| Mixagem do 3D | `animar.py:207-229` | voz tratada (filtros, compressor), música e efeitos sob `sidechaincompress`, `loudnorm` em duas passagens (alvo -14 LUFS, pico -1,5) | **acrescentada** (o modo antigo `mixar`, linhas 232-249, continua) |
| Boca pelo som | `animar.py:121-139` | volume (RMS) e "redondeza" (centroide espectral) a cada 1/60 s | **acrescentada** |
| Revisão de áudio | `qa_audio.py` | reconhecimento da voz sozinha e da mixagem; voz acima do fundo em dB | **acrescentada** |

## 8. Composição e controle de qualidade

| Peça | Arquivo | Função | Origem |
|---|---|---|---|
| `qa.py` | motor | resolução, FPS, decodificação, congelamento > 1 s (freezedetect), tela preta, volume | original |
| `verificar_textos.py` | ferramentas | texto cortado ou sob botões do Instagram | original |
| `retencao.py` | motor | nota 0-100 da estrutura do roteiro (gancho, tipos de batida, loop) | **acrescentado** |
| `qa3d.py` | motor | nota 0-100 com itens obrigatórios (movimento, ritmo, imagem, som, cena, retenção); aprovado com nota ≥ 85 e nenhum obrigatório reprovado (`qa3d.py:117-166`) | **acrescentado** |
| `thumb.py` / `folha_linhas.py` | ferramentas | miniaturas 3D 1280×720; folha de quadros por linha | acrescentados |
| `radar.py` | ferramentas | pontuação de histórias candidatas | acrescentado (não é parte da renderização) |

## 9. Tecnologias NÃO usadas ou só citadas

- **HyperFrames**: citado em `motor/camada.js:4` e `motor/gravar.py:7` como "o mesmo princípio" (relógio próprio do gravador, quadro a quadro). É uma inspiração comentada; **nenhum código do HyperFrames está no projeto** (Hipótese descartada pela leitura dos imports).
- Screencast do navegador / vídeo do Playwright: o motor **não** usa (ver `gerador-de-video/SKILL.md`, regra "Não use o screencast").
- Unity, Blender, Unreal, mocap, TTS com visemas: nenhuma referência no código (Confirmado por ausência; não é prova de que nunca foram testados fora do repositório).

## 10. Dependências implícitas

- Navegador Edge instalado e uma GPU capaz de WebGL2 para o 3D (o relatório `docs/3d/4-relatorio-2026-12-05.md` cita teste "usa a RTX 2060").
- Espaço em disco local: o trabalho pesado vai para `%LOCALAPPDATA%\Temp\gerador_videos\<vídeo>` (`animar.py:271`); o limite de 259 caracteres de caminho do Windows é checado em `animar.py:260-262`.
