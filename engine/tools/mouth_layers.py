"""Gera as camadas de boca de um personagem 2D SEM alterar a arte original (extra opcional `personagem`: Pillow).

Lê `personagem.yaml` da marca:
  boca:
    poses:
      <pose>: {apagar: [[x,y],...], frente: [[x,y],...], frente_max_vermelho: 150, fundo: boca/x-fundo.png, sobrepor: boca/x-frente.png}
- `fundo`: só a região `apagar` (a boca desenhada), preenchida com a pele ao redor (difusão); o resto é transparente.
- `sobrepor`: recorte da própria pose dentro de `frente` (ex.: bigode), para ficar à frente da boca animada.

Uso:  python -m engine camadas-boca <pasta-da-marca>
"""
from pathlib import Path

import numpy as np

from ..shared.config import ler_yaml


def _mascara(tam, poligono, dilatar=0):
    from PIL import Image, ImageDraw, ImageFilter
    m = Image.new("L", tam, 0)
    ImageDraw.Draw(m).polygon([tuple(p) for p in poligono], fill=255)
    if dilatar:
        m = m.filter(ImageFilter.MaxFilter(2 * dilatar + 1))
    return m


def _difundir(rgb: np.ndarray, buraco: np.ndarray, fontes: np.ndarray, passos=900) -> np.ndarray:
    """Preenche `buraco` espalhando a cor dos pixels `fontes` vizinhos (equação do calor)."""
    img = rgb.astype(np.float32).copy()
    peso = fontes.astype(np.float32)
    acum = img * peso[..., None]
    for _ in range(passos):
        viz_c = sum(np.roll(acum, d, a) for d, a in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
        viz_p = sum(np.roll(peso, d, a) for d, a in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
        novo_p = np.minimum(viz_p / 4, 1.0)
        novo_c = np.where(viz_p[..., None] > 0, viz_c / np.maximum(viz_p, 1e-9)[..., None], 0)
        peso = np.where(buraco, novo_p, fontes.astype(np.float32))
        acum = np.where(buraco[..., None], novo_c * peso[..., None], img * fontes[..., None])
    cor = np.where(peso[..., None] > 0, acum / np.maximum(peso, 1e-9)[..., None], img)
    return np.where(buraco[..., None], cor, img)


def gerar(marca: Path) -> list[Path]:
    try:
        from PIL import Image, ImageFilter
    except ImportError as e:
        raise RuntimeError('instale o extra: pip install -e ".[personagem]"') from e
    marca = Path(marca)
    m = ler_yaml(marca / "marca.yaml")
    rig = ler_yaml(marca / "personagem.yaml")
    feitos = []
    for pose, cfg in rig["boca"]["poses"].items():
        arq = marca / m.get("poses_pasta", "poses") / f"{m.get('prefixo_pose', '')}{pose}.{m.get('extensao_pose', 'png')}"
        orig = Image.open(arq).convert("RGBA")
        a = np.array(orig)
        buraco = np.array(_mascara(orig.size, cfg["apagar"], 2)) > 0
        ys, xs = np.nonzero(buraco)
        y0, y1, x0, x1 = ys.min() - 24, ys.max() + 25, xs.min() - 24, xs.max() + 25
        rec = a[y0:y1, x0:x1, :3].astype(np.float32)
        b = buraco[y0:y1, x0:x1]
        r, g, bl = rec[..., 0], rec[..., 1], rec[..., 2]
        pele = (r > 190) & (g > 95) & (g < 200) & (bl < 160) & (r - g > 40)      # só pele serve de fonte (não bigode/traço)
        fontes = pele & ~b
        cheio = _difundir(rec, b, fontes)
        fundo = np.zeros((*a.shape[:2], 4), np.uint8)
        alfa = np.array(_mascara(orig.size, cfg["apagar"], 3).filter(ImageFilter.GaussianBlur(1.2)))
        fundo[y0:y1, x0:x1, :3] = np.clip(cheio, 0, 255).astype(np.uint8)
        fundo[..., 3] = alfa
        saida = marca / cfg["fundo"]
        saida.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(fundo).save(saida, optimize=True)
        feitos.append(saida)
        frente = a.copy()
        mask = np.array(_mascara(orig.size, cfg["frente"]).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)
        escuro = a[..., 0] < cfg.get("frente_max_vermelho", 255)
        frente[..., 3] = (a[..., 3] * (mask / 255) * escuro).astype(np.uint8)
        saida = marca / cfg["sobrepor"]
        Image.fromarray(frente).save(saida, optimize=True)
        feitos.append(saida)
    return feitos
