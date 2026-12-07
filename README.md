# Gerador de Vídeos — motor 2D e skills para Claude Code

Crie vídeos animados **originais** para Reels, Shorts e TikTok a partir de um briefing, usando Python, HTML/SVG/JavaScript, Playwright e FFmpeg. Renderização determinística por quadro, narração, legendas, capa, manifesto e QA. Também há um gravador **legado de tutoriais** em `motor/gravar.py` (Windows/Edge).

**Projeto público e genérico:** inclui o mascote original Lumi e o exemplo educativo "Saneamento em 10 segundos" com Lia e Gotinha. Não inclui imagens, roteiros nem projetos privados do Explica Aí, Zé!.

## Novo na v0.5: modo composição (2D, 3D e híbrido)

Cada cena escolhe a própria técnica; personagem 3D articulado (GLB), câmera que enquadra na área segura, boca
sincronizada, gravação em segmentos com cache e retomada, e QA em várias dimensões. Vertical e horizontal nativos.
Também há o **cinema 3D**: um mundo contínuo com várias câmeras, atores e cenários gerados por código, voz offline do
Windows e trilha sintetizada. Exemplos com comando e resultado esperado: [docs/09_EXEMPLOS.md](docs/09_EXEMPLOS.md).
Guia e limites: [docs/07_MODO_COMPOSICAO.md](docs/07_MODO_COMPOSICAO.md).
Instalação com Claude Code ou Codex: [docs/08_CLAUDE_CODE_E_CODEX.md](docs/08_CLAUDE_CODE_E_CODEX.md).

```bash
npm ci --ignore-scripts
python -m engine episodio episodes/exemplo-composicao
python -m engine episodio episodes/exemplo-composicao --formato youtube_longo
```

## O que mudou na v0.4

- `engine/` é o motor animado principal: 30 quadros/s calculados com `render(t)`, faixas paralelas, sincronização com fala e QA.
- `brand/` guarda identidades e poses **SVG editáveis** de Lumi e Lia, sem assets privados.
- `episodes/` possui dois projetos de exemplo (capa e MP4 são **gerados** localmente, não vêm prontos no Git).
- `creative-intelligence/` permanece a biblioteca de engenharia reversa de referências e predição opcional da Higgsfield.
- `motor/gravar.py` continua para tutoriais; o antigo `motor/animar.py` foi substituído pelo motor `engine/`.
- Nenhuma plataforma ou visual 3D é promessa de funcionamento sem teste. O motor clássico produz **2D vetorial**.

## Instalação

Pré-requisitos: Python **3.11 a 3.14**, Git, FFmpeg/FFprobe, Node 18+ (só para 3D/composição), Claude Code ou Codex (opcionais). Windows usa Edge; Mac/Linux usam o Chromium do Playwright.

Onde o modo composição foi testado: macOS (Apple Silicon) localmente; Linux só pelo CI; Windows 11 (Edge, RTX 2060) em
07/12/2026, ver [RELATORIO_TESTES_V05.md](RELATORIO_TESTES_V05.md). O cinema 3D só foi testado no Windows com GPU.

```bash
git clone https://github.com/scamposgabriel/gerador-de-videos.git
cd gerador-de-videos
python -m venv .venv
# macOS / Linux:
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
python -m pip install -e ".[dev]"
python -m playwright install chromium
python -m engine verificar-ambiente
```

No Windows, confirme `ffmpeg -version`; Mac: `brew install ffmpeg`; Linux: instale com o gerenciador de pacotes. O Edge TTS precisa de internet **para gerar narração nova**.

## Teste de boas-vindas (Lumi)

Na primeira sessão do Claude Code, ele deve **oferecer** um teste simples e perguntar se você quer fazê-lo. Você também pode pedir `"faz o teste mini vídeo do Lumi"`.

```bash
python -m engine poc
python -m engine episodio episodes/teste-mini-video
```

O mini vídeo apresenta pesquisa, roteiro, animação e QA. A narração é sintetizada na primeira execução e armazenada em cache. O MP4 e a capa vão para `episodes/teste-mini-video/output/`, ignorados pelo Git.

**Executar o exemplo de saneamento** (personagens originais Lia e Gotinha, desenho 2D):

```bash
python -m engine episodio episodes/saneamento-10s
```

Ou use `scripts/teste_mini_video.ps1` no Windows / `scripts/teste_mini_video.sh` no Mac/Linux.

## Trabalhar com Claude Code

Abra `claude` dentro da pasta do repositório. Skills são encontradas pelo Claude conforme a descrição ou podem ser chamadas pelo nome quando suportado por sua versão.

| Skill | Função |
|---|---|
| `/pesquisa-viral` | Pesquisa demanda e vídeos fora da curva; YouTube Data API quando configurada |
| `/engenharia-reversa` | Analisa gancho, cortes, ritmo, cores e hipóteses transferíveis |
| `/roteirista` | Pesquisa factual, roteiro e storyboard YAML |
| `/gerador-de-video` | Renderiza e confere o vídeo e a capa com o motor `engine/` |
| `/direcao-de-arte` | Planeja composição, câmera e luz e revisa os quadros renderizados |

Para projetos completos: **"Use o agente diretor-audiovisual para produzir um Reels sobre [tema]"**. A aprovação do roteiro e do envio a serviços externos permanece humana.

## Comandos principais

```bash
python -m engine verificar-ambiente
python -m engine poc
python -m engine fotos episodes/teste-mini-video 0,2,5,-1
python -m engine episodio episodes/teste-mini-video --ate 5
python -m engine episodio episodes/teste-mini-video
python -m engine episodio episodes/saneamento-10s
python -m engine qa "episodes/teste-mini-video/output/Teste Mini Video - Lumi.mp4"
python -m engine ci verificar
python -m engine ci analisar seu-video.mp4 --saida pesquisas/ci/exemplo
python -m pytest tests
node --test tests/js/*.test.mjs
python -m pytest creative-intelligence/tests
```

Episódios no modo composição também aceitam `novo`, `validar`, `storyboard`, `preview`, `cena`, `folha`, `retomar`,
`status` e `exportar`; `python -m engine testar` roda os testes e `python -m engine --help` lista tudo.

A biblioteca `Creative Intelligence` não é necessária para renderizar. A integração real com Higgsfield exige CLI instalada, autenticação, autorização de envio e créditos; **não** executa chamadas pagas automaticamente. Consulte [o guia](docs/05_CREATIVE_INTELLIGENCE.md).

## Como criar um episódio

Crie uma pasta em `episodes/<id>/` com contratos:
`briefing/briefing.yaml`, `research/pesquisa.yaml`, `scripts/roteiro.yaml`,
`scenes/storyboard.yaml`, `scenes/pagina.html` e `assets/assets.yaml`.
A página inclui `engine/renderer/runtime.js` e define `window.EPISODIO`.
Leia [o guia de produção](docs/04_VIDEO_ANIMADO.md) e use `episodes/teste-mini-video` como modelo.

O motor é agnóstico à marca: `brand/<nome>/marca.yaml`, poses SVG/PNG, cores e retrato próprios. Também aceita novos personagens sem depender de ativos comerciais.

## Observações e limites

- **Voz:** biblioteca `edge-tts` utiliza um serviço não oficial. Pode funcionar hoje, mas não tem SLA e os direitos comerciais devem ser avaliados antes de monetização. Um provedor oficial de voz poderá substituir a interface de áudio futuramente.
- **Reels/Shorts/TikTok:** há presets de resolução e áreas seguras (estimativas, não regras oficiais); confira o resultado no aplicativo. **YouTube horizontal** é gerado no modo composição, com layout próprio; no motor clássico ainda requer validação.
- **Qualidade:** QA técnico não substitui ouvir a voz, verificar fontes e aprovar a narrativa.
- **Licenças:** cada asset de episódio declara origem e licença. Não envie arquivos de terceiros sem direitos.
- **GitHub:** código, storyboards e assets originais versionados; MP4s, cache de voz e temporários ficam fora do histórico.

## Tutorial web (legado)

`py motor/gravar.py videos/<pasta>` utiliza Edge no Windows para gravar tutoriais de páginas. A nova CLI de animação não altera esse subsistema. Veja [documentação de tutoriais](docs/01_COMO_FAZER_UM_VIDEO.md).

Licenças das dependências e requisitos de máquina: [docs/10_LICENCAS_E_REQUISITOS.md](docs/10_LICENCAS_E_REQUISITOS.md).

Código sob [MIT](LICENSE). Contribuições: [CONTRIBUTING.md](CONTRIBUTING.md).


## Motor híbrido experimental
Isto vale só para o perfil experimental `motor: hibrido` (no modo composição a técnica é livre por cena).
Leia `docs/06_MOTOR_HIBRIDO.md` antes de usá-lo. O padrão segue 2D; use `producao: {motor: hibrido, fps: 60}` somente quando a cena exigir profundidade ou anatomia espacial, com página compatível. Teste o ambiente e o exemplo WebGL antes de prometer produção. Não publique nem gaste créditos sem aprovação. Esta base não inclui todo o motor documentado pelo Kiniss.
