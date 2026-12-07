# Arquitetura do motor 3D (snapshot)

## Ideia central

Uma página HTML com Three.js desenha o quadro de qualquer instante `t` **só a partir de `t`** (`window.render(t)`); o Python fotografa quadro a quadro,
na ordem que quiser. Por isso dá para gravar em partes, repetir um trecho e conferir por fotos. Não há relógio de navegador, animação em
`requestAnimationFrame` nem `Math.random()` no caminho de render (o ruído usa semente).

## Fluxo de um vídeo

```
roteiro.py (CONFIG, FALAS, BATIDAS)
   └─ vozes.py ............ um WAV por fala (cache por id) + tempo de cada palavra
   └─ animar.py ........... linha do tempo (TL): cenas, palavras, amplitude da voz
        └─ Playwright + Edge (GPU) abre http://motor.local/ (endereço fictício: os arquivos vêm do disco)
             /motor/...  → pasta motor/      /video/...  → pasta do vídeo
             pagina.html → cena.js → serie.episodio(TL) → window.iniciar(TL) → window.render(t)
        └─ validação de cena (diretor.js) corrige/relata enquadramento antes de gravar → saida/plano_render.json
        └─ quadros PNG → FFmpeg (H.264, CRF do CONFIG)
   └─ sons_cine.py / trilha.py ... efeitos nos instantes pedidos pela página + trilha por seções (sintetizados)
   └─ mixagem: narração + efeitos + trilha com ducking e loudnorm (-14 LUFS, pico -1,5 dBTP)
   └─ qa.py (MP4) · qa3d.py (nota técnica e visual) · retencao.py (roteiro) · qa_audio.py (transcrição, opcional)
```

## Camadas do JavaScript (`motor/motor3d/`)

1. `base.js`: renderizador, pós-processamento (desfoque de movimento, profundidade de campo, bloom, vinheta, cor), ruído com semente.
2. `atores.js`, `bichos.js`: personagens articulados; `mundo.js`, `campo.js`, `cidade.js`: cenários; `efeitos.js`: explosões, poeira, fumaça.
3. `diretor.js`: planos (câmera, foco, tremor), legendas/letreiros, e **validação**: assunto enquadrado e visível, pés no chão, sem teleporte de pose, legenda fora de rosto.
4. `serie.js`: `episodio(TL, opções)` monta pipeline, HUD, tempos presos à narração (`C(n)`, `W(n, palavra)`), atuação (`atuar`) e o fechamento (`finalizar`), que devolve os eventos de som.

O episódio (`cena.js`) só descreve **mundo, atuação, planos, carimbos e sons**.

## Contrato do personagem

Qualquer personagem deve devolver `{ raiz, cabeca, animar(e), altura, tipo }`. `animar(e)` recebe `t`, `fala` (0..1 vindo do volume da voz) e os parâmetros de pose/expressão.
O mascote genérico (`criarMascote`) segue o mesmo contrato do personagem que existia antes; para usar outro personagem basta
criar outra função com esse contrato (a decisão D2 do projeto: personagens exclusivos de canal ficam em pacote privado fora do repositório).

## Identidade parametrizável

`episodio(TL, { marca, avatar, selo, nomes, cor, chao, ... })`: `marca` (texto da etiqueta, padrão "SEU CANAL"), `avatar` (URL opcional), `selo` (`{de, ate, html}` opcional, nunca ligado por padrão).

## Vídeos longos

`--parte K/N` grava só a faixa de quadros da parte K (a linha do tempo é recalculada a partir das mesmas falas) e `--montar N` concatena as partes, mistura o áudio e roda o QA.
Verificado apenas com 2 partes no exemplo de 22 s.

## O que este snapshot NÃO é

Não é a arquitetura da `main` (motor 2D determinístico com contratos YAML) nem a do branch híbrido (compositor 2D/3D/híbrido com segmentos e retomada).
É o motor 3D tal como funciona hoje, isolado e sanitizado, para ser **integrado** depois (checkpoint seguinte do projeto).
