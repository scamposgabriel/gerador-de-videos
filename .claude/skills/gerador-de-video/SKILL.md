---
name: gerador-de-video
description: "Produz vídeos animados 2D, 3D ou híbridos com o motor determinístico engine/: lê contratos YAML, prepara narração, renderiza H.264/AAC, capa e QA técnico. Use quando pedirem para fazer vídeo, renderizar episódio, gerar capa ou conferir MP4."
---

# Gerador de vídeo — engine v0.5.1

## Processo (vale para qualquer marca)

1. **Linguagem por formato, não por tecnologia.** Curto (Reels, TikTok, Shorts): gancho no primeiro quadro, ritmo,
   interação ou experimento quando fizer sentido, explicação objetiva, recompensa rápida, convite a comentar.
   Longo: história com pergunta, desenvolvimento, personagens agindo, revelações progressivas e conclusão; nunca um
   curto esticado nem uma sequência de cartões.
2. **Técnica livre.** 2D, 3D, híbrido, personagens, cenários, diagramas e efeitos podem ser usados em qualquer duração
   ou plataforma. Escolha cena a cena pelo que conta melhor. A identidade vem da marca (`brand/<nome>`), não do motor.
3. **Arte aprovada por prévia.** Antes do render completo de uma direção nova, entregue prévia curta (10 a 20 s,
   `--ate`) e opções de capa e espere a aprovação. Depois de aprovada, só peça nova prévia se a direção mudar muito.
4. **Um master por proporção.** Um único vertical serve às redes verticais; o horizontal é outro layout. Não copie o
   MP4 por plataforma e não ponha marca d'água ou elementos de interface das redes; respeite as zonas seguras.
5. **Texto por plataforma.** Legenda da postagem, título, descrição, hashtags (poucas e específicas) e chamada são
   escritos para cada rede, em `publicacao/` dentro do episódio, junto de capa, `.srt`, fontes e relatório de QA.
6. **Revisão humana obrigatória antes de publicar:** ouvir a narração, testar experimentos no aparelho, conferir fontes,
   licenças (inclusive a da voz: não presuma uso comercial) e a arte. O motor e o agente nunca publicam.

## Qual motor
- Episódio com `scenes/pagina.html`: motor clássico, seção abaixo.
- Cenas com técnica própria, personagem 3D, câmera, formato horizontal: **modo composição**, siga
  `docs/07_MODO_COMPOSICAO.md` (contratos, API e limites). Comandos: `novo`, `validar`, `preview`, `folha`, `cena`,
  `episodio`, `retomar`, `status`, `exportar`. Depois de gerar, passe pela skill `direcao-de-arte`.
- História em que cenário e atores continuam entre as falas, com várias câmeras: **cinema 3D** dentro do modo composição
  (`continua: true`, seção 10 do mesmo guia; peça GPU com `perfil_webgl: gpu`). Não é preciso que o vídeo todo seja 3D.
- Pontos de partida prontos para copiar: `docs/09_EXEMPLOS.md`.

## Áudio no modo composição
- Voz por episódio ou por cena (`voz` no roteiro). `windows` é offline, só no Windows, com tempos de palavra estimados.
- Efeitos: `ctx.sfx`. Trilha sintetizada em climas: `audio.trilha: cinema` (`episodes/exemplo-mixagem`).
- O reconhecedor de fala (`.[asr]`) baixa um modelo de cerca de 460 MB sozinho no primeiro uso: **peça permissão antes**
  ou rode com `HF_HUB_OFFLINE=1`.

## Relatório final (sempre)
Diga o que foi gravado e onde, o resultado de cada QA com os avisos, o que **não** foi verificado e o que falta de revisão
humana. Não declare pronto o que só existe como arquivo: grave e olhe os quadros.

Leia `CLAUDE.md` e `docs/04_VIDEO_ANIMADO.md`. **O motor atual é `engine/`**. `motor/gravar.py` é um subsistema legado de tutoriais, não é o renderizador de Reels.

## Primeiro uso
Se `episodes/teste-mini-video/output/Teste Mini Video - Lumi.mp4` não existir, ofereça gerar o teste do Lumi (~10 segundos) para validar ambiente, navegador, voz, render e QA. Só execute se a pessoa aceitar.

## Entrada
Pasta em `episodes/<id>/`:
- `briefing/briefing.yaml`
- `research/pesquisa.yaml`
- `scripts/roteiro.yaml`
- `scenes/storyboard.yaml`
- `scenes/pagina.html`
- `assets/assets.yaml`

A skill Roteirista fornece texto e storyboard; a página HTML/JS implementa o visual, usando `engine/renderer/runtime.js`, `window.EPISODIO`, `ator`, `svg`, `h`, `quando`, `anim`.

## Execução
1. `python -m engine verificar-ambiente`.
2. `python -m engine fotos episodes/<id> 0,2,5,-1` e inspecione cenas e capa.
3. `python -m engine episodio episodes/<id> --ate 5` para teste rápido.
4. `python -m engine episodio episodes/<id>` para MP4, capa, QA e manifesto.
5. Leia `reports/QA_FINAL.json`: erro técnico reprova; rever até passar.
6. Ouça com o usuário: o motor não certifica naturalidade da fala, ciência, humor nem retenção.
7. Não publique automaticamente. Não use serviços pagos sem autorização.

**Padrão do motor clássico:** animação 2D vetorial, 1080×1920, 30 FPS; voz Edge TTS (não oficial), efeitos originais, sem música por padrão. Personagens genéricos Lumi e Lia em SVG; não trazer Zé/cliente para repo público.

Para vídeo horizontal use o modo composição (`--formato youtube_longo`) e confira os quadros: o layout precisa ser próprio, não recorte. Só prometa o que a tabela de `docs/07_MODO_COMPOSICAO.md` marca como pronto.

As saídas `output/` ficam fora do Git; para demonstrar um MP4 público, gerar e publicar em Release somente com autorização.


## Motor híbrido experimental
Isto vale só para o perfil experimental `motor: hibrido` (no modo composição a técnica é livre por cena).
Leia `docs/06_MOTOR_HIBRIDO.md` antes de usá-lo. O padrão segue 2D; use `producao: {motor: hibrido, fps: 60}` somente quando a cena exigir profundidade ou anatomia espacial, com página compatível. Teste o ambiente e o exemplo WebGL antes de prometer produção. Não publique nem gaste créditos sem aprovação. Esta base não inclui todo o motor documentado pelo Kiniss.

## Narração e provedor de voz
- O provedor e a voz de produções novas são decisão do projeto: leia as instruções dele e declare `voz.provedor` no roteiro.
- `edge` ainda é o padrão do código, mas é um serviço não oficial: não o use para publicar sem decisão explícita do projeto.
- `azure` está previsto em `engine/audio/tts.py` e **não está implementado**; não prometa narração por ele.
- Provedor pago: só com autorização; credenciais fora do repositório; cache para não gerar duas vezes; registrar caracteres e
  custo estimado por episódio; conferir termos de uso comercial e a exigência de avisar que a voz é sintética.
- Opções sem custo: `piper` (local, implementado) e `arquivo` (gravação própria); Kokoro não está implementado. A licença é
  de cada modelo e voz, inclusive da voz usada como base: leia a ficha antes de monetizar.
- No Windows há também `windows` (vozes do sistema, offline). Os termos de uso comercial dessas vozes não foram verificados:
  trate como voz de teste até conferir (`docs/10_LICENCAS_E_REQUISITOS.md`).
