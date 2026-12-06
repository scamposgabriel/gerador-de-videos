# Migração do motor animado (v0.3 → v0.4)

## Mudanças
- Vídeos animados deixam de usar `motor/animar.py` e passam a usar `python -m engine episodio episodes/<id>`.
- Contratos de episódios em YAML: briefing, pesquisa, roteiro, storyboard e assets.
- Personagens originais em SVG na pasta `brand/`.
- Motor determinístico com navegador headless, efeitos em Python, FFmpeg, QA e capa.
- Exemplos públicos: `episodes/teste-mini-video` e `episodes/saneamento-10s`.
- Skills `roteirista` e `gerador-de-video` atualizadas.
- `motor/gravar.py` permanece para tutoriais web no Windows/Edge.

## Caso use projetos da versão anterior
Os arquivos antigos continuam disponíveis no histórico do GitHub. Para migrar, crie os contratos e a página de cena conforme `episodes/teste-mini-video`. Não copie automaticamente páginas antigas: a interface `render(t)` mudou.

A biblioteca `creative-intelligence/` permanece no repositório. A migração não depende da Higgsfield nem de 3D.

## Alterações de licença e segurança
Os exemplos atuais são ilustrações SVG originais, não os personagens nem as narrações do repositório privado. A voz nova usa Edge TTS; verifique direitos antes de monetizar e não exponha dados pessoais em chamadas externas.
