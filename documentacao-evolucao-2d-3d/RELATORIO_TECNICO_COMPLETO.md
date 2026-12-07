# Relatório técnico completo: do gerador 2D ao sistema 3D

Auditoria somente de leitura, concluída em 6/12/2026. **Nenhum arquivo do projeto foi alterado, criado fora desta pasta, apagado ou movido.** Só existem arquivos novos dentro de `documentacao-evolucao-2d-3d/`. Para o histórico detalhado ver `HISTORICO_DE_MUDANCAS.md`; para as tabelas ver `COMPARATIVO_2D_VS_3D.md`, `ARQUITETURA_ATUAL.md`, `TECNOLOGIAS_UTILIZADAS.md` e `DIAGRAMA_ARQUITETURA.md`.

## 0. Método e limites da auditoria

| Item | Situação |
|---|---|
| Histórico Git | **Não existe** nesta cópia (sem `.git`). A cronologia foi reconstruída por datas de arquivo, backups, documentos e saídas |
| Estado "original" | Arquivos com data 21/11/2026 12:09:28 (pacote recebido). Confirmados idênticos por hash ao backup pré-3D: `camada.js`, `gravar.py`, `qa.py`, `trilha.py`, `tts_windows.ps1`, `capa.py`, `pesquisa_youtube.py`, `verificar_textos.py` |
| Exceções | `animar.py` e `vozes.py` mudaram antes do backup pré-3D (23/11 e 28/11). **Suas versões do pacote original não existem aqui** |
| Comparação antes/depois | Backup `backups/motor-antes-do-3d-2026-12-05.zip` (extraído numa pasta temporária fora do projeto, só para ler) × arquivos atuais |
| Execução | Nada foi renderizado nesta auditoria. Medidas de vídeo vieram de `ffprobe` e dos relatórios gravados (`aprovacao.json`, `audio.json`) |
| Audiência | **Não foi analisada.** Qualidade de renderização ≠ desempenho de público |

Rótulos usados em todo o material: **[Confirmado]** (código ou arquivo), **[Indireto]** (deduzido), **[Hipótese]**.

---

## 1. Como o projeto começou

O projeto nasceu como um pacote de **skills do Claude Code** para fazer vídeos narrados com custo zero (`README.md:1-18`): `pesquisa-viral` (pesquisa no YouTube), `roteirista` (roteiro e storyboard) e `gerador-de-video` (grava o vídeo). O motor (`motor/`) tem dois caminhos [Confirmado]:

- **Modo animado** (`animar.py`): Reels/Shorts 1080×1920 com personagem, legenda palavra a palavra, câmera sempre em movimento, trilha e efeitos sintetizados, capa e controle de qualidade. Documentado em `docs/04_VIDEO_ANIMADO.md`, onde consta: "Nasceu em 20/11/2026 para testar vídeos de Instagram."
- **Modo tutorial** (`gravar.py` + `camada.js`): grava uma página web real em 2560×1440, com cursor, zoom e destaque.

A premissa técnica central, e que **nunca mudou**, é: *o relógio é do gravador*. Nada anima sozinho no navegador; para cada quadro o programa chama `render(t)` e fotografa. Isso aparece no cabeçalho de `camada.js:3-5` e `gravar.py:7-13` (tutorial) e em `docs/04:7-11` (animado).

## 2. Como funcionava o motor 2D

### 2.1 Cadeia de produção [Confirmado: `docs/04:7-13`]
1. `roteiro.py` com `CONFIG` e `FALAS` (uma fala = uma cena).
2. `vozes.py` gera o WAV de cada fala (frase a frase, com respiro) e o tempo de cada palavra (`<id>.palavras.json`).
3. `animar.py` monta a linha do tempo: `intro → fala 1 → folga → fala 2 … → fim`.
4. O Edge abre `pagina.html` (HTML/CSS/SVG), chama `iniciar(TL)` e, para cada quadro, `render(t)` + captura.
5. As capturas vão direto para o ffmpeg (nada em disco), com redução lanczos de 2160×3840 para 1080×1920.
6. Som: voz + efeitos + trilha sintetizada, que abaixa quando a voz fala; −14 LUFS; versão "só voz".
7. `qa.py` mede o MP4.

### 2.2 Como eram criados roteiros e planejadas as cenas
- Roteiro: pela skill `roteirista` (`.claude/skills/roteirista/SKILL.md`): gancho, estrutura, falas para voz sintética, storyboard cena a cena.
- Cena: uma função `cNome(r, c)` por cena em `pagina.html`, registrada em `MONTA`, usando peças do modelo (`quando()`, `entra()`, `personagem()`...) (`gerador-de-video/SKILL.md:16-19`).
- Imagens: desenhadas em código (SVG/CSS) ou PNGs de poses do personagem; opcionalmente clipes de banco de imagens (Mixkit "Free") (`docs/04:65-75`).

### 2.3 Ferramentas e bibliotecas do 2D [Confirmado: `requirements.txt`, `README.md:26-32`]
Python, Playwright, Edge, edge-tts, NumPy, ffmpeg. Nada de WebGL, GPU ou Three.js.

### 2.4 Limitações do 2D (como o próprio projeto as registrou: `docs/3d/1-diagnostico-e-benchmark.md:19-23`)
- Cada quadro era uma página 2D fotografada: sem profundidade, luz, sombra, física ou câmera real.
- O "movimento" vinha de escala, deslocamento e emoji caindo.
- Boca sem ligação precisa com o áudio. Medido: nas páginas 2D a boca segue `falaAmp(t)`, que combina o **tempo das palavras** com um seno (`videos/sono/pagina.html:143-147`), não o áudio.
- QA só técnico: "APROVADO" não dizia nada sobre a animação.
- Limite assumido em `docs/04:62-63`: ilustração desenhada em código fica "abaixo de foto/vídeo real".

## 3. O que foi alterado durante o desenvolvimento

Em ordem (detalhe em `HISTORICO_DE_MUDANCAS.md`):

1. **21–30/11 (2D)**: vídeos em inglês e português; 60 q/s; coruja Mungo em SVG com antecipação, pulo, piscada e asas; `cameraSoco`; voz por fala; longos 16:9 em 2D (`metrico` 8:18, `gui` 7:34 com capítulos). A maior parte vive **nas páginas dos vídeos**, não no motor.
2. **5/12 (3D)**: motor 3D, sons de cinema, revisão de retenção, QA com nota, revisão de áudio com reconhecedor de voz, thumbnails 3D, diretriz do canal.
3. **5–6/12**: vídeos longos em partes (`--parte`, `--montar`), vídeos 16:9 em 3D, QA de áudio ampliado.

## 4. A transição para o 3D

### 4.1 Decisão de projeto [Confirmado: `docs/3d/1`, `docs/3d/4`]
Foi feito um **benchmark visual** com dois prints de referência (quadros parados) e um diagnóstico do motor 2D, e criado um piloto (`videos/baleia`) antes de qualquer lote. O relatório avisa que ritmo e som das referências "não puderam ser medidos".

### 4.2 Como foi integrado sem quebrar o 2D [Confirmado: `animar.py`]
- Interruptor `CONFIG["motor3d"]` (`animar.py:143`). Sem ele, o caminho antigo continua: `file://` e ausência de flags de GPU (`animar.py:146,155-157`).
- Com ele: servidor virtual `http://motor.local/` (módulos ES não abrem em `file://`) (`animar.py:101-118`), flags de GPU, validação por página (`animar.py:159-172`), volume e formato da boca por fala (`animar.py:121-139`), mixagem "cinema" (`animar.py:207-229`).
- Cópia de segurança do motor feita antes: `backups/motor-antes-do-3d-2026-12-05.zip`. O relatório de regressão (`docs/3d/4`) registra que o exemplo 2D (cópia em pasta curta) ainda gravou e foi aprovado.

### 4.3 O motor em si [Confirmado: leitura de `motor/motor3d/*.js`]
Resumo por assunto (detalhes e linhas em `COMPARATIVO_2D_VS_3D.md`):

| Assunto | O que existe |
|---|---|
| **Cenários** | Mundos por código: céu em shader, sol e sombras, neblina, praia e mar, cidade com torre, campo e fazenda, laboratório, tribunal, parque. Texturas procedurais em canvas (`texturaCanvas`, `base.js:62`). Nenhuma arte importada (`mundo.js:2`) |
| **Perspectiva e profundidade** | Câmera de perspectiva Three.js; profundidade de campo e oclusão de ambiente por shaders próprios (`base.js:86-131`) |
| **Iluminação e sombras** | Luz com sombras (`PCFShadowMap`), luz de contorno por material, reflexos de estúdio, sombra de contato nos pés (`base.js:36-48,76,81-83`; `atores.js:187`) |
| **Personagens** | Boneco articulado e Mungo 3D; mãos com dedos, roupas, figurinos, rosto desenhado em textura (`atores.js`). **Sem esqueleto com pele** nem modelo importado (nenhuma ocorrência de `SkinnedMesh`, `GLTFLoader` etc.) |
| **Expressões e boca** | `EXPRESSOES` (`atores.js:9`); pálpebras, íris, microsacadas, piscada; boca pelo volume e pelo centroide espectral da voz |
| **Movimento do corpo** | Poses fluidas com atraso entre juntas (`poseFluida`, `atores.js:164`), antecipação, gestos de ênfase em palavras fortes, respiração |
| **Câmeras** | Trilhos Catmull-Rom, dolly, órbita, câmera na mão, tremor, foco por plano (`diretor.js:7-17`); cada episódio gera planos (`cena.js`) |
| **Efeitos** | Explosão, fumaça, onda de choque, areia, destroços, faíscas, fedor, poeira, cacos, chuva, raio, ondas do mar (`efeitos.js`, `cidade.js`, `mundo.js`) |
| **Física** | Simples e pré-calculada (gravidade, quique com perda, parada no chão) (`efeitos.js:61`). Sem motor de física de terceiros |
| **Água/fluido** | Mar: plano de ondas com espuma (`mundo.js:56-120`). Onda de melaço: **modelo próprio por episódio** (`videos/melaco/enchente.js`) |
| **Som** | `sons_cine.py` (efeitos e trilha em seções), mixagem com `sidechaincompress` e `loudnorm`, QA de áudio |
| **Formatos** | 9:16 e 16:9; detecção em `serie.js:8` (`horizontal = larg > alt`); legendas e carimbos adaptados |

### 4.4 O que a validação automática faz [Confirmado: `diretor.js:1-3,161`]
Antes de gravar, mede cada plano: assunto enquadrado e visível, câmera fora do chão, pés no chão, movimento sem "teleporte", legenda sem cobrir rosto. Corrige o que dá (afastar/aproximar a câmera, centralizar, subir, mover a legenda, assentar os pés) e reporta o resto. **Não refaz** modelagem ou animação ruins (`docs/3d/3:48-51`).

## 5. Quais novas tecnologias foram introduzidas

Ver `TECNOLOGIAS_UTILIZADAS.md`. Novas no 3D [Confirmado]: **Three.js 0.187.0** (MIT), WebGL via Edge com GPU, shaders GLSL próprios, **faster-whisper 1.2.1 + modelo `whisper-small.en`** (revisão de áudio), `sons_cine.py` (síntese de efeitos), servidor virtual de arquivos do Playwright, divisão e montagem de vídeos em partes.

Gap de dependência encontrado: `requirements.txt` não inclui `faster-whisper`, usado por `qa_audio.py` [Confirmado].

## 6. Como funciona hoje a produção

Resumo (completo em `ARQUITETURA_ATUAL.md`, diagramas em `DIAGRAMA_ARQUITETURA.md`):

```text
roteiro.py → vozes.py → linha do tempo → [boca: volume/forma da voz] → página 3D (cena.js)
   → Edge + WebGL → render(t) quadro a quadro → ffmpeg (libx264)
   → sons (sons_cine + trilha) → mixar_cinema (sidechain + loudnorm -14 LUFS)
   → qa.py + qa3d.py + qa_audio.py + retencao.py → MP4 + relatórios
```

Vídeo longo: `--parte K/N` (cada parte independente) → `--montar N` (concatena, mixa, mede). O que torna isso possível é o `render(t)` determinístico (`serie.js:67`). Uma parte de 3245 quadros (≈ 54 s a 60 q/s) levou entre 5 e 6 minutos nesta máquina (tempos impressos pelo próprio `animar.py` em 6/12; não é um benchmark controlado).

## 7. Produções e o que elas demonstram

Medidas por `ffprobe` e por `aprovacao.json`. **Nota qa3d mede defeitos técnicos; não mede audiência.**

| Fase | Vídeo | Formato / duração / q/s | O que demonstra |
|---|---|---|---|
| 2D inicial (21/11) | `onibus`, `ok`, `sessenta`, `bissexto` | 9:16, 47–60 s, 30 q/s | motor original; personagem SVG; legenda por palavra |
| 2D longo | `metrico` | 16:9, 8:18, 30 q/s | o 2D já fazia 16:9 longo; **sem** câmera por quadros-chave (0 ocorrências de `KCAM`/`camera` na página) |
| 2D evoluído | `sono`, `blink`, `bocejo` | 9:16, 43–73 s, 60 q/s | coruja v2, `cameraSoco`, `impacto()`, voz por fala |
| 2D longo evoluído | `gui` | 16:9, 7:34, 60 q/s | `CAPITULOS`, várias vozes; página de 131 KB |
| **Piloto 3D** | `baleia` — *The Day Oregon Blew Up a Whale* | 9:16, 26,1 s, 60 q/s | primeiro uso do motor 3D: praia, mar, baleia, dinamite, explosão com destroços; qa3d 100; "Antes x Depois" lado a lado. Observação: `docs/3d/4` fala em 26,6 s (versão anterior à final); o MP4 final tem 26,08 s |
| 3D | `emus` — *The War Australia Lost to Birds* | 9:16, 31,9 s | campo, emus, caminhão, metralhadora; qa3d 100 |
| 3D | `zebra` | 9:16, 33,6 s | vaca com listras pintadas, moscas (`bichos.js`); qa3d 100 |
| **Teste 16:9** | `maratona` — *1904 Marathon (16x9 test)* | 16:9, 40,7 s | primeiro teste de tela larga em 3D (o roteiro é cortado por `TESTE_ATE`); qa3d 100 |
| **Longo 3D** | `torre` — *The Skyscraper* | 16:9, 6:21 | cidade, torre sobre pernas, chuva, raio; 141 linhas de `roteiro.py`; qa3d 96 |
| 3D Shorts | `geada`, `muro`, `fedor` | 9:16, 36,8–39,3 s | série "True Disasters"; qa3d 100/95/100 |
| **Longo 3D mais recente** | `melaco` — *The Molasses Flood* | 16:9, 8:06,8, 60 q/s | 10 capítulos, 81 falas, 2 vozes, quadro-negro animado, onda de melaço com modelo próprio, qa3d 100 |

Diferenças visuais e técnicas **observáveis** entre 2D e 3D: ver `COMPARATIVO_2D_VS_3D.md`. O relatório do próprio projeto mede, num par comparável: maior trecho parado 1,43 s (Short 2D "bocejo") contra 0,10 s (piloto 3D), quadros quase parados 13,7 % contra 0,8 %.

## 8. Resposta às 12 perguntas

1. **Como o projeto começou?** Como pacote de skills do Claude Code para vídeos narrados de custo zero, com motor animado 2D (Reels) e motor de tutorial. Seção 1.
2. **Como funcionava o motor 2D?** Página HTML/CSS/SVG fotografada quadro a quadro pelo Edge via Playwright, ffmpeg, voz Edge TTS, trilha sintetizada. Seção 2.
3. **Quais eram suas limitações?** Sem profundidade, luz, sombra, física ou câmera real; boca sem sincronia com o áudio; QA só técnico. Seção 2.4.
4. **O que foi alterado durante o desenvolvimento?** 2D evoluído (21–30/11) e 3D (5–6/12). Seção 3 e `HISTORICO_DE_MUDANCAS.md`.
5. **Como aconteceu a transição para o 3D?** Benchmark, backup, interruptor `motor3d`, módulos novos, piloto, QA com nota. Seção 4.
6. **Quais tecnologias foram introduzidas?** Three.js, WebGL/GPU, shaders, faster-whisper, síntese de cinema, partes/montagem. Seção 5.
7. **Como funciona o processo atual?** Seção 6 e `ARQUITETURA_ATUAL.md`.
8. **Quais melhorias foram efetivamente comprovadas?** Ver a tabela abaixo.
9. **Quais recursos continuam limitados?** Ver seção 10.
10. **O que ainda não foi implementado?** Ver seção 10.
11. **Quais são as diferenças entre a versão inicial e a atual?** `COMPARATIVO_2D_VS_3D.md`.
12. **Como o conhecimento pode ser aproveitado pelo responsável pela skill original?** `GUIA_PARA_O_COLABORADOR.md`.

## 9. Melhorias comprovadas × não comprovadas

| Melhoria | Estado | Evidência |
|---|---|---|
| Perspectiva real, sombras, DOF, AO, desfoque de movimento | **Comprovada** (código + quadros gravados) | `base.js:73-182`; vídeos 3D |
| Menos imagem parada e mais mudança por segundo | **Comprovada em um par** (2D "bocejo" × 3D "baleia") e em todas as notas qa3d dos 3D | `docs/3d/4`; `aprovacao.json` |
| Narração inteligível na mixagem final | **Medida** (95–98,6 % reconhecido pelo faster-whisper em todos os 3D) | `audio.json` |
| Voz acima da música e efeitos | **Medida** no `melaco`: mediana 33,4 dB, piores 10 % ≥ 22,2 dB | `audio.json` do `melaco` |
| Vídeo longo em partes | **Comprovada**: `torre` (6:21) e `melaco` (8:06,8) renderizados e montados | `animar.py:283-293`; MP4 |
| Boca guiada pelo áudio | **Implementada** (RMS e centroide); eficácia visual depende de olho humano | `animar.py:121-139` |
| Aumento de visualizações / retenção real | **Não comprovado**: nenhum dado de audiência foi analisado | — |
| Capacidade de 7 Shorts e 7 horizontais por semana | **Não comprovada** (a própria diretriz diz isso: `docs/DIRETRIZ-MUNGO-WHY.md:22`) | — |
| Modelos "mais bonitos" que animação de estúdio | **Não é objetivo**: o estilo é "brinquedo" (`docs/3d/3:54`) | — |

## 10. Limitações e pendências (fatos do código e dos documentos)

**Limitadas hoje**
- Estilo "brinquedo"; sem esqueleto com pele, captura de movimento ou simulação de fluido/destruição real (`docs/3d/3:54-56`). O melaço e as destruições são modelos cinematográficos próprios.
- Boca por volume e forma espectral, não por fonema.
- Cada episódio precisa de `cena.js` (e às vezes de módulos próprios como `enchente.js`) (`docs/3d/3:56-57`).
- Validação de enquadramento usa caixas aproximadas; ainda é preciso olhar as fotos (`docs/3d/3:59`).
- Dependência de GPU/WebGL e de Edge; Windows (limite de 259 caracteres de caminho tratado em `animar.py:260-267`).
- Voz e música sintetizadas; vozes Edge TTS são um serviço não oficial (`README.md:101-102`).
- Cache de voz por `id`: mudar uma fala exige apagar seus arquivos ou usar `--refazer-vozes`.

**Não implementado / não encontrado**
- Importação de modelos externos (glTF/FBX), animação por esqueleto, motor de física de terceiros.
- Sincronia labial por fonema/visema.
- Integração do modo 3D nas skills: as 3 `SKILL.md`, `README.md` e `CLAUDE.md` **não mencionam o motor 3D** (têm a data original de 21/11). A documentação 3D está em `docs/3d/` e `docs/DIRETRIZ-MUNGO-WHY.md`.
- `faster-whisper` ausente do `requirements.txt`.
- QA em lote dos vídeos 2D antigos com o `qa3d.py` (só um 2D foi comparado).

**Experimental / específico de episódio**
- `videos/melaco/enchente.js` (onda de melaço), `videos/torre/cenarios.js` e `videos/melaco/cenarios.js`: código de episódio, não parte do motor comum.
- Amostras de narrador (`videos/vozes-narrador/`).
- O verificador de retenção e os pesos do `qa3d.py` foram definidos pelo autor do motor (`docs/3d/4:32`); são heurísticas, não ciência validada.

## 11. Observações de integridade do projeto (achados desta auditoria)

1. **Divergência de versões**: `README.md` fala em Python 3.14.6, Playwright 1.62.0, NumPy 2.5.2 e ffmpeg 9.0.2; esta máquina usa Python 3.12.10, Playwright 1.65.2, NumPy 2.5.5 e ffmpeg 9.1.
2. **`requirements.txt` incompleto** (sem `faster-whisper`).
3. **Encoding**: alguns arquivos mostram acentos quebrados quando lidos com a página de código errada no PowerShell (`README`, `docs/03`); isso é leitura, o conteúdo em disco é UTF-8 com acentos corretos nos arquivos conferidos pelo Grep/Read.
4. **Sem Git**: o histórico só pode ser reconstruído por datas e backups.
5. Os backups de `backups/` não incluem as versões originais de `animar.py` e `vozes.py` do pacote de 21/11.

## 12. Evidências citadas (índice)

`README.md`, `docs/04_VIDEO_ANIMADO.md`, `docs/3d/1`–`5`, `docs/DIRETRIZ-MUNGO-WHY.md`, `.claude/skills/*/SKILL.md`, `motor/animar.py`, `motor/vozes.py`, `motor/qa3d.py`, `motor/qa_audio.py`, `motor/retencao.py`, `motor/sons_cine.py`, `motor/motor3d/*.js`, `videos/*/roteiro.py`, `videos/*/cena.js`, `videos/*/saida/aprovacao.json` e `audio.json`, `backups/*`, saídas MP4 medidas por `ffprobe`.
