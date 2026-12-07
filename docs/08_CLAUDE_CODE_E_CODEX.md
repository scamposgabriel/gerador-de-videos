# Instalar e usar com Claude Code ou Codex

## 1. Pré-requisitos

Git, Python 3.11 a 3.14, Node 18 ou mais novo (testado com 22), FFmpeg e FFprobe no `PATH`, internet para gerar
narração nova (Edge TTS). Testado: macOS Apple Silicon (local), Ubuntu (CI) e Windows 11 com Edge e RTX 2060
(07/12/2026; os testes em JavaScript não rodaram no Windows por falta de Node).

## 2. Instalar

Enquanto o trabalho não entrar na `main`, use a branch do PR:

```bash
git clone -b feat/hybrid-webgl-foundation https://github.com/scamposgabriel/gerador-de-videos.git
cd gerador-de-videos
python -m venv .venv
source .venv/bin/activate          # Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m playwright install chromium
npm ci --ignore-scripts
python -m engine verificar-ambiente
```

Opcional (conferir a fala; baixa um modelo de cerca de 460 MB no primeiro uso):

```bash
python -m pip install -e ".[asr]"
```

Teste que a instalação funciona:

```bash
python -m engine testar
python -m engine episodio episodes/exemplo-composicao
```

O vídeo sai em `episodes/exemplo-composicao/output/` e os relatórios em `episodes/exemplo-composicao/reports/`.

## 3. Claude Code

Instalação do próprio Claude Code: [documentação oficial](https://docs.claude.com/en/docs/claude-code/setup).

Abra a sessão **dentro da pasta do repositório** (ou, no app de desktop, escolha essa pasta). São lidos `CLAUDE.md`, as
skills de `.claude/skills/` e o agente `diretor-audiovisual`.

Pedidos de exemplo:

- `Use o agente diretor-audiovisual para fazer um vídeo de 20 segundos sobre por que o céu é azul.`
- `/roteirista escreva o roteiro e o storyboard, sem renderizar.`
- `/gerador-de-video gere o preview de episodes/meu-video.`
- `/direcao-de-arte revise os quadros de episodes/meu-video e corrija o que estiver fraco.`

## 4. Codex

Instalação e login: [documentação oficial do Codex CLI](https://learn.chatgpt.com/docs/codex/cli). No macOS/Linux a
página indica `curl -fsSL https://chatgpt.com/codex/install.sh | sh`; leia o script antes de executar.

Rode `codex` dentro da pasta do repositório. As regras vêm de `AGENTS.md` e as skills são descobertas em
`.agents/skills/` ([documentação de skills](https://learn.chatgpt.com/docs/build-skills)). Use `/skills` ou `$nome`
(ex.: `$gerador-de-video`). Os arquivos de `.agents/skills/` apenas mandam ler os de `.claude/skills/`: há uma fonte só.
O Codex não usa `.claude/agents/`; peça: `Leia .claude/agents/diretor-audiovisual.md e siga como coordenador`.

**Não testado:** as skills e o `AGENTS.md` não foram executados em uma sessão real do Codex nem em uma sessão nova do
Claude Code neste ciclo. Os comandos do motor foram testados diretamente.

**O que é de quem** (o motor não depende de nenhum agente, modelo ou conta):

| Camada | Onde | Vale para |
|---|---|---|
| Regras do projeto e contratos | `AGENTS.md`, `docs/`, contratos YAML, `python -m engine` | qualquer agente ou pessoa |
| Skills (uma fonte só) | `.claude/skills/`; atalhos em `.agents/skills/` | Claude Code e Codex |
| Específico do Claude Code | `CLAUDE.md`, `.claude/agents/` | Claude Code |
| Integrações opcionais | Edge TTS (voz), YouTube Data API, Higgsfield, vidIQ | só quem configurar |

## 5. Com materiais próprios (marca privada)

Mantenha a marca e os episódios em outro repositório, com as pastas `brand/<nome>/` e `episodes/<id>/`. Rode o motor
apontando para lá; a marca é procurada primeiro no projeto do episódio:

```bash
python -m engine episodio ../meu-canal/episodes/EP001
python -m engine episodio ../meu-canal/episodes/EP001 --formato youtube_longo
```

## 6. Limites e segurança

Nada é publicado, nenhum serviço pago é chamado e nenhum segredo é necessário. O texto da narração é enviado ao serviço
de voz (Edge TTS, não oficial): não coloque dado pessoal ou interno nela. QA automático não aprova arte nem ciência.
