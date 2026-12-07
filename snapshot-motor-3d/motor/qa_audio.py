# Revisão de áudio — mede o que dá para medir sem ouvido humano:
#   1. o reconhecedor de voz (faster-whisper, local) transcreve a voz sozinha e a mixagem final; compara com o roteiro.
#      Palavra que some na mixagem mas não na voz sozinha = música ou efeito atrapalhando.
#   2. quanto a voz fica acima da música + efeitos em cada palavra (dB, faixa de 200 a 5000 Hz).
#   py motor/qa_audio.py videos/<pasta>
# Precisa dos arquivos de trabalho do animar.py (narracao.wav, fundo.wav) do mesmo vídeo.
# Reconhecer a palavra não prova que a pronúncia soa natural: isso é de ouvido.
import difflib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np

MOTOR = Path(__file__).resolve().parent
sys.path.insert(0, str(MOTOR))
import retencao  # noqa: E402

MODELO = MOTOR / "vendor" / "whisper-small.en"
NUMEROS = {"zero": "0", "one": "1", "two": "2", "three": "3", "four": "4", "five": "5", "six": "6", "seven": "7", "eight": "8", "nine": "9",
           "ten": "10", "twelve": "12", "fourteen": "14", "nineteen": "19", "forty": "40", "ninety": "90", "hundred": "100"}
_modelo = None
EXTENSO = [("a hundred and fifty", "150"), ("a hundred and nineteen", "119"), ("a hundred and sixteen", "116"), ("six hundred twenty eight thousand", "628000"), ("thirteen thousand", "13000"), ("two point three", "2 point 3"), ("five twenty nine", "529"), ("thirty five", "35"), ("twenty five", "25"), ("twenty one", "21"), ("thirty one", "31"), ("forty one", "41"), ("twenty sixteen", "2016"), ("nineteen nineteen", "1919"), ("eleven million", "11 million"), ("seven thousand", "7000"), ("twenty eleven", "2011"), ("fifty one", "51"), ("sixty six", "66"), ("nineteen seventy eight", "1978"), ("nineteen ninety five", "1995"), ("twenty twenty two", "2022"), ("twenty nineteen", "2019"), ("fifty nine", "59"), ("four hundred", "400"),
           ("nineteen oh four", "1904"), ("eighteen fifty nine", "1859"), ("eighteen fifty eight", "1858"), ("nineteen thirty two", "1932"), ("nineteen seventy", "1970"),
           ("thirtieth", "30th"), ("ninth", "9th"), ("thirty two", "32"), ("twenty eight", "28"), ("twenty thousand", "20000"), ("ten thousand", "10000"), ("two thousand", "2000"),
           ("twelve", "12"), ("fourteen", "14"), ("nineteen", "19"), ("ninety", "90"), ("forty", "40"), ("thirty", "30"), ("twenty", "20"), ("fifty", "50"), ("eleven", "11")]


def trabalho_de(pasta: Path) -> Path:
    return Path.home() / "AppData" / "Local" / "Temp" / "gerador_videos" / pasta.name


# Modo português (6/12/2026): ligado sozinho quando a voz do vídeo é "pt-..." (ver avaliar). Usa o modelo multilíngue vendor/whisper-small
# e dobra os acentos ("três" -> "tres") dos dois lados. Em inglês nada muda.
MODELO_PT = MOTOR / "vendor" / "whisper-small"
_idioma = "en"
_dica_nomes = ""
NUMEROS_PT = {"dois": "2", "tres": "3", "quatro": "4", "cinco": "5", "seis": "6", "sete": "7", "oito": "8", "nove": "9", "dez": "10", "onze": "11",
              "doze": "12", "quinze": "15", "vinte": "20", "1": "um"}
EXTENSO_PT = [("dois mil e onze", "2011"), ("quinze metros e meio", "15 5 metros"), ("meia tonelada", "meia tonelada")]


def _dobrar(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if unicodedata.category(c) != "Mn")


def _extenso() -> list:
    return EXTENSO_PT + EXTENSO if _idioma == "pt" else EXTENSO


def normal(texto: str) -> list:
    texto = texto.lower().replace("’", "'")
    if _idioma == "pt":
        texto = _dobrar(texto)
    texto = re.sub(r"(?<=\d),(?=\d)", " " if _idioma == "pt" else "", texto); texto = re.sub(r"(?<=\d)\.(?=\d)", " point " if _idioma != "pt" else "", texto).replace("-", " ").replace(",", "")
    for de, para in _extenso():                    # o reconhecedor escreve números com algarismos
        texto = re.sub(rf"\b{de}\b", para, texto)
    palavras = re.findall(r"[a-z0-9']+", texto)
    nums = {**NUMEROS, **NUMEROS_PT} if _idioma == "pt" else NUMEROS
    return [nums.get(p, p.replace("'", "")) for p in palavras]


def transcrever(arq: Path, cortes=()) -> list:
    """cortes = instantes (s) onde partir um áudio longo: transcrito inteiro, o reconhecedor pula trechos."""
    global _modelo
    from faster_whisper import WhisperModel
    caminho = MODELO_PT if _idioma == "pt" else MODELO
    if not (caminho / "model.bin").exists():       # o snapshot NÃO traz modelos de voz (pesados); ver docs/DEPENDENCIAS_E_LICENCAS.md
        raise SystemExit(f"Modelo de reconhecimento de voz ausente: {caminho}\n"
                         "Baixe o modelo faster-whisper correspondente (small ou small.en, formato CTranslate2) para essa pasta; "
                         "veja docs/DEPENDENCIAS_E_LICENCAS.md. Sem ele o controle de áudio por transcrição não roda.")
    if _modelo is None or _modelo[0] != caminho:
        _modelo = (caminho, WhisperModel(str(caminho), device="cpu", compute_type="int8"))
    # decodifica com o ffmpeg (a versão do PyAV instalada não é compatível com a leitura do faster-whisper)
    cru = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-ac", "1", "-ar", "16000", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    onda = np.frombuffer(cru, np.int16).astype(np.float32) / 32768
    marcas = [0] + [int(c * 16000) for c in cortes if 0 < c * 16000 < len(onda)] + [len(onda)]
    palavras = []
    for a, b in zip(marcas, marcas[1:]):
        dica = {"initial_prompt": _dica_nomes} if _idioma == "pt" and _dica_nomes else {}   # só nomes próprios (Tâmisa, Disraeli...), não o roteiro
        segs, _ = _modelo[1].transcribe(onda[a:b], language=_idioma, word_timestamps=True, beam_size=5, condition_on_previous_text=False, **dica)
        palavras += [(w.word.strip(), w.start + a / 16000) for s in segs for w in (s.words or [])]
    return palavras


def comparar(esperado: list, ouvido: list):
    """esperado = [(palavra_normalizada, tempo, original)]; devolve (acerto 0..1, [palavras não reconhecidas])"""
    a = [p for p, *_ in esperado]
    b = [n for w, _ in ouvido for n in normal(w)]
    m = difflib.SequenceMatcher(a=a, b=b, autojunk=False)
    certos = set()
    for i, j, n in m.get_matching_blocks():
        certos.update(range(i, i + n))
    # junta/separa ("seagulls" x "sea gulls") conta como certo
    for tag, i1, i2, j1, j2 in m.get_opcodes():
        if tag == "replace" and "".join(a[i1:i2]) == "".join(b[j1:j2]):
            certos.update(range(i1, i2))
    if _idioma == "pt":                            # nome próprio escrito de outro jeito pelo reconhecedor ("Bazalgete" x "Bazalgette") conta como certo
        for tag, i1, i2, j1, j2 in m.get_opcodes():
            if tag == "replace" and (i2 - i1) == (j2 - j1):
                for i, j in zip(range(i1, i2), range(j1, j2)):
                    if len(a[i]) >= 6 and difflib.SequenceMatcher(a=a[i], b=b[j]).ratio() >= 0.85:
                        certos.add(i)
    faltam = [{"palavra": esperado[i][2], "t": round(esperado[i][1], 2)} for i in range(len(a)) if i not in certos]
    return len(certos) / max(1, len(a)), faltam


def ler(arq: Path, taxa=16000):
    cru = subprocess.run(["ffmpeg", "-v", "error", "-i", str(arq), "-af", "highpass=f=200,lowpass=f=5000", "-ac", "1", "-ar", str(taxa), "-f", "s16le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(cru, np.int16).astype(np.float32) / 32768


def avaliar(pasta: Path) -> dict:
    global _idioma
    cfg = retencao.carregar(pasta).CONFIG
    _idioma = "pt" if str((cfg.get("voz") or {}).get("nome", "")).startswith("pt-") else "en"
    trab = trabalho_de(pasta)
    TL = json.loads((trab / "linha_do_tempo.json").read_text(encoding="utf-8"))
    global _dica_nomes
    nomes = []                                     # nomes próprios = palavra com maiúscula que não abre frase
    for c in TL["cenas"]:
        ant = "."
        for w in c["palavras"]:
            tx = re.sub(r"[^\wÀ-ÿ]", "", w["w"])
            if tx[:1].isupper() and ant[-1:] not in ".?!:" and tx not in nomes:
                nomes.append(tx)
            ant = w["w"]
    _dica_nomes = ", ".join(nomes)
    esperado = []
    cru = lambda s: re.sub(r"[^a-z0-9']", "", (_dobrar(s.lower()) if _idioma == "pt" else s.lower()).replace("’", "'"))
    for c in TL["cenas"]:
        ws, i = c["palavras"], 0
        while i < len(ws):
            # números por extenso com mais de uma palavra ("fifty one", "twenty eleven") viram um só item, como o reconhecedor escreve
            achou = next(((de, para) for de, para in _extenso() if len(de.split()) > 1 and i + len(de.split()) <= len(ws)
                          and " ".join(cru(w["w"]) for w in ws[i:i + len(de.split())]) == de), None)
            if achou:
                k = len(achou[0].split())
                for tok in achou[1].split():
                    esperado.append((tok, c["ini"] + ws[i]["t"], " ".join(w["w"] for w in ws[i:i + k])))
                i += k; continue
            for n in normal(ws[i]["w"]):
                esperado.append((n, c["ini"] + ws[i]["t"], ws[i]["w"]))
            i += 1
    voz, mix = trab / "narracao.wav", pasta / "saida" / cfg["saida"]
    cortes = []                                    # só em vídeos longos: parte no começo de uma fala, a cada ~25 s
    if TL["cenas"][-1]["ini"] > 90:
        for c in TL["cenas"]:
            if c["ini"] - (cortes[-1] if cortes else 0) >= 25:
                cortes.append(c["ini"] - 0.05)
    acerto_voz, falta_voz = comparar(esperado, transcrever(voz, cortes))
    acerto_mix, falta_mix = comparar(esperado, transcrever(mix, cortes))
    so_mix = [f for f in falta_mix if f not in falta_voz]
    rel = {"acerto_voz_sozinha": round(acerto_voz, 3), "acerto_mixagem": round(acerto_mix, 3), "nao_reconhecidas_na_voz": falta_voz,
           "perdidas_so_na_mixagem": so_mix}
    fundo = trab / "fundo.wav"
    if fundo.exists():
        v, f = ler(trab / "voz_mixada.wav"), ler(fundo)
        razoes = []
        for c in TL["cenas"]:
            for w in c["palavras"]:
                i, j = int((c["ini"] + w["t"]) * 16000), int((c["ini"] + w["t"] + w["d"]) * 16000)
                if j - i < 800 or j > min(len(v), len(f)):
                    continue
                rv, rf = np.sqrt(np.mean(v[i:j] ** 2)), np.sqrt(np.mean(f[i:j] ** 2))
                razoes.append((float(20 * np.log10((rv + 1e-6) / (rf + 1e-6))), w["w"], round(c["ini"] + w["t"], 2)))
        db = [r[0] for r in razoes]
        rel["voz_acima_do_fundo_dB"] = {"mediana": round(float(np.median(db)), 1), "pior_10pct": round(float(np.percentile(db, 10)), 1)}
        rel["palavras_abafadas"] = [{"palavra": w, "t": t, "dB": round(d, 1)} for d, w, t in sorted(razoes)[:8] if d < 6]
    return rel


def imprimir(rel):
    print("\n== Revisão de áudio")
    print(f"   voz sozinha reconhecida: {rel['acerto_voz_sozinha']:.1%} | na mixagem final: {rel['acerto_mixagem']:.1%}")
    if rel.get("voz_acima_do_fundo_dB"):
        print(f"   voz acima da música+efeitos: mediana {rel['voz_acima_do_fundo_dB']['mediana']} dB, 10% piores {rel['voz_acima_do_fundo_dB']['pior_10pct']} dB")
    for nome, chave in (("não reconhecidas já na voz (conferir pronúncia)", "nao_reconhecidas_na_voz"), ("perdidas só na mixagem", "perdidas_so_na_mixagem"),
                        ("palavras com menos de 6 dB sobre o fundo", "palavras_abafadas")):
        if rel.get(chave):
            print(f"   {nome}:", ", ".join(f"{x['palavra']}@{x['t']}" for x in rel[chave][:14]))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    p = Path(sys.argv[1]).resolve()
    r = avaliar(p)
    imprimir(r)
    (p / "saida" / "audio.json").write_text(json.dumps(r, ensure_ascii=False, indent=1), encoding="utf-8")
