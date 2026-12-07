"""No GitHub Actions, cada falha vira uma anotação pública da execução (o log completo exige login)."""
import os
import sys


def pytest_runtest_logreport(report):
    if not (report.failed and os.environ.get("GITHUB_ACTIONS")):
        return
    texto = "\n".join(report.longreprtext.splitlines()[-30:])[:3500]
    texto = texto.replace("%", "%25").replace("\r", "%0D").replace("\n", "%0A")
    sys.__stdout__.write(f"\n::error title={report.nodeid.replace(',', ';').replace('::', ' ')}::{texto}\n")
    sys.__stdout__.flush()
