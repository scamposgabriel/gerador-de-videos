# Limitações conhecidas

Tudo abaixo foi observado ou deduzido do código; cada item diz qual dos dois.

## Medido nos testes (7/12/2026)

1. **Determinismo é visual, não de bytes.** Renderizando o mesmo quadro duas ou três vezes na mesma máquina (RTX 2060, Edge 158), os PNG têm hashes diferentes,
   mas a diferença é de no máximo 1/255 em 0 a 3 valores de cor entre 6,2 milhões. A causa não foi isolada (suspeita: arredondamentos da GPU/driver; **não confirmado**).
   O teste `test_01_fotos_vertical_e_determinismo` fixa essa tolerância. Não foi medido entre máquinas ou drivers diferentes: lá pode ser pior.
2. **`qa3d` e `retencao` reprovam o exemplo genérico** (notas 58/100 e 26/100). Os critérios técnicos e de cena passam; os de ritmo de Short falham
   (parado 0,9 s, 3 cortes, gancho sem movimento no primeiro segundo, sem pergunta no final, falas lentas). O exemplo é uma demonstração, não um Short. Não foi ajustado para "passar".
3. **`qa_audio.py` está bloqueado**: precisa de um modelo faster-whisper que não vem no repositório; sem ele o motor falha com mensagem clara. Não foi executado com modelo neste snapshot.
4. **Aviso de shader** `X3595 gradient instruction used in a loop` aparece no console da página nesta GPU. Não afetou os quadros medidos; não foi investigado.
5. **Cartão final**: o exemplo avisa que o cartão final dura 0,8 s (mínimo do QA: 2,5 s).

## Do código (não medidas)

6. **Só Windows**: caminhos `AppData`, voz offline via PowerShell/OneCore, Edge como canal do Playwright.
7. **Exige GPU/WebGL** no Edge. Render por software não foi testado.
8. **Serviços online opcionais** (`edge`, `elevenlabs`, pesquisa do YouTube) podem mudar, cair ou ter custo/cota; o `edge` não é oficial.
9. **Módulos não exercitados** (ver `INVENTARIO_DE_MODULOS.md`): `bichos.js`, `cidade.js`, `efeitos.js`, `gravar.py`/`camada.js`, trilhas `batida`/`lofi`/`suave`, `capa.py`, `thumb.py`, `folha_linhas.py`, `verificar_textos.py`, motores de voz `edge` e `elevenlabs`.
10. **Mascote genérico** validado visualmente em poucos quadros e com o figurino "explorador"; "cartola" e "corredor" não foram conferidos.
11. **Texto na tela depende de fontes do sistema**; outra máquina pode renderizar tipografia ligeiramente diferente (não verificado).
12. **Vídeo longo** (`--parte`/`--montar`) verificado só com 2 partes em 22 s; retomada após falha no meio de uma parte não foi testada aqui.

## Escopo

13. O snapshot **não está integrado** à arquitetura da `main` nem ao branch híbrido. Existem dois palcos Three.js distintos (este e o do branch híbrido); a integração é trabalho do próximo checkpoint e não deve ser dada como pronta.
14. O código próprio segue a licença MIT da raiz do repositório; as obrigações de terceiros estão em `DEPENDENCIAS_E_LICENCAS.md`.
