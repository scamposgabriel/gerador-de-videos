# Instruções para Claude Code — Gerador de Vídeos público

Este é o repositório **genérico e público**, não o projeto pessoal de marca Explica Aí, Zé!. Nunca importe assets, nomes, vídeos ou dados do Zé, clientes ou empresa.

## Primeiro uso
Quando iniciar uma sessão pela primeira vez ou `episodes/teste-mini-video/output/Teste Mini Video - Lumi.mp4` não existir:
1. Confira Python/FFmpeg/navegador via `python -m engine verificar-ambiente` (não altere o computador sem permissão).
2. **Ofereça**, sem executar automaticamente: "Quer gerar o mini vídeo de apresentação do Lumi (cerca de 10 s) para validar o motor?"
3. Se a pessoa aceitar, execute `python -m engine poc` e `python -m engine episodio episodes/teste-mini-video`, leia o QA e mostre os arquivos.
4. Se a pessoa preferir pular, vá direto à tarefa dela.
A narração Edge TTS exige internet no primeiro teste; não afirme que funciona offline sem cache.

## Skills
- `pesquisa-viral`: descobrir temas usando dados verificáveis.
- `engenharia-reversa`: mapear padrões criativos sem copiar os autores.
- `roteirista`: roteiro e storyboard YAML (sem código de render).
- `gerador-de-video`: renderizar via `python -m engine episodio <pasta>`, capa e QA.
- `direcao-de-arte`: composição, movimento, câmera e revisão dos quadros antes de entregar.
- Agente `diretor-audiovisual`: coordenar as etapas para pedidos completos.

Em versões compatíveis do Claude Code, as skills podem ser chamadas com `/pesquisa-viral`, `/engenharia-reversa`, `/roteirista` e `/gerador-de-video` ou escolhidas automaticamente pela descrição. Não invente disponibilidade de MCP/vidIQ.

## Fluxo
Briefing → pesquisa factual → engenharia reversa (quando relevante) → roteiro aprovado → storyboard → renderização → QA → revisão humana.
Não envie dados privados para APIs; nenhuma chamada paga sem autorização.
Não altere `motor/gravar.py` quando o pedido tratar de vídeo animado. Não reintroduza o motor legado `motor/animar.py`.
Arquivos finais vão para `output/`; MP4s não são versionados. Relatórios e contratos são versionáveis após sanitização.
Reveja licença do Edge TTS para uso comercial; mantenha voz atrás da interface.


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
