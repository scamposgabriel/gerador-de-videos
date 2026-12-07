# Regras para agentes de código

Leia `README.md` e `CLAUDE.md`. Este repositório é **público**.
- Proteja segredos, dados internos e assets de clientes.
- Preserve o gravador de tutoriais legado.
- Para vídeo animado use `engine/` e contratos YAML.
- Não use personagens/arquivos do repositório privado do Zé.
- Rode `python -m pytest tests`, `node --test tests/js/*.test.mjs`, `python -m pytest creative-intelligence/tests` e, com navegador, `python -m engine poc`.
- As skills ficam em `.claude/skills/*/SKILL.md` (fonte única) e o agente em `.claude/agents/`. `.agents/skills/` são atalhos para o Codex descobrir as mesmas skills; edite só a fonte.
- O provedor de voz é decisão de cada projeto; regras na skill `gerador-de-video`, seção Narração.
- O QA técnico é distinto de revisão editorial e de uma pontuação preditiva.
- Não faça publicação em redes sociais, gastos com API ou envio externo sem autorização.


## Motor híbrido experimental
Isto vale só para o perfil experimental `motor: hibrido` (no modo composição a técnica é livre por cena).
Leia `docs/06_MOTOR_HIBRIDO.md` antes de usá-lo. O padrão segue 2D; use `producao: {motor: hibrido, fps: 60}` somente quando a cena exigir profundidade ou anatomia espacial, com página compatível. Teste o ambiente e o exemplo WebGL antes de prometer produção. Não publique nem gaste créditos sem aprovação. Esta base não inclui todo o motor documentado pelo Kiniss.

## Modo composição (v0.5)
Para pedidos com personagem 3D, profundidade, câmera ou mistura de técnicas, use `producao: {motor: composicao}`.
Fonte única: `docs/07_MODO_COMPOSICAO.md` (comandos, contratos, o que está pronto e o que é experimental).
Fluxo mínimo: `novo` → `validar` → `preview` → `folha` (olhe os quadros e corrija) → `episodio` → ler `reports/QA_FINAL.json`
→ revisão humana. QA automático nunca equivale a aprovação artística.
Mundo 3D contínuo com várias câmeras: seção 10 do mesmo guia. Exemplos para copiar: `docs/09_EXEMPLOS.md`.
Não baixe modelos nem pacotes sem permissão (o reconhecedor de fala baixa um modelo sozinho: use `HF_HUB_OFFLINE=1`).
