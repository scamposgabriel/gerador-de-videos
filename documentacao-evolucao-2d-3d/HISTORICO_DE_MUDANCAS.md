# Histórico de mudanças (cronologia reconstruída)

## Como esta cronologia foi montada (e o que ela não garante)

- **Esta cópia do projeto não é um repositório Git** (não existe pasta `.git`; confirmado em 6/12/2026). Não há commits para consultar. A cronologia vem de quatro fontes: (1) **datas de modificação** dos arquivos (`LastWriteTime`), (2) as **cópias de segurança** em `backups/`, (3) a documentação escrita durante o trabalho (`docs/04_VIDEO_ANIMADO.md`, `docs/3d/*`, cabeçalhos de `vozes.py`, `qa.py`, `animar.py`), (4) as **saídas** (MP4 e relatórios) de cada vídeo.
- Data de modificação ≠ data de criação: um arquivo editado várias vezes mostra só a última edição.
- "**Pacote original**" = os arquivos cuja data é exatamente **21/11/2026 12:09:28**. Todos têm essa mesma marca, o que indica uma importação única do pacote naquele instante. Ficaram **intactos** desde então: `README.md`, `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, `LICENSE`, `requirements.txt`, `GRAVAR VIDEO.cmd`, as 3 `SKILL.md`, `docs/01`–`04`, `modelos/roteiro_modelo.py`, `vozes/CATALOGO.md`, `motor/camada.js`, `gravar.py`, `qa.py`, `trilha.py`, `tts_windows.ps1`, `ferramentas/capa.py`, `pesquisa_youtube.py`, `verificar_textos.py` e `videos/exemplo-bolinha-vermelha/{pagina.html,roteiro.py}` (comparação por hash feita contra o backup: todos idênticos).
- **Lacuna importante:** `motor/animar.py` e `motor/vozes.py` **não** têm a data do pacote. A versão mais antiga preservada de ambos é a do backup `backups/motor-antes-do-3d-2026-12-05.zip` (animar.py de 23/11 20:57; vozes.py de 28/11 19:42). **Os dois arquivos como vieram no pacote original não existem aqui**; o comportamento original dos dois só pode ser inferido de `docs/04_VIDEO_ANIMADO.md` (original) e do próprio código mais antigo.
- Notas deste histórico: onde a data de um fato é inferida (e não lida num arquivo), vai marcada com **(indireto)**.

---

## Fase 0 — Antes do pacote (19–20/11/2026)

| Data | Fato | Evidência |
|---|---|---|
| 19/11 | Vozes testadas e aprovadas pelo dono do projeto | `vozes/CATALOGO.md:3`; `vozes.py:30` |
| 20/11 | O `animar.py` "nasceu em 20/11/2026 para testar vídeos de Instagram" | `docs/04_VIDEO_ANIMADO.md:3` |
| 20/11 | Narração passa a ser gerada frase a frase com respiro (feedback do dono: "acelera muito... fica na cara que é IA") | `vozes.py:17-20` |

## Fase 1 — Pacote original 2D (21/11/2026 12:09:28)

Conteúdo documentado em `README.md` e `docs/04`:
- **3 skills** (`pesquisa-viral`, `roteirista`, `gerador-de-video`) e `CLAUDE.md`.
- **Modo animado**: Reels 1080×1920 com personagem 2D, legenda palavra a palavra, câmera por quadros-chave, trilha e efeitos sintetizados, capa, QA básico (`qa.py`) e verificador de textos.
- **Modo tutorial**: grava página web real em 2560×1440 com cursor, zoom e destaque (`gravar.py` + `camada.js`).
- Exemplo `videos/exemplo-bolinha-vermelha` (Lumi desenhado em SVG).
- Regras já registradas em `docs/04`: "Revisão v2 (21/11)": história antes de benefício, nunca congelar, controle de qualidade automático, congelamento > 1 s reprovado.

## Fase 2 — Produção 2D e evolução das páginas (21–30/11/2026)

| Data | Fato | Evidência |
|---|---|---|
| 21/11 | 1ª leva de Shorts 2D em inglês (`short2d-01` 17:56, `short2d-02`, `short2d-03`, `short2d-04`) e o **longo 16:9 2D `longo2d-A`** (8:18, 1920×1080, 30 q/s, 20:37) | MP4 em `videos/*/saida`; `ffprobe` |
| 21/11 noite | Versões em português (`*-pt`) e pacotes `zip-pt` | `videos/*-pt`, `videos/zip-pt/TITULOS E DESCRICOES.txt` |
| 22/11 | `short2d-05`, `short2d-06`, `short2d-07` (mascote próprio em SVG com poses, boca e asas) | pastas e MP4 |
| 23/11 | `animar.py` editado às 20:57; o MP4 mais antigo em **60 q/s** é `short2d-08` (21:17); os `*-pt` são regravados em 60 q/s | `mtime` do snapshot; `ffprobe` **(indireto: a data do recurso `fps` é a do arquivo)** |
| 23/11 | Dois pacotes de entrega de Shorts em português | arquivos na raiz |
| 24–26/11 | `short2d-09`, `short2d-10` (Shorts 2D) | MP4 |
| 28/11 | `vozes.py` ganha **voz por fala** ("vídeo longo com diálogo") | `vozes.py:21-22` (data no cabeçalho) |
| 28/11 | `longo2d-B`: **longo 2D 16:9** de 7:34 a 60 q/s, com `CAPITULOS` e várias vozes | `videos/longo2d-B/roteiro.py:28,43`; MP4 |
| 30/11 | Lote de Shorts 2D "história absurda" (`short2d-11`, `short2d-12`, `short2d-13`, `short2d-14`, `short2d-15`, `short2d-16`; `short2d-17` e `short2d-18` sem MP4) com `VOZES`/`LINHAS` e `impacto()` nas páginas | `videos/*/roteiro.py`; `short2d-12/pagina.html` |

Observação: as melhorias 2D de 22–30/11 (mascote v2 com antecipação, pulo, piscada e asas; `cameraSoco`; partículas de emoji; 60 q/s) estão **nas páginas dos vídeos** (`videos/short2d-08/pagina.html:176-235`), não no motor.

## Fase 3 — Motor 3D (5/12/2026)

Sequência da sexta-feira 5/12, pelas datas dos arquivos (horário local):

| Hora | Arquivo / fato | Significado |
|---|---|---|
| 18:23 | `backups/motor-antes-do-3d-2026-12-05.zip` | cópia do motor **antes** do 3D |
| 18:34 | `motor/sons_cine.py` | efeitos e trilha "de cinema" |
| 18:40 | `motor/retencao.py` | nota de retenção do roteiro |
| 18:42 | `docs/3d/1-diagnostico-e-benchmark.md`, `2-tendencias-e-linha-editorial.md` | diagnóstico do motor 2D e referências |
| 18:57 | `docs/3d/4-relatorio-2026-12-05.md` | relatório do piloto (1ª versão) |
| 19:04 | `motor/vendor/three` (Three.js 0.187.0) | biblioteca 3D entra no projeto |
| 19:09 | `vozes.py` (opção `frase_inteira`) | entonação mais natural |
| 19:10–19:28 | `campo.js`, `atores.js` (v2), `efeitos.js`, `diretor.js` | mundo, personagens, efeitos, diretor |
| 19:14 / 19:54 | pasta e MP4 `teste16x9` ("16x9 test", 40,7 s) | **primeiro teste 16:9 em 3D** |
| 19:22 | `backups/qa_audio-antes-do-longo.py` | revisão de áudio com reconhecedor de voz já existia |
| 19:25 / 20:30 | pasta e MP4 `short3d-02` | 2º episódio 3D |
| 19:36 | `backups/animar-antes-das-partes.py` | **antes** de `--parte`/`--montar` |
| 19:43 | `base.js` (pipeline final) | AO, DOF, bloom, cor, desfoque de movimento |
| 19:43 | `videos/vozes-narrador/` (A-Andrew, B-Brian, C-Ava) | amostras para escolha do narrador |
| 19:56 | a diretriz editorial privada | diretriz permanente do canal |
| 20:02 | `ferramentas/radar.py` | radar de oportunidades |
| 20:15 | `motor/motor3d/serie.js`; `backups/qa3d-antes-do-longo.py` | episódio-padrão; QA antes das mudanças para o longo |
| 20:25 | `docs/3d/3-motor-3d.md` (v2) | documentação do motor |
| 20:34 | MP4 `piloto3d` (26,1 s, 1080×1920, 60 q/s) | **piloto 3D** (nota 100) |
| 21:53–21:58 | `bichos.js`, `cidade.js`, `mundo.js` | vaca/zebra, cidade/torre, objetos novos |
| 22:10 | MP4 `short3d-03` | 4º episódio 3D |
| 22:11 / 22:15 | `qa3d.py`; `ferramentas/thumb.py` | QA ampliado; miniaturas 3D |
| 23:12 | pasta `longo3d-A` (`cena-v1.js`, `cenarios-v1.js` ao lado das versões finais) | vídeo longo; versões 1 guardadas |
| 23:19 | `motor/animar.py` (última edição) | `--parte K/N` e `--montar N` presentes (entre 19:36 e 23:19) |

Modificações em `animar.py` entre o snapshot de 5/12 e hoje (diferença calculada, +133 −13 linhas): modo `motor3d`, servidor local `motor.local`, volume e formato da boca, validação por página, `sons_cine`, `mixar_cinema`, `--parte`, `--montar`, `fps` e verificação do limite de 259 caracteres. Mudanças em `vozes.py`: **1 linha** (`frase_inteira`, `vozes.py:110`).

## Fase 4 — Produção 3D em série (6/12/2026)

| Hora | Fato | Evidência |
|---|---|---|
| 00:55 | MP4 `longo3d-A`, **longo 16:9 de 6:21**, 60 q/s; qa3d 96 | `ffprobe`; `aprovacao.json` |
| 07:11–07:49 | `short3d-04`, `short3d-05`, `short3d-06` (Shorts 3D) com qa3d 100 / 95 / 100 | MP4 e `aprovacao.json` |
| 15:35 | `ferramentas/folha_linhas.py` | folha de quadros por linha |
| 17:20 | `qa_audio.py`: números por extenso com várias palavras ("twenty eleven", "six hundred twenty eight thousand"...) | `qa_audio.py:22-28,92-98` |
| 21:05 | MP4 `longo3d-B`, **longo 16:9 de 8:06,8**, 10 capítulos, 81 falas; qa3d 100 | `ffprobe`; `aprovacao.json`; `roteiro.py:14` |
| 6/12 (dia) | Correções de câmera na cena do menino, laboratório e parque; sobreposição de textos; partes 1, 5, 7, 8 e 9 regravadas | `videos/longo3d-B/cena.js` (planos por `camFn`) |

## Resumo quantitativo (lido do disco em 6/12/2026)

| Item | Valor |
|---|---|
| Pastas em `videos/` | 42 (36 com MP4 final; o resto é exemplo, amostras de voz, pacotes `zip-pt` e dois rascunhos sem MP4) |
| Vídeos 2D (com MP4 final) | 27 |
| Vídeos 3D (com MP4 final) | 9: `piloto3d`, `short3d-02`, `short3d-03`, `teste16x9`, `longo3d-A`, `short3d-04`, `short3d-05`, `short3d-06`, `longo3d-B` |
| Linhas não vazias em `motor/motor3d/*.js` | 1.692 |
| Scripts novos em `motor/` | `sons_cine.py` 147, `qa3d.py` 193, `qa_audio.py` 127, `retencao.py` 73 |
| Documentos novos em `docs/` | 6 (`docs/3d/1`–`5` e a diretriz editorial privada) |

## O que **não** consta do histórico

- Quem escreveu cada trecho e por quê (sem Git).
- O conteúdo original de `animar.py` e `vozes.py` anteriores a 23/11 e 28/11.
- Quantas iterações falhas existiram entre as versões; só as saídas finais ficaram em disco (e as marcadas `-v1`).
- Resultado de audiência de qualquer vídeo: **não foi medido neste trabalho** e não deve ser inferido da nota técnica.
