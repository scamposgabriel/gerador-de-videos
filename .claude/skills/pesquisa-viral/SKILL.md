---
name: pesquisa-viral
description: Pesquisa temas e referências de vídeos de alto desempenho, identifica outliers com métricas verificáveis e sugere ideias originais para Reels, Shorts, TikTok e YouTube. Use quando pedirem tendências, nichos ou o que está viralizando.
---

# Pesquisa viral

1. Identifique tema, audiência, idioma e plataforma.
2. Quando autorizado e com chave configurada, use `ferramentas/pesquisa_youtube.py` (YouTube Data API oficial) para títulos, views e dados públicos. Consumo de cota deve ser informado.
3. Se vidIQ MCP estiver efetivamente conectado nesta sessão do Claude, use dados observados e registre fonte/data. Não presuma acesso ao MCP que existe em outro assistente.
4. Para TikTok e Instagram, use somente fontes permitidas e números observados; sem scraping ou download não autorizado.
5. Normalize dados: visualizações, seguidores, duração, data; compare com histórico disponível. Não invente retenção/Outlier Score.
6. Encaminhe os melhores exemplos à skill `engenharia-reversa` (apenas conteúdo legitimamente acessível).
7. Entregue 5–10 ideias originais, com pergunta/gancho, demonstração visual possível, evidências, limitações e fontes.
8. Distingua demanda, viralidade e RPM (receita por mil views). Nenhuma é garantia de sucesso.
9. Em cada referência registre o formato e a estrutura: o que aparece no primeiro quadro, a primeira frase, quando vem a
   recompensa e como termina. Padrão que se repete em canais diferentes vale mais que um caso isolado.
10. Retenção de vídeo alheio não é pública: trate o que a explicaria como **hipótese** e diga em que se baseia. A
    recomendação final cita a evidência de cada ideia e como testá-la nos nossos vídeos.

Não copie roteiros, títulos marcantes, ilustrações ou identidades de outros criadores.
