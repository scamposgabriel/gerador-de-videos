# Radar de oportunidades de canal: pontua histórias candidatas e coleta o que dá para coletar sem chave.
#   py ferramentas/radar.py pontuar pesquisas/candidatos.json      tabela ordenada (e .md ao lado)
#   py ferramentas/radar.py tendencias                            assuntos em alta no Google (EUA, Reino Unido, Canadá, Austrália)
#   py ferramentas/radar.py wikipedia Emu_War Exploding_whale     leituras do artigo nos últimos 12 meses
# As notas de 0 a 10 de cada critério são JULGAMENTO; os campos "dados" são números medidos, com a data. Não misturar.
# O que o radar não faz: ler o YouTube (isso é feito no navegador ou, com chave, por pesquisa_youtube.py).
import datetime as dt
import json
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

PESOS = {"viral": 3, "em_alta": 2, "eua": 1.5, "curiosidade": 2, "clique": 2.5, "retencao": 2.5, "compartilhar": 1.5,
         "thumbnail": 1.5, "animacao3d": 1, "pouca_concorrencia": 2, "producao_barata": 1.5}
AGENTE = {"User-Agent": "radar-de-temas/1.0"}


def baixar(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=AGENTE), timeout=30) as r:
        return r.read()


def pontuar(arq: Path):
    dados = json.loads(arq.read_text(encoding="utf-8"))
    linhas = []
    for c in dados["candidatos"]:
        faltam = [k for k in PESOS if k not in c["notas"]]
        if faltam:
            raise SystemExit(f"{c['nome']}: faltam as notas {faltam}")
        nota = round(10 * sum(c["notas"][k] * p for k, p in PESOS.items()) / sum(PESOS.values()))
        linhas.append((nota, c))
    linhas.sort(key=lambda x: -x[0])
    out = [f"# Pontuação das histórias ({dados.get('data', '')})", "", "Nota de 0 a 100: julgamento ponderado. A coluna de dados é medida.", "",
           "| Nota | História | Formato | Dados medidos |", "|---|---|---|---|"]
    out += [f"| {n} | {c['nome']} | {c['formato']} | {c.get('dados', '-')} |" for n, c in linhas]
    texto = "\n".join(out) + "\n"
    arq.with_suffix(".md").write_text(texto, encoding="utf-8")
    print(texto)


def tendencias():
    for pais in ("US", "GB", "CA", "AU"):
        raiz = ET.fromstring(baixar(f"https://trends.google.com/trending/rss?geo={pais}"))
        nomes = [f"{i.findtext('title')} ({i.findtext('{https://trends.google.com/trending/rss}approx_traffic')})" for i in raiz.iter("item")]
        print(f"== {pais}: " + "; ".join(nomes[:15]))


def wikipedia(artigos):
    fim = dt.date.today().replace(day=1) - dt.timedelta(days=1)
    ini = (fim.replace(day=1) - dt.timedelta(days=334)).replace(day=1)
    for a in artigos:
        url = ("https://wikimedia.org/api/rest_v1/metrics/pageviews/per-article/en.wikipedia/all-access/user/"
               f"{urllib.parse.quote(a, safe='')}/monthly/{ini:%Y%m%d}00/{fim:%Y%m%d}00")
        try:
            v = [i["views"] for i in json.loads(baixar(url))["items"]]
            print(f"{a}: {sum(v)} em {len(v)} meses; último mês {v[-1]}")
        except Exception as e:
            print(f"{a}: falhou ({e})")
        time.sleep(1.5)                                   # a API recusa pedidos em rajada


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    cmd, resto = (sys.argv[1] if len(sys.argv) > 1 else ""), sys.argv[2:]
    if cmd == "pontuar" and resto:
        pontuar(Path(resto[0]))
    elif cmd == "tendencias":
        tendencias()
    elif cmd == "wikipedia" and resto:
        wikipedia(resto)
    else:
        print("uso: py ferramentas/radar.py pontuar <candidatos.json> | tendencias | wikipedia <Artigo> [...]")
