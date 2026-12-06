"""Escolha do navegador. Windows: Microsoft Edge instalado (canal 'msedge'). Mac/Linux (ou sem Edge): Chromium do Playwright
(instale uma vez com `python -m playwright install chromium`). Configurável em config/production.yaml (navegador: auto|msedge|chromium).
"""
import platform


SEM_GPU = ["--disable-gpu", "--disable-gpu-compositing", "--disable-gpu-rasterization"]


async def abrir(pw, preferencia: str = "auto", args: list[str] | None = None):
    """args padrão = SEM_GPU: com a GPU, a borda do texto varia ±1 nível de cor entre execuções (medido na POC);
    sem ela, o mesmo quadro sai idêntico byte a byte, na mesma velocidade."""
    args = SEM_GPU if args is None else args
    tentativas = []
    if preferencia in ("auto", "msedge") and (preferencia == "msedge" or platform.system() == "Windows"):
        tentativas.append(("msedge", {"channel": "msedge"}))
    if preferencia in ("auto", "chromium"):
        tentativas.append(("chromium", {}))
    erros = []
    for nome, kw in tentativas:
        try:
            return await pw.chromium.launch(args=args, **kw), nome
        except Exception as e:                            # navegador não instalado: tenta o próximo
            erros.append(f"{nome}: {str(e).splitlines()[0]}")
    raise RuntimeError("nenhum navegador abriu. " + " | ".join(erros) +
                       " — no Mac/Linux rode: python -m playwright install chromium")
