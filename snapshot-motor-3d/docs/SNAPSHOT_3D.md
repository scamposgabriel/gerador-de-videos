# Snapshot do motor 3D

Preservação, em um branch próprio (`feature/snapshot-motor-3d`), do motor 3D que hoje só existia em uma pasta de trabalho local sem controle de versão.
Objetivo: não perder o trabalho antes da integração. **Nada aqui altera a `main`**, e nada foi enviado ao GitHub por este processo.

## Origem

- Base do branch: `main` no commit `dceaada`.
- Código copiado do motor 3D local (pasta `motor/`, `ferramentas/` e dois documentos), em 7/12/2026.

## O que foi incluído

`motor/` (Python + Three.js, ~20 arquivos próprios), `motor/vendor/three/` (three.js 0.187.0, MIT, 3,3 MB), `ferramentas/` (6 scripts),
`docs/` (documentos herdados e os sete documentos deste snapshot), `exemplos/exemplo-generico/`, `tests/`, `requirements.txt`, `.gitignore`.

## O que foi excluído (e por quê)

| Excluído | Motivo |
|---|---|
| Vídeos e Shorts do canal, pacotes de entrega, miniaturas | Material do canal; ~7 GB |
| Modelos Whisper | Pesados (centenas de MB); a licença deve ser verificada na fonte |
| Personagem exclusivo do canal, marca, avatar e selo do jogo recorrente | Decisão D2: o repositório público usa um mascote genérico; o original fica em pacote privado fora do repositório |
| Habilidades e documentos específicos do canal, pesquisas, backups | Privados/irrelevantes ao motor |
| Segredos (`~/.secrets`, `.env`), caches, saídas | Nunca entram no repositório |

## Alterações feitas na cópia (sanitização)

1. `atores.js`: a função do personagem exclusivo do canal foi substituída por **`criarMascote`**, personagem novo e genérico com o mesmo contrato `animar(e)`.
2. `serie.js`: marca, avatar e selo viraram parâmetros; nenhum padrão do canal (selo desligado por padrão).
3. `diretor.js`: marca padrão "SEU CANAL"; avatar opcional.
4. `qa_audio.py`: erro claro quando falta o modelo de voz.
5. Comentários e documentos: removidos nomes pessoais e do canal.
6. Teste automático (`test_sem_dados_pessoais_nem_segredos`) falha se e-mails, caminhos locais ou chaves aparecerem. Os nomes
   privados são conferidos só quando `GV_TERMOS_PRIVADOS` aponta para a lista local do autor, que não é versionada.

## Resultado dos testes

Ver o relatório de execução do checkpoint. Resumo: 13 testes unitários (o dos nomes privados é pulado sem a lista local); no render real passam fotos, determinismo visual, vídeo vertical completo com QA técnico,
horizontal e partes com montagem; o teste de áudio por transcrição fica **bloqueado** (modelo ausente). Limites em `LIMITACOES_CONHECIDAS.md`.

## Próximo passo

Integrar este motor como provedor de cenas ao compositor do branch híbrido (`feat/hybrid-webgl-foundation`) — proposta de arquitetura a ser aprovada antes de qualquer mudança.
