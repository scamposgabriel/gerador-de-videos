# Vídeos animados 2D — motor determinístico

O motor atual é `engine/`, e não `motor/animar.py`.

1. Monte o episódio com os cinco contratos: briefing, pesquisa, roteiro, storyboard e assets (pasta `episodes/<id>`).
2. A narração é gerada por `engine/audio/tts.py`; o cache de voz fica em `assets/narracao/` fora do Git.
3. A página `scenes/pagina.html` importa `../../../engine/renderer/runtime.js` e declara `window.EPISODIO` com `cenas`, `fim` e `capa`.
4. O motor entrega timeline com palavras e chama `iniciar(TL)` e `render(t)` exatamente por quadro.
5. O runtime oferece `ator`, `h`, `svg`, `anim`, `entra`, `carimbo`, `quando`, `som`; veja o exemplo do Lumi.
6. `python -m engine fotos <ep> 0,2,5,-1` mostra quadros e capa; `python -m engine episodio <ep> --ate 5` grava teste.
7. `python -m engine episodio <ep>` exporta MP4 H.264/AAC, capa PNG, QA e manifesto.

O `render(t)` é **determinístico** (não acumula estado do quadro anterior). Use apenas efeitos originais ou com licença. Personagens são SVG/PNG referenciados em `brand/<marca>/marca.yaml`; os exemplos públicos são Lumi e Lia/Gotinha.

**Narração:** Edge TTS depende da internet para áudio novo e seus direitos de uso comercial não foram confirmados. **Limitação:** a implementação padrão é 2D; cenários e personagens 3D não são uma capacidade já entregue.

**Testes:** `python -m pytest tests`, `python -m engine poc`, `python -m pytest creative-intelligence/tests`. A inspeção humana de áudio, ritmo e fato científico continua necessária.
