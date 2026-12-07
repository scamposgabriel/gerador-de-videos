# Leia primeiro: contexto desta documentação

Esta pasta documenta a evolução de **uma cópia local** do gerador (motor 2D de `motor/animar.py` para um motor 3D com Three.js), feita entre 21/11 e 6/12/2026. É material de referência e **não altera nenhum arquivo do gerador**.

## Atenção ao ler os caminhos e linhas

- Todos os caminhos (`motor/animar.py:143`, `motor/motor3d/*.js`, `videos/*/cena.js`...) e números de linha se referem à **árvore local daquela cópia**, a partir do pacote original de 21/11/2026.
- O `main` atual do repositório público foi reorganizado depois disso (por exemplo, o motor principal agora fica em `engine/`, e o antigo `motor/animar.py` foi substituído). **Os caminhos citados aqui podem não existir no `main`.**
- Os vídeos citados (`piloto3d`, `longo3d-B`, `longo3d-A`...) e as notas de QA são de produções privadas dessa cópia local, não de exemplos do repositório.
- Nomes de vídeos, personagem, série e títulos de produções privadas foram trocados por rótulos neutros (`piloto3d`, `short3d-02`, `longo3d-A`...). Os caminhos `videos/<rótulo>` não existem neste repositório.
- Não há histórico Git nessa cópia local: a cronologia foi reconstruída por datas de arquivo e backups, como explicado em `HISTORICO_DE_MUDANCAS.md`.

## Ordem de leitura

1. `GUIA_PARA_O_COLABORADOR.md` (resumo)
2. `COMPARATIVO_2D_VS_3D.md`
3. `DIAGRAMA_ARQUITETURA.md` e `ARQUITETURA_ATUAL.md`
4. `TECNOLOGIAS_UTILIZADAS.md`
5. `HISTORICO_DE_MUDANCAS.md`
6. `RELATORIO_TECNICO_COMPLETO.md`

Qualidade de renderização medida pelo `qa3d.py` (nota 0–100) mede defeitos técnicos e **não** prevê audiência; nenhum dado de público foi analisado.
