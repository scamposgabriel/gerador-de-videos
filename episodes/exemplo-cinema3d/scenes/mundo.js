// Mundo 3D contínuo do exemplo: três falas, um campo só, três câmeras. Copie este episódio para começar um novo.
// O tempo aqui é local (0 = começo do grupo) e TL.cenas[n].ini é o começo da voz da fala n.
import { cena3d } from "/engine/web/cinema3d/adaptador.js";
import { V3 } from "/engine/web/cinema3d/base.js";
import { criarHumano, criarMascote } from "/engine/web/cinema3d/atores.js";
import { criarCeu, criarNuvens } from "/engine/web/cinema3d/mundo.js";
import * as K from "/engine/web/cinema3d/campo.js";
import { dolly } from "/engine/web/cinema3d/diretor.js";

export default (ctx) => cena3d(ctx, (episodio) => {
  let terreno = () => 0;
  const E = episodio({ chao: (x, z) => terreno(x, z), nomes: { pes: ["PESSOA", "#9be15d"], mascote: ["MASCOTE", "#ffb35c"] } });
  const { cena, C, FIM, mover, atuar, som } = E;
  const ceu = criarCeu(cena, { topo: 0x5aa6e6, meio: 0xa9d6f2, horiz: 0xfbe9bd, sol: [0.35, 0.6, 0.55], forca: 2.6, hemi: 1.15 });
  const nuvens = criarNuvens(cena, 11, 31);
  const chao = K.criarChao(cena, { cor1: 0x72a93f, cor2: 0x9dbd4c, plano: 26, planoX: 50, tufos: 1800 }); terreno = chao.altura;
  const casa = K.criarCasa({ cor: 0xe9d9bb }); casa.position.set(9, 0, -14); casa.rotation.y = -0.35; cena.add(casa);

  const pessoa = criarHumano({ camisa: 0x2f7fd8, calca: 0x3a4658, cabelo: 0x2a1c12, pele: 0xd99a6c }); pessoa.nome = "pessoa"; cena.add(pessoa.raiz);
  const mascote = criarMascote({ figurino: "explorador" }); mascote.nome = "mascote"; mascote.raiz.scale.setScalar(0.9); cena.add(mascote.raiz);

  const t2 = C(2).ini, t3 = C(3).ini;
  function mundo(t) {
    nuvens(t);
    mover(pessoa, -0.95, 2.6, 0.45);
    atuar(pessoa, t, [[-9, "parado"], [t2 + 0.1, "apresenta"], [t3 + 0.1, "aponta"]], [[-9, "neutro"], [t2, "feliz"]], { quem: "pes" });
    mascote.raiz.position.set(0.7, chao.altura(0.7, 2.8), 2.8); mascote.raiz.rotation.y = 0.1;
    mascote.animar({ t, fala: E.falaDe("mascote", t), asaD: t >= t3 ? 1.3 : 0.1, arregalo: t >= t3 ? 0.3 : 0 });
  }

  const P = (id, de, ate, cam, extra = {}) => ({ id, de, ate, cam: (u, t) => { const c = cam(u, t); return { pos: c[0], alvo: c[1], fov: c[2] }; }, ...extra });
  const planos = [
    P("01 abertura", 0, t2, (u) => [dolly(u, [3.2, 2.4, 9.5], [1.6, 2.2, 8.0]), V3(0.1, 1.6, 2.7), 44], { abertura: 0.3 }),
    P("02 pessoa", t2, t3, (u) => [dolly(u, [-2.4, 2.1, 7.0], [-1.8, 2.0, 6.2]), V3(-0.95, 1.5, 2.6), 40], { abertura: 0.5, sujeitos: [{ obj: pessoa.cabeca, nome: "pessoa", rosto: true, minArea: 0.01 }] }),
    P("03 mascote", t3, FIM, (u) => [dolly(u, [1.6, 2.3, 7.8], [1.1, 2.1, 6.8]), V3(0.7, 1.1, 2.8), 38], { abertura: 0.6, sujeitos: [{ obj: mascote.raiz, nome: "mascote", minArea: 0.02 }] }),
  ];
  // y é dado na escala de 1920 de altura; na horizontal o letreiro sobe e encolhe para não cobrir os rostos
  const carimbos = [{ de: 0.2, ate: t2, html: "MUNDO 3D<br>CONTÍNUO", y: E.horizontal ? 120 : 330, tam: E.horizontal ? 70 : 100 }];

  som(0.02, "pop", { vol: 1.2 }); som(t2 - 0.08, "whoosh"); som(t3 - 0.08, "whoosh"); som(t3, "pio", { vol: 0.8 });

  return E.finalizar({
    planos, mundo, carimbos, sons: E.sons, atores: [pessoa], oclusores: [chao.mesh, pessoa.raiz, mascote.raiz],
    impactos: [[0.05, 0.05]], secoes: [[0, FIM, "comico"]], luz: () => ceu.seguir(V3(0, 0, 0)),
  });
});
