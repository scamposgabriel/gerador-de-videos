# Como executar o motor 3D (snapshot)

Tudo a partir da pasta `snapshot-motor-3d/`. Windows 11 com PowerShell.

## 1. Pré-requisitos

- Python 3.12 (`py --version`), FFmpeg e FFprobe no PATH (`ffmpeg -version`), Microsoft Edge instalado, GPU com WebGL.
- Dependências Python: `py -m pip install -r requirements.txt`
- Não há Node, npm nem build: o three.js já vem vendorizado e é servido do disco.

## 2. Primeiro teste (offline, sem chave)

```powershell
py motor/animar.py exemplos/exemplo-generico --fotos 0.5,4
```

Grava fotos em `exemplos/exemplo-generico/saida/fotos/`. Se as fotos saírem, Edge, GPU e página estão certos.

```powershell
py motor/animar.py exemplos/exemplo-generico
```

Gera `saida/exemplo-generico.mp4` (vertical 1080 × 1920, 30 q/s, ~22 s) com voz do Windows, efeitos, trilha e relatório de qualidade.

## 3. Criar um vídeo novo

1. Copie `exemplos/exemplo-generico` para uma pasta nova (ex.: `videos/meu-video`). **Não** edite o exemplo.
2. Em `roteiro.py`: `CONFIG` (tela, fps, voz, saída), `LINHAS`/`FALAS` (texto e quem fala) e `BATIDAS` (estrutura de retenção).
3. Em `cena.js`: mundo, atores, planos de câmera, carimbos e sons. A página só pode depender do tempo `t` (`render(t)`), nunca de relógio ou `Math.random()`.
4. Confira por fotos, depois grave o vídeo inteiro.

## 4. Opções do `animar.py`

| Opção | Efeito |
|---|---|
| `--fotos 1,5,9.5` | Fotos nos instantes (s); não grava vídeo |
| `--de S --ate S` | Trecho de teste, grava `saida/teste.mp4` |
| `--parte K/N` | Grava só a imagem da parte K de N (vídeo longo) |
| `--montar N` | Junta N partes, mistura o áudio e faz o controle de qualidade |
| `--refazer-vozes` | Ignora o cache de vozes (cache por id da fala) |

Para vídeo horizontal use `tela=(1920, 1080)` no `CONFIG`.

## 5. Controles de qualidade

```powershell
py motor/qa3d.py exemplos/exemplo-generico        # nota 0-100 técnica e visual
py motor/retencao.py exemplos/exemplo-generico    # estrutura de retenção do roteiro
py motor/qa_audio.py exemplos/exemplo-generico    # exige modelo faster-whisper (não incluído)
```

`qa3d` e `retencao` medem critérios de **Short** (cortes frequentes, gancho no primeiro segundo etc.). O exemplo genérico é uma demonstração lenta e é
reprovado nesses critérios de ritmo (ver `LIMITACOES_CONHECIDAS.md`); o que ele garante é a parte técnica e de cena.

## 6. Vozes

- `windows` (padrão do exemplo): offline, robótica, para rascunho.
- `edge`: `{"motor": "edge", "nome": "pt-BR-AntonioNeural"}`; envia o texto das falas ao serviço da Microsoft; sem chave.
- `elevenlabs`: chave do usuário em `~/.secrets/elevenlabs/.env` (linha `ELEVENLABS_API_KEY=...`). Nunca coloque chave no repositório.

## 7. Testes automatizados

```powershell
py -m unittest discover -s tests -p "test_snapshot_unitarios.py" -v    # sem GPU, ~1 s
py -m unittest tests.test_render_real -v                               # render real, vários minutos
```

`GV_PULAR_RENDER=1` pula os testes de render (por exemplo em máquina sem GPU). Os testes de render pulam sozinhos, informando o motivo, se faltar Edge, FFmpeg ou playwright.

## 8. Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Página preta ou erro de WebGL | Edge sem aceleração por GPU; atualize o driver |
| `Modelo de reconhecimento de voz ausente` | `qa_audio.py` sem o modelo; ver `DEPENDENCIAS_E_LICENCAS.md` |
| Nome de saída longo demais | Limite de caminho do Windows; encurte `CONFIG["saida"]` |
| Erro em `ffmpeg` | FFmpeg fora do PATH |
