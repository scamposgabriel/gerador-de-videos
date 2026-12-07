# Motor 3D — como funciona e como fazer um episódio

Three.js 0.187.0 (MIT) em `motor/vendor/three`, desenhado pelo Edge sem janela usando a placa de vídeo (testado: RTX 2060).
A página é servida do disco pelo Playwright (`http://motor.local/`); nada sai para a internet para desenhar.

| Arquivo | O que faz |
|---|---|
| `motor/motor3d/base.js` | renderizador, desfoque de movimento, profundidade de campo, bloom, cor, materiais |
| `motor/motor3d/atores.js` | boneco articulado e mascote genérico: poses, expressões, piscada, boca pelo volume da voz, corrida |
| `motor/motor3d/mundo.js` | céu, sol e sombras, praia, mar, nuvens, gaivotas, carro, dinamite, detonador, baleia |
| `motor/motor3d/efeitos.js` | explosão, fumaça, destroços com física, areia, cacos, faíscas, fedor |
| `motor/motor3d/diretor.js` | planos de câmera, legendas, letreiros, validação e correção automática |
| `motor/sons_cine.py` | efeitos e trilha em seções (suspense, contagem, caos, cômico), sintetizados |
| `motor/retencao.py` | confere a estrutura do roteiro (nota 0 a 100) |
| `motor/qa3d.py` | aprovação técnica e visual do MP4 (nota 0 a 100) |

## Versão 2 (5/12/2026)
| Item | O que mudou |
|---|---|
| Personagens | tronco torneado, mãos com dedos, sapatos, roupa com gola/cinto, figurinos de época, vestido, chapéus |
| Rosto | pálpebras, íris colorida, cílios, microsacadas; boca muda de formato com o som da voz |
| Movimento | antecipação e atraso entre juntas, gesto de ênfase em palavras fortes, troca de pose sem "pulo" |
| Luz | oclusão de ambiente, reflexos de estúdio, sombra de contato |
| 16:9 | planos compostos para tela larga (`motor/motor3d/serie.js`), legenda de linha inteira |
| Legendas | pontuação do roteiro, quebra por frase, sem artigo sobrando no fim |
| Voz | narrador Andrew, frase inteira (entonação natural) |
| Mixagem | voz tratada; música e efeitos abaixam sob a fala; volume em duas passagens |
| Revisão de áudio | `motor/qa_audio.py`: reconhecedor local (faster-whisper small.en) e relação voz/fundo |
| Série | `serie.js` (marca e selo opcionais, validação), `campo.js` (campo, época, emus) |

Também: `motor/motor3d/cidade.js` (Nova York, torre sobre pernas, chuva, raio) e `ferramentas/thumb.py` (thumbnails 3D
1280 x 720; o vídeo fornece o seu `thumb.js`). O selo opcional (`o.selo`) deve ficar fora dos 3 primeiros segundos.

O modelo do reconhecedor fica em `motor/vendor/whisper-small.en` (cerca de 480 MB).

## Fluxo
```
py motor/animar.py videos/<ep> --fotos 0,3,9      # olhar quadros; imprime a validação da cena
py motor/animar.py videos/<ep>                    # grava
py motor/retencao.py videos/<ep>                  # roteiro
py motor/qa3d.py videos/<ep>                      # aprovação (sai com erro se reprovado)
```

## Estrutura de roteiro (reutilizável)
`roteiro.py` tem `LINHAS` (cena, quem fala, fala, folga) e `BATIDAS` (cena, tipo, imagem, efeito sonoro, câmera,
transição). Os tempos dos planos saem da narração; `cena.js` define cada plano (`de`, `ate`, câmera, foco, sujeitos).

## O que a validação corrige sozinha
Antes de gravar, cada plano é medido; o motor recua ou aproxima a câmera, centraliza o assunto, sobe a câmera quando algo
encobre, move a legenda para fora do rosto e encosta os pés no chão. O que não consegue corrigir aparece no terminal e
derruba a nota. Ele **não refaz** modelagem nem animação ruins sozinho.

## Limitações
- Estilo "brinquedo": não é animação de estúdio; sem esqueleto com pele deformável, captura de movimento ou simulação
  de fluido/destruição (fumaça e fogo são formas animadas por shader).
- Cada episódio precisa de cenário e `cena.js` próprios.
- Horizontal 16:9: o motor aceita `tela=(1920,1080)`, mas os planos precisam ser enquadrados para esse formato.
- Vozes Edge TTS (serviço não oficial); som e música sintetizados.
- A validação de enquadramento usa caixas aproximadas; ainda é preciso olhar as fotos.
