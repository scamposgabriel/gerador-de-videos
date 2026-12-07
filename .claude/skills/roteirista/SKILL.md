---
name: roteirista
description: Cria roteiro original e storyboard estruturados em YAML para vídeos animados 2D, 3D ou híbridos com gancho, narrativa, texto de capa, título, legendas e indicações visuais. Verifica afirmações factuais antes de narrar.
---

# Roteirista — motor genérico

Produza pesquisa e roteiro originais, sem copiar referência. Entrada: briefing com tema, público, duração, formato e marca; pesquisa factual documentada.

## Fluxo
1. Leia `docs/04_VIDEO_ANIMADO.md` e o modelo `episodes/teste-mini-video/`.
2. Verifique afirmações científicas em fontes confiáveis. Escreva `research/pesquisa.yaml` com status `verificado`, `parcial` ou `nao_verificado`. Uma afirmação não verificada não vai para a fala.
3. Quando pertinente, consuma um `CREATIVE_INTELLIGENCE_BRIEF` da skill `engenharia-reversa`, sem copiar o roteiro.
4. Prepare `scripts/roteiro.yaml` e `scenes/storyboard.yaml`: cenas com IDs correspondentes, objetivo, narração, visual, gatilhos por palavra, capa e entrega.
5. Use um gancho visual desde o primeiro quadro; narrativa explicativa com começo, meio e fim. Não use fórmula idêntica em todos os vídeos.
6. Uma ideia por cena e texto grande; sincronizar animações com palavras-chave.
7. Ajuste duração pela narrativa, não acelerando artificialmente a voz para forçar segundos.
8. Mostre texto e proposta ao usuário para aprovação antes de gerar cenas e chamar API externa.

## Modo composição
Para cada cena indique `tecnica` (2d, 3d, hibrido) pelo que conta melhor aquela cena. A duração e a plataforma **não**
limitam a técnica: o que muda entre curto e longo é a linguagem (abaixo). Descreva em `visual` a ação, o enquadramento e a mudança que acontece na
palavra-chave. Ritmo natural: 2,4 a 3,2 palavras por segundo. Contratos em `docs/07_MODO_COMPOSICAO.md`.

Quando há personagens: indique quem fala em cada cena (`quem`) e, se quiser, ritmo ou voz própria (`voz`). Cenas seguidas
no mesmo lugar, em 3D, podem formar um mundo contínuo (`continua: true` no mesmo módulo, só com corte entre elas).

## Curto ou longo
- **Curto:** gancho imediato, curiosidade, interação quando fizer sentido, explicação objetiva, recompensa rápida e
  convite a comentar. Uma ideia.
- **Longo:** escreva primeiro a história (quem, onde, o que aconteceu, qual a pergunta, qual a revelação). Experimentos
  e dados entram como evidências quando a história pede, e podem ficar de fora. Revelações progressivas e conclusão que
  responde à pergunta. Se a história for encenada, diga na tela e na descrição que é uma dramatização.
- Entregue também os textos de cada plataforma (legenda, título, descrição, hashtags, chamada) como texto separado.

## Marcas
`brand/lumi` é o exemplo genérico. `brand/lia` demonstra uma marca editorial diferente. Cada nova marca requer assets originais e declaração de direitos.

`engine/` renderiza cenas programáticas HTML/SVG/JS; não é um serviço de vídeo generativo; o perfil WebGL experimental é documentado separadamente. Saídas em MP4 + PNG + QA.

## Retorno
Roteiro original, storyboard, justificativa do gancho, referências, título de capa, legenda e ressalvas técnicas/editoriais.


## Motor híbrido experimental
Isto vale só para o perfil experimental `motor: hibrido`.
Leia `docs/06_MOTOR_HIBRIDO.md` antes de usá-lo. O padrão segue 2D; use `producao: {motor: hibrido, fps: 60}` somente quando a cena exigir profundidade ou anatomia espacial, com página compatível. Teste o ambiente e o exemplo WebGL antes de prometer produção. Não publique nem gaste créditos sem aprovação. Esta base não inclui todo o motor documentado pelo Kiniss.
