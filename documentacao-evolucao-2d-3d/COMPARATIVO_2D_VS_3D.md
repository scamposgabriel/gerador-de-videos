# Comparativo técnico: motor 2D × motor 3D

Cada célula cita a evidência (arquivo e linha, ou documento). "2D" = o que o projeto fazia **antes** do motor 3D de 5/12/2026, o que inclui o pacote original (21/11) e as melhorias 2D feitas entre 21/11 e 30/11 nas páginas dos vídeos. "3D" = sistema em 6/12/2026.

> **Como ler o "2D":** o pacote original (arquivos de 21/11/2026 12:09:28) trouxe o motor de Reels 2D e o de tutorial. As páginas `videos/*/pagina.html` dos Shorts de 22–30/11 já tinham personagem 2D animado, câmera por transformação e socos de zoom. Essas melhorias foram feitas **dentro das páginas dos vídeos**, não no motor; por isso aparecem aqui como "2D evoluído".

## Tabela principal

| Elemento | Versão original 2D | 2D evoluído (22–30/11) | Sistema atual (3D) |
|---|---|---|---|
| **Construção visual** | Uma página HTML/CSS/SVG fotografada quadro a quadro. `docs/04_VIDEO_ANIMADO.md:9-11`: abre a página no Edge (1080×1920, densidade 2), chama `iniciar(TL)` e, a cada quadro, `render(t)` + foto | mesma ideia, páginas maiores (≈ 46–64 KB em Shorts; 131 KB em `longo2d-B`) | Página mínima (`videos/piloto3d/pagina.html`: só `<canvas>` e `import map`) + módulo `cena.js`; desenho por WebGL (`motor/motor3d/base.js`). O `render(t)` continua dependendo só de `t` (`serie.js:67`) |
| **Cenários** | Fundo quente com piso em perspectiva e poeira (`docs/04:55`); fundo de raios em degradê (`docs/3d/1:11`); ilustração SVG | idem, por vídeo | Mundos 3D por código: céu em shader, sol com sombras, neblina, praia e mar, cidade, campo, laboratório, tribunal, parque (`mundo.js`, `campo.js`, `cidade.js`, `videos/longo3d-B/cenarios.js`). Sem arte de terceiros (`mundo.js:2`) |
| **Personagens** | Lumi desenhado em SVG (`docs/04:92`); PNGs por pose (opcional) | Mascote próprio em SVG com troca de pose, antecipação, pulo, piscadas e asas (`videos/short2d-08/pagina.html:176-216`) | Bonecos 3D articulados e mascote 3D (`atores.js`): tronco, membros, mãos com dedos, sapatos, roupas, rosto desenhado em textura de canvas. **Sem esqueleto com pele** (busca por `SkinnedMesh`: nenhuma ocorrência); as juntas são grupos rígidos |
| **Animações** | Entrada na palavra (`quando()`/`entra()`), câmera por quadros-chave | poses encadeadas, `cameraSoco` (zoom + tremor), partículas de emoji (`pagina.html:229-235`) | Poses fluidas com atraso entre juntas (`atores.js:155-178`), gesto de ênfase em palavras fortes, respiração, microsacadas, piscadas; troca de pose sem "pulo". Continuam sendo animações **procedurais**, sem captura de movimento |
| **Boca / voz** | — (Lumi: sem ligação precisa) | A boca abre e fecha por `falaAmp(t)` = **tempo das palavras × seno** (`videos/short2d-08/pagina.html:143-147`); não lê o áudio | `animar.py:121-139`: **volume (RMS) e centroide espectral da voz a cada 1/60 s** → abertura e formato (redondo/largo) da boca (`atores.js:66-76`). Não é sincronia por fonema/visema (limitação) |
| **Câmeras** | `KCAM`: quadros-chave com suavização e borrão de movimento só nas passagens rápidas (`docs/04:23`). É câmera 2D (translate/scale) | `camera()` por `transform` SVG e `cameraSoco` | Câmera de perspectiva real (`THREE.PerspectiveCamera`, `serie.js:11`): trilhos Catmull-Rom, `dolly`, `orbita`, câmera na mão e tremor (`diretor.js:7-15`), foco e abertura por plano; planos gerados por episódio (ex.: `videos/longo3d-B/cena.js`, bloco "planos") |
| **Iluminação** | Nenhuma luz real; sombras desenhadas (filtro SVG `adesivo`, sombra do cartão) | idem | Luz direcional com sombras (`PCFShadowMap`, `base.js:76`), luz de contorno por material (`base.js:36-48`), reflexos de estúdio (PMREM, `base.js:81-83`), oclusão de ambiente própria (`base.js:86-107`), sombra de contato sob os bonecos (`atores.js:187`) |
| **Profundidade de campo** | Não existia (`docs/3d/1:15`: "não existia") | — | Passe próprio de DOF (`base.js:114-131`); desfoque de movimento por subquadros (`base.js:167-176`) |
| **Efeitos especiais** | Tremor de câmera nos impactos (`impacto(t, força)`, `docs/04:44`), varredura diagonal, ícones adesivo | explosão de partículas de emoji; `impacto()` em `short2d-12` (6 usos) | Explosão com bola de fogo por shader de ruído, fumaça, onda de choque, areia, destroços (`efeitos.js:80-145`); faíscas, fedor, poeira, cacos de vidro; chuva e raio (`cidade.js`); mar com ondas e espuma (`mundo.js:56-120`) |
| **Física / colisões** | Não havia | — | **Simples e pré-calculada**: "gravidade, quique com perda, parada no chão" (`efeitos.js:61`), com semente e lida por tempo. Não há motor de física de terceiros. A onda de líquido viscoso (`videos/longo3d-B/enchente.js`) é um **modelo próprio**: tempo de chegada por fast-marching/Dijkstra em grade ao redor dos prédios, altura da crista + poça, destroços integrados a 1/30 s (`enchente.js:1-2,62,75`). É um modelo cinematográfico, **não** uma simulação de fluido Navier-Stokes |
| **Narração** | Edge TTS frase a frase com respiro (20/11), ElevenLabs e voz do Windows como alternativas (`vozes.py` cabeçalho) | voz por fala, para diálogos (28/11: `longo2d-B`) | Mesma base + `frase_inteira` (entonação mais natural, 5/12, `vozes.py:110`), vozes múltiplas por linha (`videos/longo3d-B/roteiro.py`), tratamento e mixagem em duas passagens (`animar.py:207-229`) |
| **Música e efeitos sonoros** | Trilhas sintetizadas `suave`/`batida`/`lofi` e efeitos básicos (`trilha.py`) | idem | `sons_cine.py`: efeitos de cinema e **trilha em seções** (`suspense`, `contagem`, `silencio`, `caos`, `comico`) pedidas pela página por evento `__musica` |
| **Renderização** | 30 q/s (`FPS = 30`, `animar.py:24`); retratos JPEG pelo `ffmpeg` (`image2pipe` → `libx264`) | 60 q/s por `CONFIG fps` (MP4 em 60 q/s mais antigo encontrado: `short2d-08`, 23/11 21:17; antes disso os MP4 têm 30 q/s) | Mesmo canal (JPEG 95 → libx264, CRF 16; 18 no longo `longo3d-B`) com WebGL + GPU; **partes** (`--parte K/N`) e **montagem** (`--montar N`) para vídeos longos (`animar.py:283-293`) |
| **Formatos** | 1080×1920 (Reels) e 2560×1440 (tutorial); 16:9 em 1920×1080 existe em 2D: `longo2d-A` (8:18, 30 q/s, 21/11) e `longo2d-B` (7:34, 60 q/s, 28/11) | Shorts 1080×1920 | Shorts 1080×1920 (`piloto3d`, `short3d-02`, `short3d-03`, `short3d-04`, `short3d-05`, `short3d-06`), 16:9 curto (`teste16x9`, 40,7 s) e longos 16:9 (`longo3d-A` 6:21, `longo3d-B` 8:06,8). Documentários em capítulos: `longo2d-B` (2D, `CAPITULOS` em `roteiro.py:43`) e `longo3d-B` (3D, `CAPITULOS` em `roteiro.py:14`) |
| **Controle de qualidade** | `qa.py`: resolução, FPS, decodificação, **congelamento > 1 s**, quadros repetidos, tela preta, volume e pico; `verificar_textos.py` | idem | `qa3d.py`: nota 0-100 com 22 itens ponderados e itens obrigatórios (movimento ≤ 0,5 s parado, novidade a cada 4,5 s, cortes, exposição, nitidez, sincronia som-imagem, validação de cena, voz reconhecida ≥ 95 %, voz ≥ 12 dB acima do fundo, retenção). Mais `retencao.py` (roteiro) e `qa_audio.py` (reconhecedor de voz). `diretor.js:161` valida e corrige o enquadramento antes de gravar |
| **Validação antes de gravar** | Aviso de texto menor que 26 px; `verificar_textos.py` | — | `validar()`: assunto enquadrado e visível, câmera fora do chão, pés no chão, movimento sem teleporte, legenda sem cobrir rosto; corrige câmera/legenda sozinho e reporta o resto (`diretor.js:1-3,161`) |

## Medições comparáveis (feitas pelo próprio projeto)

Fonte: `docs/3d/4-relatorio-2026-12-05.md`. As **mesmas medidas** do `qa3d.py` aplicadas a um Short 2D ("bocejo") e ao piloto 3D ("baleia"):

| Medida | Short 2D (bocejo) | Piloto 3D (baleia) |
|---|---|---|
| Nota das medidas de imagem e som | 64/100 (reprovado) | todas aprovadas |
| Maior trecho parado | 1,43 s | 0,10 s |
| Quadros quase parados | 13,7 % | 0,8 % |
| Movimento no 1º segundo | 0,010 | 0,031 |
| Maior intervalo sem novidade | 4,7 s | 3,2 s |

Ressalvas do próprio relatório: critérios e pesos foram definidos pelo autor do motor; a nota mede defeitos objetivos e **não prevê visualizações**. No vídeo 2D os cortes são detectados pela imagem; no 3D, pelos planos marcados e conferidos na imagem.

## Notas finais dos vídeos 3D (`videos/<x>/saida/aprovacao.json`, lidas em 6/12/2026)

| Vídeo | Formato | Duração | Nota qa3d | Narração reconhecida (mixagem) |
|---|---|---|---|---|
| piloto3d | 9:16 | 26,1 s | 100 | 98,6 % |
| short3d-02 | 9:16 | 31,9 s | 100 | 95,3 % |
| short3d-03 | 9:16 | 33,6 s | 100 | 97,0 % |
| maratona (teste) | 16:9 | 40,7 s | 100 | 97,1 % |
| longo3d-A | 16:9 | 6:21 | 96 | 95,0 % |
| short3d-04 | 9:16 | 39,3 s | 100 | 96,4 % |
| short3d-05 | 9:16 | 36,8 s | 95 | 98,2 % |
| short3d-06 | 9:16 | 38,7 s | 100 | 96,3 % |
| longo3d-B | 16:9 | 8:06,8 | 100 | 97,5 % |

Os vídeos 2D antigos têm `controle_de_qualidade.json` (QA básico, sem nota) e **não** foram pontuados com o `qa3d.py` em lote; só o "bocejo" foi usado na comparação acima.

## Itens que mudaram de natureza (e não só de grau)

1. **Perspectiva real** em vez de transformações 2D de uma imagem: cada plano passa a ser informação nova (`docs/3d/1:14`).
2. **Determinismo mantido**: `render(t)` continua sendo função só do tempo (`serie.js:67`), o que permite regravar qualquer trecho (usado em `--parte`).
3. **QA com nota**: o antigo "APROVADO" só dizia que o arquivo era íntegro (`docs/3d/1:23`); o novo mede movimento, ritmo, imagem, som e cena.
4. **Dependência de hardware**: o 2D rodava só com Edge; o 3D exige GPU para WebGL (`animar.py:146`, flags de GPU quando `motor3d=True`).

## O que NÃO mudou

Roteiro em `roteiro.py`, vozes Edge TTS, legendas palavra a palavra, mixagem com `sidechaincompress`, ffmpeg e o `qa.py` básico (`docs/3d/1:26`). O modo 2D continua gravando: o 3D só liga com `motor3d=True` (`animar.py:143,151-157`). Os dois modos usam o mesmo `animar.py`.
