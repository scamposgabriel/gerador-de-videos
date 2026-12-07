# Arquitetura atual do sistema (6/12/2026)

Descreve como o gerador funciona **hoje**, só com o que está no código e nos arquivos. Para o desenho dos fluxos, ver `DIAGRAMA_ARQUITETURA.md`. Nenhum arquivo do projeto foi alterado.

## 1. Visão em uma frase

Um único programa orquestrador em Python (`motor/animar.py`) gera a narração, monta a linha do tempo, abre uma página no Edge, pede à página que desenhe o instante `t` e "fotografa" cada quadro para o ffmpeg. O que a página desenha é HTML/SVG (modo 2D) ou WebGL com Three.js (modo 3D, `CONFIG["motor3d"] = True`). O som é sintetizado e mixado à parte; um conjunto de verificadores mede o resultado.

## 2. Estrutura de pastas

| Pasta / arquivo | Conteúdo | Origem |
|---|---|---|
| `.claude/skills/` | 3 skills: `pesquisa-viral`, `roteirista`, `gerador-de-video` (SKILL.md) | original, **sem edição desde 21/11** |
| `CLAUDE.md`, `AGENTS.md`, `README.md`, `CONTRIBUTING.md` | instruções e guia | originais, **sem edição desde 21/11** |
| `motor/` | núcleo (ver seção 3) | misto |
| `motor/motor3d/` | 9 módulos JavaScript do motor 3D | **novo** |
| `motor/vendor/three/` | Three.js 0.187.0 (build + addons) | **novo** |
| `motor/vendor/whisper-small.en/` | modelo do reconhecedor de voz (~480 MB) | **novo** |
| `ferramentas/` | `capa.py`, `verificar_textos.py`, `pesquisa_youtube.py` (originais); `thumb.py`, `folha_linhas.py`, `radar.py` (novos) | misto |
| `videos/<nome>/` | um vídeo por pasta: `roteiro.py` + `pagina.html` (2D) ou `cena.js` (3D) | por vídeo |
| `docs/` | `01`–`04` originais; `3d/` (5 documentos) e uma diretriz editorial privada, novos | misto |
| `backups/` | cópias de segurança feitas durante o 3D (ver `HISTORICO_DE_MUDANCAS.md`) | novo |
| `pesquisas/` | relatórios de pesquisa e roteiros (editorial, não é código do motor) | novo |

## 3. Módulos do núcleo (`motor/`)

| Arquivo | Papel | Status |
|---|---|---|
| `animar.py` | orquestrador (337 linhas; eram 217 no último snapshot pré-3D) | modificado |
| `vozes.py` | gera `<id>.wav` e `<id>.palavras.json` por fala (Edge, ElevenLabs, Windows) | original com ajustes |
| `trilha.py` | música (`suave`, `batida`, `lofi`) e efeitos básicos sintetizados | original, intacto |
| `sons_cine.py` | efeitos de cinema e trilha em seções | novo |
| `qa.py` | controle técnico básico | original, intacto |
| `qa3d.py`, `qa_audio.py`, `retencao.py` | aprovação com nota, revisão de áudio, estrutura do roteiro | novos |
| `gravar.py`, `camada.js`, `tts_windows.ps1` | **modo tutorial** (grava página web real em 2560×1440) | originais, intactos |

## 4. Contrato entre o Python e a página

### 4.1 Entrada: `roteiro.py` do vídeo
Variáveis lidas por `animar.py` (`carregar_roteiro`, linhas 27-33) e `retencao.py`:
- `CONFIG`: `tela` (padrão 1080×1920), `fps`, `voz`, `motor3d`, `trilha`, `trilha_estilo`, `crf`, `saida`, `intro`, `folga`, `fim`, `vol_musica`, `duck_musica`, etc. Exemplo real (`videos/longo3d-B/roteiro.py`): `tela=(1920,1080)`, `fps=60`, `trilha_estilo="cinema"`, `crf=18`.
- `FALAS`: lista de falas (`id`, `cena`, `fala`, opcional `voz`).
- No 3D: `LINHAS` (cena, quem fala, fala, folga) e `BATIDAS` (tipo da batida, imagem, efeito, câmera, transição) para o verificador de retenção; documentários longos usam `CAPITULOS` (em `longo3d-B`, 10 capítulos) que o próprio `roteiro.py` expande em `FALAS`.

### 4.2 Linha do tempo (`TL`)
`animar.py:42-60` (`linha_do_tempo`) soma as durações dos WAV: `intro → fala 1 → folga → fala 2 … → fim`. Cada cena recebe `{id, cena, ini, dur, fala, palavras[{t, d, w}]}`. No 3D, `amplitude_das_falas` (`animar.py:121-139`) acrescenta `amp`, `redondo` e `ampFps`. A linha do tempo é gravada em `%LOCALAPPDATA%\Temp\gerador_videos\<vídeo>\linha_do_tempo.json`.

### 4.3 Saída da página
`async iniciar(TL)` monta a cena e devolve **eventos de som** (`{t, som, vol, ...}`); `render(t)` desenha o instante `t`. No 3D a página também expõe `window.__plano` (planos, impactos, validação), que o Python grava em `saida/plano_render.json` e `saida/eventos_som.json` (`animar.py:159-172`).

## 5. Servir os arquivos sem internet (3D)

Módulos ES não abrem em `file://`. `_servir_3d` (`animar.py:105-118`) intercepta `http://motor.local/**` com `ctx.route` e entrega `/motor/...` a partir de `motor/` e `/video/...` a partir da pasta do vídeo, com bloqueio de caminho fora da raiz (`is_relative_to`). O `importmap` das páginas mapeia `three` para `/motor/vendor/three/build/three.module.js`.

## 6. O motor 3D por dentro

```
videos/<ep>/cena.js
   ├─ episodio(TL, {...})           // motor3d/serie.js: tempo preso à narração, boca/gestos, atuação, finalizar()
   │     ├─ criarPipeline(...)      // base.js: render + AO + DOF + bloom + cor + desfoque de movimento
   │     ├─ criarDiretor(...)       // diretor.js: planos de câmera, foco, tremor
   │     └─ criarHud(...)           // diretor.js: legenda palavra a palavra, carimbos, selo de jogo recorrente
   ├─ mundo/atores/efeitos          // atores.js, mundo.js, campo.js, cidade.js, bichos.js, efeitos.js (+ módulos do episódio)
   └─ E.finalizar({planos, mundo, impactos, atores, carimbos, sons, secoes, ...})
         ├─ validar(...)            // antes de gravar: enquadramento, pés, legenda, teleporte
         ├─ window.__plano = {...}  // relatório para o Python
         └─ window.render = (t) => P.desenhar(cena, camera, t, atualizar)
```

Pontos de projeto confirmados no código:
- **Determinismo**: `render(t)` depende só de `t` (`serie.js:67`). Física e partículas são precalculadas com semente e "lidas por tempo" (`efeitos.js:2,61`; `enchente.js:62`).
- **Planos presos à fala**: `W(n, "palavra")` devolve o instante da palavra (`serie.js:19`), de modo que cortes e efeitos nascem da narração.
- **Validação com correção**: `diretor.js:161` mede cada plano; recua/aproxima a câmera, centraliza o assunto, sobe a câmera, move a legenda e encosta os pés no chão; o que sobra aparece no terminal e derruba a nota (`docs/3d/3-motor-3d.md`, seção "O que a validação corrige sozinha").
- **Episódio = descrição**: o episódio só descreve mundo, atuação, planos e sons; tudo que se repete (marca, selo, HUD, validação) está em `serie.js` (`serie.js:1-2`).

## 7. Renderização

`desenhar()` (`animar.py:142-199`):
1. Lança o Edge (`channel="msedge"`; no 3D com `--ignore-gpu-blocklist --enable-gpu`), contexto com `viewport = tela` e `device_scale_factor = densidade` (2 por padrão).
2. Carrega a página, chama `iniciar(TL)`, lê `__plano` e imprime a validação.
3. Modo foto (`--fotos t1,t2`): `render(t)` + `screenshot` PNG em `saida/fotos`.
4. Modo vídeo: para cada quadro `render(i/FPS)` + `screenshot(type="jpeg", quality=95)` → `ffmpeg` (`image2pipe`, `libx264`, `-crf` do CONFIG, perfil high, BT.709).
5. Vídeos longos: `--parte K/N` grava só a faixa de quadros da parte K em `parte_KK.mp4`; `--montar N` concatena (`-f concat -c copy`), mistura o áudio e roda a aprovação (`animar.py:283-293`). Possível porque `render(t)` é puro.

Velocidade: o `docs/04` original mede ~0,2 s por quadro no 2D. O 3D usa GPU; no log da última gravação de parte (3245 quadros de 60 q/s) o tempo ficou em torno de 5 a 6 minutos por parte (tempos impressos pelo próprio `animar.py`, não um benchmark controlado).

## 8. Áudio

1. `vozes.gerar` → WAV por fala (44,1 kHz mono), com respiro e tempo por palavra.
2. `narracao()` (`animar.py:88-99`) cola as falas numa faixa única.
3. `trilha.efeitos` converte os eventos da página em sons; no 3D, `sons_cine.registrar()` acrescenta os efeitos de cinema (`animar.py:299-301`).
4. Trilha: `sons_cine.cinema` (3D, em seções pedidas pela página), `trilha.batida`, `trilha.lofi` ou `trilha.musica` (`animar.py:302-310`).
5. Mixagem 3D (`mixar_cinema`, `animar.py:207-229`): voz com filtros e compressor; música e efeitos sob `sidechaincompress`; `voz_mixada.wav` e `fundo.wav` ficam no disco para o `qa_audio` medir a relação voz/fundo; `loudnorm` em duas passagens (I=-14, TP=-1,5).

## 9. Controle de qualidade (camadas)

| Camada | Quando | O que mede |
|---|---|---|
| Validação da cena (`diretor.js`) | antes de gravar | enquadramento, câmera, pés, legenda, teleporte |
| `retencao.py` | antes/depois | estrutura do roteiro (tipos de batida, gancho, loop); nota 0-100 |
| `qa.py` | depois | resolução, FPS, decodificação, congelamento, quadros repetidos, tela preta, volume |
| `qa3d.py` | depois | nota 0-100; aprovado com ≥ 85 e nenhum obrigatório reprovado |
| `qa_audio.py` | depois | reconhecedor de voz na voz sozinha e na mixagem; dB da voz sobre música+efeitos |

Limite declarado pelo próprio `qa3d.py:9`: graça, naturalidade da voz e emoção ficam em "conferir a olho e ouvido".

## 10. Fluxo de um episódio 3D (como se faz hoje)

1. Pesquisa e roteiro aprovados (skills `pesquisa-viral` e `roteirista`; as skills **não** descrevem o modo 3D, ver limitações).
2. Copiar uma pasta 3D existente (ex.: `videos/longo3d-B`, `videos/short3d-04`) e escrever `roteiro.py` (`CONFIG` com `motor3d=True`) e `cena.js` (mundo, atores, planos, sons).
3. `py motor/animar.py videos/<ep> --fotos t1,t2,...` e olhar os quadros; ler a validação impressa.
4. `py motor/animar.py videos/<ep>` (curto) ou `--parte K/N` + `--montar N` (longo).
5. `py motor/qa3d.py videos/<ep>` até APROVADO; `py ferramentas/thumb.py videos/<ep>` para miniaturas.
6. Entregar arquivos; nunca publicar (regra de `CLAUDE.md`).

## 11. Limitações da arquitetura (fatos do código)

- Cada episódio exige `cena.js` próprio; a parte reaproveitável é `serie.js` + módulos de mundo/atores (`docs/3d/3:56`).
- Lip sync por volume e formato espectral, não por fonema (`animar.py:121-139`).
- Sem esqueleto com pele nem mocap; sem física de terceiros.
- Cache de vozes por `id` da fala: mudar o texto ou a voz de uma fala exige apagar os arquivos dela ou usar `--refazer-vozes` (`vozes.py:21-22`).
- Limite de 259 caracteres do caminho no Windows (`animar.py:260-267`).
- O QA de áudio depende de `faster-whisper`, que **não está no `requirements.txt`**.
- Serviço de voz não oficial (`README.md` seção 7): pode mudar sem aviso; o código tem laços de nova tentativa (`vozes.py:70`).
