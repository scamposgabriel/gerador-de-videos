# Mudanças

## 0.5.1 — 07/12/2026

### Corrigido
- Vídeos com muitas cenas 3D (cerca de 16 ou mais) saíam com as primeiras cenas em branco: o navegador descartava os
  contextos WebGL mais antigos. Cenas 3D agora são montadas quando vão ser desenhadas e liberadas depois (também gasta
  muito menos memória). Teste: `test_muitas_cenas_3d_nao_perdem_o_contexto`.

### Documentação e skills
- Processo de produção por formato (linguagem, técnica livre, prévias, master único, texto por plataforma, revisão
  humana) nas skills usadas por Claude Code e Codex.

### Limitações conhecidas
- Render 3D em 1080p usa só a CPU: um vídeo de 7 min leva horas num computador de 8 GB.
- O motor não exporta `.srt` (gere a partir de `output/linha_do_tempo.json`).

## 0.5.0 — 07/12/2026

### Adicionado
- Modo `composicao`: cada cena escolhe 2D, 3D ou híbrido, em um módulo JavaScript próprio.
- Bibliotecas de animação, motion design, enquadramento, câmera, palco 3D (pós-processamento), partículas e assets GLB.
- Personagens independentes de marca: fantoche 2D (poses, boca, piscada) e ator 3D (esqueleto, morph targets, clipes).
- Robô de exemplo "Orbi", original, gerado por código, e a marca `brand/orbi`.
- Narração: provedor para áudio próprio, pronúncia, visemas do português e fechamento da boca nas pausas.
- Efeitos `riser`, `impacto`, `brilho`, `clique`, `ambiente`; mixagem com ducking e limitador.
- Gravação em segmentos com cache por conteúdo, paralelismo, retomada e modos `preview`, `homologacao`, `producao`.
- QA em dimensões separadas; aprovação artística sempre humana.
- Plataforma `vertical_universal`; vídeo horizontal com layout próprio.
- Comandos `novo`, `validar`, `storyboard`, `preview`, `cena`, `folha`, `retomar`, `status`, `exportar`, `testar`,
  `camadas-boca`, `gerar-personagem3d`.
- Skill `direcao-de-arte`, guia `docs/07_MODO_COMPOSICAO.md`, exemplo `episodes/exemplo-composicao`, testes Python e Node.

### Corrigido (encontrado pelos testes deste ciclo, no modo novo)
- O último quadro podia ser cortado ao juntar áudio e imagem quando a duração não era múltipla do quadro.
- Contorno de texto em movimento mudava entre gravações iguais: a foto passou a esperar a pintura terminar.
- Texto sem fonte de marca usava a fonte do sistema, então a legenda cobria objetos em um sistema e não em outro
  (reprovação no CI Linux). Fonte padrão fixa (Inter, SIL OFL) e `layout.contentBottom` para as cenas.
- O QA só reprovava legenda sobre objeto acima de 4% da área; agora reprova qualquer sobreposição além de 4 px.

- O olhar do personagem 3D se acumulava quando a pose da animação não mudava (a cabeça girava além do pedido).

### Pendente de determinismo (backlog)
- Restam diferenças pequenas em cenas 3D e em transições com desfoque, conforme o histórico de quadros do navegador
  (máximo de 1 a 25 níveis em poucos pixels). `engine/qa/determinism.py` mede. O teste de ordem 2D/3D falhou de forma
  intermitente no Linux e continua como está.

### Sem mudança de comportamento
- Motor clássico, perfil híbrido experimental, gravador de tutoriais e Creative Intelligence continuam como antes.

### Experimental ou pendente
- Voz local Piper (não testada). Alinhamento forçado de fonemas (não existe). Windows no modo composição (não testado).
- Biblioteca de música, física, cabelo/tecido, motion capture: não existem.
