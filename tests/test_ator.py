"""ATOR (runtime v0.2): o personagem com trilhas de animação. Tudo é função de t, então dá para medir cada propriedade
num instante qualquer, em qualquer ordem. Roda o runtime de verdade no navegador (tests/fixtures/ator.html)."""
import asyncio
from pathlib import Path

import pytest

pytestmark = pytest.mark.navegador
RAIZ = Path(__file__).resolve().parents[1]
FIXTURE = RAIZ / "tests" / "fixtures" / "ator.html"

CENARIOS = """() => {
  const pai = document.getElementById("pai"), R = {};
  const a1 = ator(pai, { x: 100, y: 500 }); a1.mover(1, 1, { x: 300 });
  R.mover = [0.5, 1.5, 3].map((t) => a1.estado(t).x);
  const a2 = ator(pai, { x: 100 }); a2.mover(3, 1, { x: 50 }, easeIO, true).mover(1, 1, { x: 50 }, easeIO, true);   // fora de ordem
  R.rel = [0, 2.5, 5].map((t) => a2.estado(t).x);
  const a3 = ator(pai, { x: 300 }); a3.entrar(2, "direita", 0.5);
  R.entrar = { antes: a3.estado(1.9).op, depois: a3.estado(2.6).op, x: a3.estado(2.6).x, xAntes: a3.estado(1.9).x };
  const a4 = ator(pai, { x: 100 }); a4.sumir(1).aparecer(2, { x: 700 });
  R.troca = [0.5, 1.5, 2.5].map((t) => [a4.estado(t).op, a4.estado(t).x]);
  const a5 = ator(pai, {}); a5.virar(1).virar(2);
  R.virar = [0.5, 1.5, 2.5].map((t) => a5.estado(t).flip);
  const dif = (p, q) => Math.max(Math.abs(p.dx - q.dx), Math.abs(p.dy - q.dy), Math.abs(p.rot - q.rot), Math.abs(p.sx - q.sx), Math.abs(p.sy - q.sy));
  R.gestos = {};
  for (const nome in GESTOS) { const g = ator(pai, {}), b = ator(pai, {}), d = GESTOS[nome].dur; g.gesto(1, nome);
    const meio = Math.max(...[0.2, 0.4, 0.6, 0.8].map((q) => dif(g.estado(1 + q * d), b.estado(1 + q * d))));   // "comemora" é neutro em 50% (dois pulos)
    R.gestos[nome] = { antes: dif(g.estado(0.99), b.estado(0.99)), meio, fim: dif(g.estado(1 + d + 0.01), b.estado(1 + d + 0.01)) }; }
  const f = ator(pai, {}), fb = ator(pai, {}); f.falar("fala");
  R.fala = { naPalavra: f.estado(1.28).dy - fb.estado(1.28).dy, depois: f.estado(1.5).dy - fb.estado(1.5).dy };
  const p = ator(pai, { x: 0 }); p.passosDePombo(1, 4, 60, 0.5, 0.6);
  R.passos = []; for (let i = 0; i <= 400; i++) R.passos.push([i / 100, p.estado(i / 100).x]);
  const ts = [0.1, 2.2, 1.3, 0.7, 2.9, 1.9], foto = (t) => JSON.stringify(a1.estado(t)) + JSON.stringify(f.estado(t)) + JSON.stringify(p.estado(t));
  const seq = ts.map(foto), inv = [...ts].reverse().map(foto).reverse();
  R.determinismo = seq.every((s, i) => s === inv[i]);
  const cena = h("div", "position:absolute; inset:0", "", pai), z = ator(cena, { x: 200 });
  cena.style.visibility = "hidden"; for (const fn of A) fn(1.0);
  R.herda = getComputedStyle(z.raiz).visibility;
  const nv = nuvemPoof(pai, 300, 300, 2.0, 1);
  R.puf = [1.9, 2.2, 2.7].map((t) => { for (const fn of A) fn(t); return getComputedStyle(nv).visibility; });
  R.ancora = ator(pai, { alt: 836 }).ancora("apresentando_direita");
  return R;
}"""


def _avaliar(pagina: Path, js: str, arg=None):
    from playwright.async_api import async_playwright

    from engine.renderer.browser import abrir

    async def _r():
        async with async_playwright() as pw:
            nav, _ = await abrir(pw)
            pg = await nav.new_page()
            await pg.goto(pagina.as_uri())
            r = await pg.evaluate(js, arg)
            await nav.close()
            return r
    return asyncio.run(_r())


@pytest.fixture(scope="module")
def R():
    return _avaliar(FIXTURE, CENARIOS)


def test_mover_interpola_e_para_no_alvo(R):
    assert R["mover"] == pytest.approx([100, 200, 300])


def test_movimentos_relativos_encadeiam_mesmo_fora_de_ordem(R):
    assert R["rel"] == pytest.approx([100, 150, 200])


def test_entrar_fica_invisivel_ate_a_hora_e_chega_no_lugar(R):
    e = R["entrar"]
    assert e["antes"] == 0 and e["depois"] == 1
    assert e["x"] == pytest.approx(300) and e["xAntes"] == pytest.approx(1000)


def test_sumir_e_aparecer_sao_instantaneos(R):
    assert R["troca"] == [[1, 100], [0, 100], [1, 700]]


def test_virar_alterna_o_lado(R):
    assert R["virar"] == [1, -1, 1]


def test_todo_gesto_mexe_no_meio_e_volta_ao_neutro(R):
    for nome, g in R["gestos"].items():
        assert g["antes"] < 1e-9, nome
        assert g["meio"] > 0.01, nome
        assert g["fim"] < 1e-9, nome


def test_fala_viva_pulinho_no_inicio_da_palavra(R):
    assert R["fala"]["naPalavra"] < -1          # sobe (dy negativo) logo depois do início da palavra
    assert R["fala"]["depois"] == pytest.approx(0)


def test_passos_de_pombo_nunca_recuam_e_travam_entre_avancos(R):
    pts = R["passos"]
    assert all(b[1] >= a[1] - 1e-9 for a, b in zip(pts, pts[1:]))
    assert pts[-1][1] == pytest.approx(240)
    trava1 = {round(x, 6) for t, x in pts if 1.0 <= t < 1.3}   # 1º passo: trava 0,3 s (60% de 0,5 s)
    trava2 = {round(x, 6) for t, x in pts if 1.5 <= t < 1.8}
    assert trava1 == {0} and trava2 == {60}


def test_estado_nao_depende_da_ordem_dos_quadros(R):
    assert R["determinismo"] is True


def test_ator_herda_a_cena_escondida(R):
    # regressão: o ator gravava visibility:visible e aparecia mesmo com a cena-mãe escondida ("Zés fantasmas")
    assert R["herda"] == "hidden"


def test_nuvem_de_puf_so_aparece_na_janela_dela(R):
    assert R["puf"] == ["hidden", "visible", "hidden"]


def test_ancora_da_mao_em_pixels_da_pose(R):
    assert R["ancora"] == pytest.approx([425, 290])        # (850, 580) na pose de 1672 px de altura, ator de 836 px


# ---- os dois episódios montam com o runtime novo (v1 sem ator; v2 com ator), e o Zé-pombo obedece à ciência
MONTAR = """async (TL) => { await iniciar(TL); for (const t of [0, 5, 12, 21.5, 25.3, 30, 40, -1]) await render(t);
  const z = T.zePombo || null, rv = T.revelacao || null, out = { eventos: EVENTOS.length, zePombo: null, revelacao: null };
  if (z) { out.zePombo = []; for (let t = z.Ts - 0.5; t <= z.Te + 0.5; t += 0.005) out.zePombo.push([t, z.corpo(t), z.cabX(t)]); }
  if (rv) { out.revelacao = []; for (let t = rv.t0; t <= rv.t1; t += 0.005) { const tm = rv.relo(t), m = ciclo(tm, 0, 1); out.revelacao.push([t, tm, m.corpo, m.cab]); } }
  return out; }"""


@pytest.mark.parametrize("ep", ["EP002-pombo", "EP002-pombo-v2"])
def test_episodio_monta_e_desenha_com_o_runtime_atual(ep):
    from engine.pipeline import preparar
    pasta = RAIZ / "episodes" / ep
    _, _, _, _, TL = preparar(pasta)                          # usa as narrações em cache (não chama o serviço de voz)
    r = _avaliar(pasta / "scenes" / "pagina.html", MONTAR, TL)
    assert r["eventos"] > 10
    if ep.endswith("v2"):
        z = r["zePombo"]
        assert z, "a página v2 deve expor T.zePombo para este teste"
        assert all(b[1] >= a[1] - 1e-9 and b[2] >= a[2] - 1e-6 for a, b in zip(z, z[1:])), "corpo ou cabeça do Zé-pombo recuou"
        assert all(c - k >= 98 * 1.8 - 1 for _, k, c in z), "a cabeça ficou atrás do corpo"
        rv = r["revelacao"]
        assert all(b[1] >= a[1] - 1e-12 and b[3] >= a[3] - 1e-9 for a, b in zip(rv, rv[1:])), "relógio ou cabeça andou para trás"
