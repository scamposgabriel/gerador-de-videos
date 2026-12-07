# Exemplo genérico do motor 3D: uma pessoa e um mascote conversam num campo. Serve de molde e de teste de ponta a ponta.
#   py motor/animar.py exemplos/exemplo-generico --fotos 0.5,2,4        (fotos de conferência)
#   py motor/animar.py exemplos/exemplo-generico                         (vídeo inteiro)
# A voz "windows" é offline (robótica, só para teste). Para voz melhor troque por {"motor": "edge", "nome": "pt-BR-AntonioNeural"}.
# Nenhum fato real é afirmado: o texto é só demonstração do motor.

CONFIG = dict(
    pagina="pagina.html",
    motor3d=True,
    tela=(1080, 1920),
    densidade=1,
    fps=30,
    voz={"motor": "windows", "nome": "Maria", "taxa": "1.0"},
    saida="exemplo-generico.mp4",
    trilha=True, trilha_estilo="cinema", vol_musica=0.6,
    intro=0.1, folga=0.14, fim=0.8,
    crf=20,
)

LINHAS = [
    ("g01", "nar", "Este é um exemplo do motor de vídeo em três D."),
    ("g02", "pes", "Tudo aqui é desenhado por código, quadro a quadro."),
    ("g03", "nar", "A câmera, a voz e os sons seguem a mesma linha do tempo."),
    ("g04", "mascote", "E eu sou só um personagem genérico. Troque-me pelo seu!"),
]

FALAS = []
for _i, (_g, _q, _txt, *_extra) in enumerate(LINHAS, 1):
    _f = dict(id=f"{_i:03d}", cena=f"{_g}|{_i:03d}|{_q}", fala=_txt)
    if _extra:
        _f["folga"] = _extra[0]
    FALAS.append(_f)

BATIDAS = [
    ("g01", "gancho", "campo aberto, câmera se aproxima", "pop", "aproximação", "corte"),
    ("g02", "promessa", "pessoa explica", "whoosh", "recuo", "corte"),
    ("g03", "plano", "dois personagens lado a lado", "plim", "grua", "corte"),
    ("g04", "fecho", "mascote fala com a câmera", "pop", "aproximação", "fim"),
]
