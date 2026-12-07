"""Pacote de entrega: copia o que existe em output/ e reports/ e escreve um índice por plataforma. Não publica nada."""
import json
import shutil
from pathlib import Path

from .shared.paths import sha256


def exportar(pasta: Path, destino: Path) -> list[Path]:
    pasta, destino = Path(pasta).resolve(), Path(destino).resolve()
    manifestos = sorted((pasta / "reports").glob("manifest*.json"))
    if not manifestos:
        raise FileNotFoundError("nenhuma produção encontrada: rode `python -m engine episodio <pasta>` antes")
    destino.mkdir(parents=True, exist_ok=True)
    feitos, indice = [], []
    for arq in manifestos:
        m = json.loads(arq.read_text(encoding="utf-8"))
        gerados = [x for x in m["arquivos"] if x["tipo"] in ("video-final", "capa")]
        presentes = [pasta / "output" / Path(x["caminho"]).name for x in gerados]
        if not all(p.is_file() for p in presentes):
            continue                                             # produção antiga cujo arquivo já não existe
        for item, origem in zip(gerados, presentes):
            if sha256(origem) != item["sha256"]:
                raise RuntimeError(f"{origem.name} mudou depois do QA: produza de novo antes de exportar")
            shutil.copy2(origem, destino / origem.name)
            feitos.append(destino / origem.name)
        qa = arq.with_name(arq.name.replace("manifest", "QA_FINAL"))
        for r in (arq, qa):
            if r.is_file():
                shutil.copy2(r, destino / r.name)
                feitos.append(destino / r.name)
        indice.append({"formato": m["plataforma"], "atende": m.get("atende", [m["plataforma"]]), "variante": m.get("variante"),
                       "video": presentes[0].name, "capa": presentes[1].name, "qa": m["status"]["qa"]})
    idx = destino / "entrega.json"
    idx.write_text(json.dumps({"episodio": pasta.name, "publicado": False, "itens": indice}, ensure_ascii=False, indent=1), encoding="utf-8")
    return feitos + [idx]
