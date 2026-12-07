# Guia para o responsável pela skill original

Documento curto, para ler primeiro. Os detalhes estão nos outros seis arquivos desta pasta. **Esta auditoria não alterou nada do gerador**: tudo que está descrito aqui já existia no projeto; só foi lido e documentado.

## 1. O que você precisa saber em 1 minuto

- O gerador original **continua funcionando igual**. O 3D é um *modo a mais*, ligado por `CONFIG["motor3d"] = True` no `roteiro.py` do vídeo (`motor/animar.py:143`). Sem isso, o caminho 2D antigo roda como antes.
- A ideia central do seu projeto foi **mantida**: o relógio é do gravador. A página só precisa responder a `render(t)`; o Python fotografa cada quadro e entrega ao ffmpeg. Foi isso que permitiu trocar o desenho 2D (HTML/SVG) por desenho 3D (WebGL/Three.js) sem refazer o resto.
- Os arquivos do pacote original **não foram editados** (mesma data e hash de 21/11/2026): as 3 `SKILL.md`, `CLAUDE.md`, `README.md`, `qa.py`, `trilha.py`, `gravar.py`, `camada.js`, etc. As exceções são `motor/animar.py` e `motor/vozes.py`, que foram evoluindo (o `animar.py` ganhou +133/−13 linhas só no 3D).
- O 3D **ainda não está descrito nas `SKILL.md`**. Quem usa o projeto precisa ler `docs/3d/` e a diretriz editorial privada.

## 2. O que mudou, em uma tabela

| | Original (2D) | Hoje (3D) |
|---|---|---|
| Desenho | HTML/CSS/SVG | Three.js (WebGL) com GPU |
| Câmera | transformação 2D por quadros-chave | câmera de perspectiva real, trilhos e foco |
| Luz e sombra | desenhadas | reais (sombras, AO, profundidade de campo, desfoque de movimento) |
| Personagem | SVG com poses | boneco 3D articulado (juntas rígidas, **sem skinning**) |
| Boca | pelo tempo das palavras | pelo volume e forma espectral da voz |
| Som | trilha e efeitos sintetizados | idem + `sons_cine.py` (efeitos e trilha em seções) |
| Vídeo longo | uma gravação só | partes (`--parte K/N`) e montagem (`--montar N`) |
| QA | `qa.py` (técnico, sem nota) | `qa3d.py` (nota 0–100), `qa_audio.py`, `retencao.py` |
| Formatos | 9:16 e tutorial; 16:9 já existia em 2D | 9:16 e 16:9 em 3D |

Comparação completa com linhas de código: `COMPARATIVO_2D_VS_3D.md`.

## 3. O que você pode aproveitar

Cada item está ligado a um arquivo que existe hoje:

1. **Validação antes de gravar** (`motor/motor3d/diretor.js`, função `validar`): mede enquadramento, pés no chão, teleporte e legenda sobre rosto, e corrige o que dá. A ideia vale também para páginas 2D.
2. **Detecção de defeitos pela imagem** (`motor/qa3d.py`): trechos parados, falta de novidade, exposição, nitidez. Funciona sobre qualquer MP4, 2D ou 3D (só um 2D foi medido: ver comparativo).
3. **Revisão de áudio com reconhecedor de voz** (`motor/qa_audio.py`): confere se a fala é entendida e se a voz fica acima do fundo, em dB. Exige `faster-whisper` e o modelo `whisper-small.en` (**não estão no `requirements.txt`**).
4. **Mixagem em duas passagens** (`mixar_cinema`, `animar.py:207-229`): voz tratada, música e efeitos sob `sidechaincompress`, `loudnorm` −14 LUFS. Pode ser usada no 2D.
5. **Boca guiada pelo áudio** (`amplitude_das_falas`, `animar.py:121-139`): gera `amp`, `redondo` e `ampFps` por cena; as páginas 2D (hoje com `falaAmp(t)` baseado no tempo das palavras) poderiam lê-los.
6. **Vídeo longo em partes** (`--parte`, `--montar`): vale para qualquer página cujo `render(t)` dependa só de `t`.
7. **Servir o motor por URL virtual** (`_servir_3d`, `animar.py:101-118`): resolve módulos ES e caminhos longos no Windows sem servidor externo.
8. **Nota de retenção do roteiro** (`motor/retencao.py`): checa tipos de batida, gancho e loop a partir de `LINHAS`/`BATIDAS`.

## 4. Como integrar sem quebrar nada

Isto é **sugestão de caminho**, não algo que foi feito nem foi testado nesta auditoria.

- Trate o 3D como pacote opcional: o interruptor `motor3d` já isola os dois modos.
- Se quiser só os verificadores, copie `qa3d.py`, `qa_audio.py`, `retencao.py` e instale `faster-whisper`.
- Se quiser o 3D completo, copie `motor/motor3d/`, `motor/vendor/three/` e as mudanças de `animar.py`; compare com o `animar.py` original **que não está preservado aqui** (ver limites abaixo).
- Antes de qualquer mudança, tire cópia: o projeto usa `backups/*.zip` e `backups/*-antes-*.py` desse jeito.

## 5. Limites e cuidados

- **Sem Git**: o histórico foi reconstruído por datas de arquivo e backups. Fatos marcados "(indireto)" são deduções.
- `animar.py` e `vozes.py` do pacote de 21/11 **não existem aqui**; a mais antiga é de 23/11 e 28/11 (backup).
- `requirements.txt` não lista `faster-whisper`; versões do README (Python 3.14, Playwright 1.62) diferem da máquina que fez o 3D (Python 3.12.10, Playwright 1.65.2).
- O 3D exige GPU/WebGL e Windows com Edge. Vozes usam Edge TTS, serviço não oficial.
- Nota alta no `qa3d.py` significa "sem defeitos técnicos medidos". **Não prova audiência.** Nenhum dado de público foi analisado.
- Não existem: importação de modelos externos, esqueleto com pele, captura de movimento, sincronia por fonema, nem motor de física de terceiros. A onda de líquido viscoso é um modelo próprio, não simulação de fluido.
- Cada episódio 3D precisa do seu `cena.js`.

## 6. Mapa de leitura (ordem sugerida)

1. Este guia.
2. `COMPARATIVO_2D_VS_3D.md`: o que mudou, item a item.
3. `DIAGRAMA_ARQUITETURA.md` e `ARQUITETURA_ATUAL.md`: como roda hoje.
4. `TECNOLOGIAS_UTILIZADAS.md`: bibliotecas e versões (confirmado × indireto × hipótese).
5. `HISTORICO_DE_MUDANCAS.md`: cronologia.
6. `RELATORIO_TECNICO_COMPLETO.md`: tudo junto, com as 12 perguntas respondidas.

## 7. Se quiser ver o 3D funcionando

Arquivos de saída já prontos (não precisa gerar nada):

- Piloto curto: `videos/piloto3d/saida/` (26 s, 9:16).
- Longo 16:9: `videos/longo3d-B/saida/` (8:06) e `videos/longo3d-A/saida/` (6:21).
- Relatórios de qualidade: `aprovacao.json` e `audio.json` em cada pasta `saida/`.
- Comparação "antes × depois" do piloto: `docs/3d/4-relatorio-2026-12-05.md`.
