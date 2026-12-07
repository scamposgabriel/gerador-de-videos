---
name: direcao-de-arte
description: Planeja composição, movimento, câmera e cor de um vídeo antes de renderizar e revisa os quadros renderizados com critério artístico, corrigindo e regravando. Use para dirigir o visual de um episódio, animar cenas, ou quando o vídeo passou no QA técnico mas está feio, parado ou confuso.
---

# Direção de arte, animação e revisão visual

Responda em português. Sucesso técnico não é qualidade artística. API e limites: `docs/07_MODO_COMPOSICAO.md`.

## 1. Antes de escrever o módulo
- Uma ideia por cena. O que a pessoa precisa **ver** para entender sem som?
- Primeiro quadro: o fenômeno ou o desafio já visível, sem tela de abertura.
- Hierarquia: um assunto principal grande; título curto; no máximo um apoio.
- Técnica livre em qualquer duração e plataforma. Ponto de partida: 2D para ideia, texto e diagrama; 3D para lugar, ação,
  volume e anatomia; híbrido quando rótulos precisam apontar para o 3D.
- Vertical e horizontal têm layouts próprios (`ctx.layout.vertical`). Respeite `ctx.layout.safe`, a faixa da legenda e a coluna de botões.

## 2. Movimento
- Tudo que se move tem motivo: entrada, ênfase na palavra (`ctx.cue`), relação entre partes, saída.
- Antecipação, curva de aceleração (`ease`) e assentamento; entradas em cascata; nada linear.
- Câmera: um movimento claro por vez; aproxime quando o detalhe vira o assunto. Sem tremor.
- Quando a pessoa precisa olhar fixo ou ler, **deixe parado de propósito** e declare a pausa.
- Um personagem não é esfera com olhos: use um modelo articulado ou a arte 2D oficial da marca. Não invente identidade.

## Cinema 3D (mundo contínuo)
- Decida por cena; use mundo contínuo só quando lugar e atores precisam permanecer entre as falas.
- Um plano por ideia, com corte antes de 6 s. Alterne geral, médio e close; declare `sujeitos` em todo plano, senão o QA
  não confere nada.
- Luz: um sol coerente no mundo inteiro (`criarCeu`); mude a hora do dia só quando a história muda.
- Coerência: mesmos atores, figurino e cores do começo ao fim; legenda e selo são os do compositor.
- Tire da frente quem não é o assunto do close (troque a posição no corte) e confira letreiros contra rostos.

## 3. Revisão obrigatória (repita até não ter o que corrigir)
1. `python -m engine folha <pasta> --quadros 12` (e com `--formato youtube_longo`).
2. Olhe as imagens: texto cortado ou pequeno; assunto minúsculo; vazio sem função; sobreposição; contraste; mão ou
   cabeça cortada; boca aberta em silêncio; transição que parece erro.
3. `python -m engine fotos <pasta> <instantes>` nos pontos suspeitos, em tamanho real.
4. Corrija, regrave a cena (`cena`), olhe de novo.
5. No vídeo final, extraia quadros do MP4 e confira outra vez.

## 4. Entrega
Informe o que ainda está fraco. Voz, ciência, graça e beleza são aprovadas por uma pessoa; o relatório diz
"REVISÃO HUMANA PENDENTE" até lá.
