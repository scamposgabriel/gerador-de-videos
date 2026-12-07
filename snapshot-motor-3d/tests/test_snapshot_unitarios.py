"""Testes unitários do snapshot do motor 3D: não precisam de GPU, navegador nem internet.

Rodar:  py -m unittest discover -s tests -v      (de dentro de snapshot-motor-3d/)
"""
import importlib.util
import os
import py_compile
import re
import sys
import unittest
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
MOTOR = RAIZ / "motor"
EXEMPLO = RAIZ / "exemplos" / "exemplo-generico"
# o que NÃO pode estar no snapshot público (dados pessoais, caminhos locais, segredos). O three.js vendorizado fica de fora.
PROIBIDOS = [r"@gmail", r"@hotmail", r"\\Users\\", r"/Users/",
             r"ghp_[A-Za-z0-9]{10,}", r"sk-[A-Za-z0-9]{20,}", r"AKIA[0-9A-Z]{12,}"]


def termos_privados():
    """Nomes de canal, personagem ou pessoas não ficam no repositório: GV_TERMOS_PRIVADOS aponta para um arquivo local,
    com uma expressão por linha."""
    caminho = os.environ.get("GV_TERMOS_PRIVADOS")
    if not caminho:
        return []
    return [linha.strip() for linha in Path(caminho).read_text(encoding="utf-8-sig").splitlines() if linha.strip()]


def arquivos_proprios(sufixos):
    for p in RAIZ.rglob("*"):
        if p.is_file() and p.suffix in sufixos and "vendor" not in p.parts and "saida" not in p.parts and "__pycache__" not in p.parts \
                and "tests" not in p.parts:
            yield p


class SanitizacaoPublica(unittest.TestCase):
    def procurar(self, padroes):
        achados = []
        for p in arquivos_proprios({".py", ".js", ".md", ".html", ".json", ".txt", ".ps1", ".yaml", ".yml"}):
            texto = p.read_text(encoding="utf-8", errors="replace")
            for padrao in padroes:
                for m in re.finditer(padrao, texto, flags=re.IGNORECASE):
                    achados.append(f"{p.relative_to(RAIZ)}: {padrao!r} -> {texto[max(0, m.start() - 20):m.end() + 20]!r}")
        self.assertEqual(achados, [], "conteúdo proibido no snapshot:\n" + "\n".join(achados))

    def test_sem_dados_pessoais_nem_segredos(self):
        self.procurar(PROIBIDOS)

    def test_sem_termos_privados_do_autor(self):
        padroes = termos_privados()
        if not padroes:
            self.skipTest("GV_TERMOS_PRIVADOS não definido: a lista de nomes privados fica fora do repositório")
        self.procurar(padroes)

    def test_personagem_exclusivo_foi_trocado_pelo_mascote_generico(self):
        atores = (MOTOR / "motor3d" / "atores.js").read_text(encoding="utf-8")
        self.assertIn("export function criarMascote", atores)
        self.assertEqual(re.findall(r"export function (criar\w+)", atores).count("criarMascote"), 1)
        self.assertIn('tipo: "mascote"', atores)

    def test_identidade_nao_vem_embutida_no_motor(self):
        serie = (MOTOR / "motor3d" / "serie.js").read_text(encoding="utf-8")
        diretor = (MOTOR / "motor3d" / "diretor.js").read_text(encoding="utf-8")
        self.assertNotIn(".png", serie)                    # nenhum avatar de canal fixo
        self.assertIn("o.selo ?? null", serie)             # selo só se o episódio pedir
        self.assertIn('o.marca ?? "SEU CANAL"', diretor)   # marca padrão genérica

    def test_nao_ha_ativos_pesados_nem_privados(self):
        grandes = [p for p in RAIZ.rglob("*") if p.is_file() and p.stat().st_size > 5_000_000 and "saida" not in p.parts]
        self.assertEqual(grandes, [], f"arquivos acima de 5 MB: {grandes}")
        extras = [p for p in RAIZ.rglob("*") if p.suffix.lower() in {".mp4", ".mov", ".wav", ".mp3", ".bin", ".safetensors", ".onnx", ".env"}
                  and "saida" not in p.parts and "falas" not in p.parts]
        self.assertEqual(extras, [], f"mídia/modelo/segredo no snapshot: {extras}")


class ModulosPython(unittest.TestCase):
    def test_todos_os_modulos_compilam(self):
        for p in list(MOTOR.glob("*.py")) + list((RAIZ / "ferramentas").glob("*.py")) + list(EXEMPLO.glob("*.py")):
            with self.subTest(arquivo=p.name):
                py_compile.compile(str(p), doraise=True, cfile=str(Path(__import__("tempfile").gettempdir()) / f"{p.stem}.pyc"))

    def test_modulo_de_vozes_expoe_contrato(self):
        sys.path.insert(0, str(MOTOR))
        try:
            import vozes
            self.assertTrue(callable(vozes.gerar))
        finally:
            sys.path.remove(str(MOTOR))

    def test_qa_audio_falha_com_mensagem_clara_sem_modelo(self):
        spec = importlib.util.spec_from_file_location("qa_audio_t", MOTOR / "qa_audio.py")
        sys.path.insert(0, str(MOTOR))
        try:
            mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)
            if (mod.MODELO_PT / "model.bin").exists():
                self.skipTest("modelo de voz presente nesta máquina; o caso 'ausente' não se aplica")
            with self.assertRaises(SystemExit) as cm:
                mod.transcrever(RAIZ / "nao-existe.wav")
            self.assertIn("Modelo de reconhecimento de voz ausente", str(cm.exception))
        finally:
            sys.path.remove(str(MOTOR))


class ExemploGenerico(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("roteiro_exemplo", EXEMPLO / "roteiro.py")
        cls.R = importlib.util.module_from_spec(spec); spec.loader.exec_module(cls.R)

    def test_config_minima(self):
        for chave in ("pagina", "motor3d", "tela", "fps", "voz", "saida"):
            self.assertIn(chave, self.R.CONFIG)
        self.assertTrue(self.R.CONFIG["motor3d"])
        self.assertEqual(self.R.CONFIG["voz"]["motor"], "windows")        # voz offline: o teste não depende de internet

    def test_falas_bem_formadas(self):
        ids = [f["id"] for f in self.R.FALAS]
        self.assertEqual(len(ids), len(set(ids)))
        for f in self.R.FALAS:
            self.assertRegex(f["cena"], r"^[a-z0-9]+\|\d{3}\|[a-z]+$")
            self.assertTrue(f["fala"].strip())

    def test_batidas_apontam_para_cenas_existentes(self):
        cenas = {f["cena"].split("|")[0] for f in self.R.FALAS}
        for b in self.R.BATIDAS:
            self.assertIn(b[0], cenas)

    def test_pagina_e_cena_existem(self):
        self.assertTrue((EXEMPLO / "pagina.html").exists())
        self.assertIn("window.iniciar", (EXEMPLO / "cena.js").read_text(encoding="utf-8"))


class VendorThree(unittest.TestCase):
    def test_licenca_do_threejs_acompanha(self):
        lic = RAIZ / "motor" / "vendor" / "three" / "LICENSE"
        self.assertTrue(lic.exists())
        self.assertIn("MIT", lic.read_text(encoding="utf-8", errors="replace"))


if __name__ == "__main__":
    unittest.main()
