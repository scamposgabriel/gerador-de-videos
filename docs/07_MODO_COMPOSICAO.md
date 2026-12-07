# Modo composição (2D, 3D e híbrido por cena) — v0.5

Fonte única sobre o modo `producao: {motor: composicao}`. Skills, `CLAUDE.md` e `AGENTS.md` apontam para cá.
O motor clássico (`scenes/pagina.html` + `runtime.js`) e o `hibrido` experimental continuam como estavam.

## 1. O que está pronto e o que não está

| Capacidade | Situação |
|---|---|
| Cena 2D, 3D ou híbrida escolhida por cena; transições `corte`, `fade`, `zoom`, `deslizar`, `iris` | Pronto, testado |
| Personagem 3D em GLB (esqueleto, morph targets, `AnimationMixer`, troca suave de gestos) | Pronto, testado com o robô Orbi |
| Personagem 2D a partir das poses da marca (entradas, gestos, boca e piscada opcionais) | Pronto; a boca exige configurar `personagem.yaml` pose a pose |
| PBR, sombras suaves, oclusão de ambiente, bloom, profundidade de campo, ACES, vinheta, partículas | Pronto (pós-processamento próprio, simples) |
| Diretor de câmera (enquadra pontos dentro da área segura; planos, órbita, aproximação) | Pronto. Foco seletivo é animado pela cena |
| Boca sincronizada | **Visemas a partir das letras** + tempo de cada palavra + energia do áudio. Não é alinhamento forçado de fonemas |
| Narração | Edge TTS (não oficial), vozes do Windows (`provedor: windows`, offline) ou WAV próprio (`provedor: arquivo`). Tempos do arquivo próprio: `.palavras.json` ou faster-whisper. Voz e ritmo podem mudar por cena |
| Mundo 3D contínuo com várias câmeras (`cinema3d`, seção 10) | Pronto, testado no Windows com GPU; personagens e cenários são procedurais e simples |
| Piper (voz local) | **Experimental, nunca testado** |
| Efeitos sonoros sintetizados, ducking, normalização, controle de pico | Pronto |
| Música | Um arquivo seu, com licença declarada, ou a trilha sintetizada em seções (`audio.trilha: cinema`, seção 10); não há biblioteca de música |
| Gravação em segmentos, paralelismo, cache, retomada | Pronto, testado |
| QA técnico, visual, de áudio e editorial automáticos | Pronto. **Não aprova arte**: isso é sempre de uma pessoa |
| Retenção | Apenas heurística, sem previsão |
| Simulação física, cabelo, tecido, motion capture, path tracing | Não existe |
| GPU | Perfil opcional (`VIDEO_PERFIL_WEBGL=gpu`); o padrão é CPU (SwiftShader) |

## 2. Instalar

```bash
python -m pip install -e ".[dev]"
python -m playwright install chromium
npm ci --ignore-scripts
python -m engine verificar-ambiente
```

Extras opcionais: `.[asr]` (conferir a fala e obter tempos de um áudio próprio; baixa um modelo de cerca de 460 MB do
Hugging Face no primeiro uso) e `.[personagem]` (Pillow, só para `camadas-boca`).

## 3. Do zero ao vídeo

```bash
python -m engine novo episodes/meu-video --marca orbi --titulo "Meu vídeo"
python -m engine validar episodes/meu-video
python -m engine preview episodes/meu-video
python -m engine folha episodes/meu-video --quadros 12
python -m engine cena episodes/meu-video abertura
python -m engine episodio episodes/meu-video
python -m engine episodio episodes/meu-video --formato youtube_longo
python -m engine status episodes/meu-video
python -m engine exportar episodes/meu-video entrega/
```

`novo` e `storyboard` nunca sobrescrevem arquivos. `retomar` continua uma gravação interrompida (é o mesmo que rodar
`episodio` de novo: o que já ficou pronto vem do cache). `exportar` copia vídeo, capa e relatórios e **não publica nada**.

Modos (`--modo`): `preview` (metade do tamanho, 30 fps), `homologacao`, `producao` (padrão).

## 4. Contratos

Pasta do episódio: `briefing/`, `research/`, `scripts/roteiro.yaml`, `scenes/storyboard.yaml`, um módulo `.js` por cena
em `scenes/` e `assets/assets.yaml` (origem e licença de cada item).

```yaml
# scenes/storyboard.yaml
episodio: meu-video
plataforma: vertical_universal        # config/platforms.yaml
pagina: compositor
producao: {motor: composicao, fps: 60}   # 24, 30 ou 60
tempos: {intro_s: 0.2, folga_s: 0.35, fim_s: 0.8}
audio: {musica: false, efeitos: true}
cenas:
  - cena: abertura                    # mesmo nome usado no roteiro
    tecnica: 3d                       # 2d | 3d | hibrido
    modulo: abertura.js
    ini_s: 0                          # opcional: instante fixo; a voz nunca é acelerada para caber
    voz_offset_s: 0.1                 # opcional
    transicao: {tipo: iris, dur: 0.5, foco: [0.5, 0.45], foco_horizontal: [0.6, 0.5]}
    params: {legendas: false, selo: false}
    visual: ["o que a pessoa precisa ver"]
capa: {titulo: "…", instante_s: 1.2}  # ou {modulo: capa.js}
entrega: {video: "Nome.mp4", capa: "Nome - capa.png"}
```

```yaml
# scripts/roteiro.yaml
voz: {provedor: edge, nome: pt-BR-FranciscaNeural, ritmo: "+0%", idioma: pt-BR, pronuncia: {"3D": "três dê"}}
cenas:
  - {id: "01", cena: abertura, objetivo: "…", narracao: "…"}
  # com provedor: arquivo →  audio: assets/voz/01.wav
```

## 5. Módulo de cena

```js
export default async function (ctx) {
  // monte o visual dentro de ctx.root
  return { render(t) {}, subjects(t) { return []; } };   // subjects é opcional
}
```

**Regra:** `render(t)` depende só de `t`. Sem `Date.now`, sem `Math.random`, sem animação CSS, sem acumular estado entre
quadros. Qualquer quadro precisa poder ser desenhado em qualquer ordem. Para aleatoriedade use `rng(semente)`.

| `ctx` | Conteúdo |
|---|---|
| `root`, `cena`, `params`, `brand` | elemento da cena, dados da linha do tempo, parâmetros, marca |
| `layout` | `W`, `H`, `vertical`, `safe {x,y,w,h}`, `captionY`, `contentBottom` (fim da área livre acima da legenda), `buttons` |
| `ini`, `fim`, `dur` | tempos da cena (segundos do vídeo) |
| `cue(palavra, n, fração)` | instante em que a narração diz a palavra; sem ela, a fração da cena |
| `mouth(t)` | forma da boca naquele instante |
| `sfx(t, som, extra)` | agenda um efeito sonoro |
| `subject(nome, elemento)` | objeto que o QA precisa ver inteiro e sem legenda por cima |
| `asset(caminho)` | URL de um arquivo do episódio |

Em cenas 3D, declare os objetos em `subjects(t)` com `screenRect(pontos, camera, W, H)`.

**Muitas cenas 3D:** o navegador mantém poucos contextos WebGL. O compositor mantém vivas só as duas cenas 3D usadas
por último e monta de novo quando precisa (mais um motivo para `render(t)` depender só de `t`; a montagem também deve
ser determinística). Os efeitos sonoros são colhidos na primeira montagem.

**Capa por módulo (`capa.modulo`):** o compositor não chama `render` da capa; desenhe já na montagem.

**Legenda:** objetos declarados não podem ser tocados por ela (tolerância de 4 px). Posicione o conteúdo acima de
`ctx.layout.contentBottom`; no horizontal a legenda fica bem mais alta que no vertical.

**Fonte:** a marca pode trazer a própria (`fonte` em `marca.yaml`); sem ela usa-se a Inter instalada pelo `npm ci`.
Não dependa de fontes do sistema: a largura do texto mudaria de uma máquina para outra.

## 6. Bibliotecas (`/engine/web/…`)

| Arquivo | Para quê |
|---|---|
| `lib/anim.js` | `ease`, `prog`, `track` (keyframes e spline), `pulse`, `rng` |
| `lib/d2.js` | `title`, `chip`, `drawPath`, `ring`, `bars`, `el`, `svg` |
| `lib/framing.js` | `frame`, `project`, `screenRect`, `inside` |
| `characters/puppet2d.js` | `puppet(ctx, {poses: [[t, nome]], x, y, height, gestures, enter, flip, mouth, blink})` |
| `characters/actor3d.js` | `actor3d(ctx, {parent, url, schedule: [{t, clip}], emotions, look})` |
| `three/stage.js` | `createStage`, `studioLights`; `stage.render({focus, aperture, bloom, ao, exposure, saturation, contrast, vignette})` |
| `three/camera.js` | `director(chaves, {W, H, safe})`, planos `geral`, `medio`, `close`, `detalhe` |
| `three/assets.js` | `loadModel`, `clipPlayer`, `setMorph` |
| `three/fx.js` | `dust`, `beam` |

Modelo de uso real: `episodes/exemplo-composicao/` (motion design, personagem 3D e híbrido).
Horizontal não é recorte do vertical: cada módulo decide o layout por `ctx.layout.vertical`.

## 7. Personagens e marcas

`brand/<nome>/marca.yaml` (cores, poses, fonte) e, opcionalmente, `personagem.yaml`.

- **3D:** `modelo3d: {arquivo: modelo/x.glb, cabeca: osso_da_cabeca}` e, se os nomes forem outros, o mapa de clipes e
  morph targets (veja `PADRAO_MODELO` em `characters/actor3d.js`). O Orbi é original, gerado por código:
  `python -m engine gerar-personagem3d`.
- **2D com boca:** em cada pose, onde a boca está (`centro`, `angulo`, `largura`) e os polígonos do que apagar e do que
  fica na frente; `python -m engine camadas-boca brand/<nome>` gera camadas transparentes **sem alterar a arte original**.
  É uma proposta até o dono da marca aprovar.

## 8. Cache, retomada e determinismo

Cada segmento tem uma chave com o conteúdo que o afeta (módulos, marca, motor, linha do tempo daquele trecho, formato e
qualidade). Mudou só a última cena: só os segmentos dela são refeitos. O segmento é gravado em arquivo temporário e
renomeado no fim, por isso uma interrupção não deixa cache corrompido. `output/status.json` mostra o andamento e
`reports/historico.jsonl` o histórico (contratos para qualquer interface futura; o motor não tem painel próprio).

Determinismo medido **na mesma máquina e no mesmo navegador**, perfil CPU: série x paralelo e ordem diferente produzem
os mesmos quadros (`tests/test_composicao_navegador.py`). Entre máquinas ou versões de navegador não há garantia.

## 9. QA

`reports/QA_FINAL.json` separa `tecnico`, `visual`, `audio`, `editorial`, `retencao` (heurística) e `artistico`
(sempre "REVISÃO HUMANA PENDENTE"). Passar no QA não significa que o vídeo está bom. Antes de entregar:

1. `folha` e `fotos`: olhe a abertura, cada transição, o meio de cada cena e o último quadro.
2. Ouça a narração inteira (o reconhecedor, quando instalado, só aponta suspeitas).
3. Confira cada afirmação com `research/pesquisa.yaml`.
4. Assista no celular, na proporção final.

## 10. Cinema 3D: um mundo só, várias câmeras

Para histórias em que o cenário e os atores continuam entre as falas (`engine/web/cinema3d/`). Convive com cenas 2D, 3D e
híbridas no mesmo vídeo. Exemplo completo: `episodes/exemplo-cinema3d/` (voz do Windows; em outro sistema, troque `voz`).

```yaml
# scenes/storyboard.yaml
producao: {motor: composicao, fps: 30, perfil_webgl: gpu, faixas_paralelas: 2}
audio: {efeitos: true, trilha: cinema}      # trilha: música sintetizada em seções; omita para não ter
cenas:
  - {cena: campo,  tecnica: 3d, modulo: mundo.js, continua: true, visual: ["…"]}
  - {cena: pessoa, tecnica: 3d, modulo: mundo.js, continua: true, visual: ["…"]}
```

```yaml
# scripts/roteiro.yaml
voz: {provedor: windows, idioma: pt-BR}
cenas:
  - {id: "03", cena: pessoa, objetivo: "…", narracao: "…", quem: pes, voz: {ritmo: "+12%"}}
```

```js
// scenes/mundo.js
import { cena3d } from "/engine/web/cinema3d/adaptador.js";
export default (ctx) => cena3d(ctx, (episodio, TL) => {
  const E = episodio({ chao, nomes });             // monte cenário e atores
  return E.finalizar({ planos, mundo, sons: E.sons, secoes: [[0, E.FIM, "comico"]] });
});
```

**Grupo contínuo:** cenas seguidas com `continua: true` e o mesmo `modulo` montam o módulo uma vez só. Dentro dele o tempo
é local (0 = começo do grupo) e `E.C(n).ini` é o começo da voz da fala n. Entre elas a transição é sempre corte (outra é
erro de contrato). Mudar qualquer fala do grupo regrava todos os segmentos do grupo.

**Quem fala:** `quem` no roteiro liga a voz à boca e aos gestos do ator (`E.falaDe(quem, t)`, `atuar(h, t, …, {quem})`).

**Bibliotecas:** `serie.js` (episódio), `diretor.js` (planos, `dolly`, `orbita`, letreiros, validação), `atores.js`
(`criarHumano`, `criarMascote`), `mundo.js`, `campo.js`, `cidade.js`, `bichos.js`, `efeitos.js`, `base.js`.

**Voz do Windows:** offline e sem custo, mas o Windows não devolve o tempo de cada palavra: os tempos são **estimados**
pelo tamanho das palavras (marcado como `palavras_estimadas`). Legenda e `W(n, palavra)` podem errar em frações de segundo.

**QA de câmera:** cada plano é conferido (sujeito no quadro, tamanho, encoberto, pé no chão, giro brusco, legenda no
rosto). Câmera dentro do chão reprova; o resto, e planos com mais de 6 s sem corte, viram aviso. Só o que o plano declara
em `sujeitos` é conferido: olhe a folha de contato mesmo com o QA aprovado. Letreiros não são conferidos contra rostos.

**Determinismo com GPU:** não é byte a byte. Na máquina de teste (RTX 2060) o mesmo instante, em outra ordem, difere no
máximo em poucos níveis de cor em pixels isolados. O teste tolera isso; o perfil CPU não foi medido com este motor.

**O que mudou ao entrar no compositor** (o motor 3D original está preservado na branch do snapshot):

- Legenda e selo da marca são os do compositor. A legenda e o selo/avatar próprios do motor 3D saíram; letreiros e a
  etiqueta de quem fala continuam. Desligue a legenda por cena com `params: {legendas: false}`.
- A legenda tem lugar fixo: quando cobre um rosto, quem se ajusta é a câmera.
- Bug herdado, não corrigido: em `validar` (`diretor.js`), um comentário na mesma linha engolia o código que também
  recentralizava a mira quando o sujeito saía do quadro. Na prática a câmera só recuava. O comportamento foi mantido
  (mudá-lo altera o enquadramento de vídeos já aprovados). Linha original, para quem for corrigir:
  `const c = p.cam(0.55, amostras[1], amostras[1] - p.de); if (centro) p.ajuste.mira.addScaledVector(centro.clone().sub(c.alvo.clone().add(p.ajuste.mira)), 0.3);`

**Reconhecedor de fala:** com `.[asr]` instalado, o QA de áudio baixa o modelo (cerca de 460 MB) sozinho no primeiro uso.
Para impedir, defina `HF_HUB_OFFLINE=1`: a conferência da fala vira aviso "não verificada".
