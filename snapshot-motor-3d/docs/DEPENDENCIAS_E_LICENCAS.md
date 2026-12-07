# Dependências e licenças

Versões abaixo são as **instaladas e medidas** na máquina de teste (Windows 11). Nenhuma versão foi inventada; o que não foi lido do
ambiente ou da página oficial aparece como "não verificado".

## Python (arquivo `requirements.txt`)

| Pacote | Versão testada | Licença (metadados do pacote) | Uso |
|---|---|---|---|
| playwright | 1.65.2 | Apache-2.0 | Controla o Edge e fotografa cada quadro |
| numpy | 2.5.5 | BSD-3-Clause (+ licenças embutidas permissivas) | Áudio e medidas |
| edge-tts | 7.3.1 | **LGPLv3** (classificador do pacote) | Vozes neurais do Edge (opcional) |
| faster-whisper | 1.2.1 | MIT | Revisão de áudio por transcrição (opcional) |
| ctranslate2 | 4.9.2 | MIT | Motor do faster-whisper (opcional) |
| onnxruntime | 1.32.0 | MIT | Dependência do faster-whisper (opcional) |

Dependências transitivas (aiohttp, tokenizers, huggingface-hub, av) vêm junto e têm licenças permissivas (Apache-2.0/MIT/BSD) nos metadados
instalados, **mas não foram auditadas uma a uma**.

Python usado: 3.12.10 (o motor original foi desenvolvido em 3.14; o teste de render real foi feito em 3.12.10).

## Programas externos (não distribuídos neste repositório)

| Programa | Versão testada | Observação |
|---|---|---|
| Microsoft Edge | 158.0.4370.61 | Licença proprietária; o motor usa o Edge já instalado (`channel="msedge"`), não o redistribui |
| FFmpeg | 9.1 (build "full" gyan.dev) | Esse build é GPL; **não** vem no repositório. Quem redistribuir binários precisa cumprir a GPL |
| Windows (voz offline) | pt-BR (OneCore) | Uso local; nada sai da máquina |

## Código de terceiros dentro do repositório

| Item | Versão | Licença | Local |
|---|---|---|---|
| three.js | 0.187.0 | MIT (arquivo `LICENSE` ao lado e campo `license` do `package.json`) | `motor/vendor/three/` |

## Modelos de reconhecimento de voz (NÃO incluídos)

O snapshot não traz modelos (o local tem cerca de 480 MB só no `whisper-small`). Para `qa_audio.py`:
baixar a conversão CTranslate2 do Whisper para `motor/vendor/whisper-small/` (pt) ou `motor/vendor/whisper-small.en/` (en), com
`model.bin`, `config.json`, `tokenizer.json` e `vocabulary.txt`.

- Páginas dos modelos convertidos `Systran/faster-whisper-small` e `-small.en` (leitura em 7/12/2026): o selo de licença é **MIT**; o texto diz que são conversões de
  `openai/whisper-small` e `openai/whisper-small.en`. As páginas não trazem texto de licença separado.
- Repositório `openai/whisper`: `LICENSE` é MIT, "Copyright (c) 2022 OpenAI", e a página **não** menciona os pesos. Quem for redistribuir os pesos deve
  confirmar a licença dos pesos na fonte; neste snapshot eles não são redistribuídos.

## Serviços online opcionais

- **edge** (edge-tts): usa um serviço da Microsoft **não oficial** para texto-para-fala; pode mudar ou ser bloqueado sem aviso, e envia o **texto das falas** para fora. Não pôr dado de cliente na fala.
- **elevenlabs**: exige chave do próprio usuário em arquivo fora do repositório (`~/.secrets/elevenlabs/.env`). Termos e plano da conta valem.
- **pesquisa_youtube.py**: chave da YouTube Data API v3 do próprio usuário (`~/.secrets/youtube/.env` ou variável de ambiente), cota diária limitada.

Nada disso é necessário para o caminho offline (voz `windows`, trilha e efeitos sintetizados).

## Obrigações a registrar antes de publicar o repositório

1. Manter o `LICENSE` do three.js junto do código vendorizado.
2. Não incluir binários do FFmpeg, do Edge ou modelos sem verificar a licença de cada um.
3. O código próprio do snapshot fica sob a licença **MIT** do arquivo `LICENSE` na raiz do repositório (a mesma da `main`).
4. Registrar o uso do edge-tts (LGPLv3, importado como biblioteca instalada pelo usuário, sem cópia no repositório) como dependência opcional.
