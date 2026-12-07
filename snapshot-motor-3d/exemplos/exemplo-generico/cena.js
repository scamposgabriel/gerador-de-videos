// Episódio de exemplo (genérico): campo, uma pessoa e o mascote. Copie esta pasta para criar um vídeo novo.
import { THREE, V3, clamp, lerp, seg, suave } from "/motor/motor3d/base.js";
import { criarHumano, criarMascote } from "/motor/motor3d/atores.js";
import { criarCeu, criarNuvens } from "/motor/motor3d/mundo.js";
import * as K from "/motor/motor3d/campo.js";
import { dolly } from "/motor/motor3d/diretor.js";
import { episodio } from "/motor/motor3d/serie.js";

window.iniciar = async (TL) => {
  let terreno = () => 0;
  const E = episodio(TL, { chao: (x, z) => terreno(x, z), marca: "SEU CANAL", nomes: { pes: ["PESSOA", "#9be15d"], mascote: ["MASCOTE", "#ffb35c"] } });
  const { cena, C, FIM, mover, atuar, som } = E;
  const ceu = criarCeu(cena, { topo: 0x5aa6e6, meio: 0xa9d6f2, horiz: 0xfbe9bd, sol: [0.35, 0.6, 0.55], forca: 2.6, hemi: 1.15 });
  const nuvens = criarNuvens(cena, 11, 31);
  const chao = K.criarChao(cena, { cor1: 0x72a93f, cor2: 0x9dbd4c, plano: 26, planoX: 50, tufos: 1800 }); terreno = chao.altura;
  const casa = K.criarCasa({ cor: 0xe9d9bb }); casa.position.set(9, 0, -14); casa.rotation.y = -0.35; cena.add(casa);

  const pessoa = criarHumano({ camisa: 0x2f7fd8, calca: 0x3a4658, cabelo: 0x2a1c12, pele: 0xd99a6c }); pessoa.nome = "pessoa"; cena.add(pessoa.raiz);
  const mascote = criarMascote({ figurino: "explorador" }); mascote.nome = "mascote"; mascote.raiz.scale.setScalar(0.9); cena.add(mascote.raiz);
  const atores = [pessoa];

  const t2 = C(2).ini, t3 = C(3).ini, t4 = C(4).ini;
  function mundo(t) {
    nuvens(t);
    mover(pessoa, -0.95, 2.6, 0.45);
    atuar(pessoa, t, [[-9, "parado"], [t2 + 0.1, "apresenta"], [t3 + 0.1, "aponta"]], [[-9, "neutro"], [t2, "feliz"]], { quem: "pes" });
    mascote.raiz.position.set(0.7, chao.altura(0.7, 2.8), 2.8); mascote.raiz.rotation.y = 0.1;
    mascote.animar({ t, fala: E.falaDe("mascote", t), asaD: t >= t4 ? 1.3 : 0.1, arregalo: t >= t4 ? 0.3 : 0 });
  }

  const P = (id, de, ate, cam, extra = {}) => ({ id, de, ate, cam: (u, t) => { const c = cam(u, t); return { pos: c[0], alvo: c[1], fov: c[2], rolar: c[3] ?? 0 }; }, ...extra });
  const planos = [
    P("01 abertura", 0, t2, (u) => [dolly(u, [3.2, 2.4, 9.5], [1.6, 2.2, 8.0]), V3(0.1, 1.6, 2.7), 44], { abertura: 0.3, sujeitos: [] }),
    P("02 pessoa", t2, t3, (u) => [dolly(u, [-2.4, 2.1, 7.0], [-1.8, 2.0, 6.2]), V3(-0.95, 1.8, 2.6), 40], { abertura: 0.5, sujeitos: [{ obj: pessoa.cabeca, nome: "pessoa", rosto: true, minArea: 0.01 }] }),
    P("03 os dois", t3, t4, (u) => [dolly(u, [0.2, 4.5, 11.5], [0.2, 3.4, 10.0]), V3(0.1, 1.5, 2.7), 46], { abertura: 0.15, sujeitos: [] }),
    P("04 mascote", t4, FIM, (u) => [dolly(u, [1.6, 2.3, 7.2], [1.1, 2.1, 6.2]), V3(0.7, 1.45, 2.8), 38], { abertura: 0.6, sujeitos: [{ obj: mascote.raiz, nome: "mascote", minArea: 0.02 }] }),
  ];
  const impactos = [[0.05, 0.05]];
  const carimbos = [{ de: 0.2, ate: t2, html: "EXEMPLO<br>GENÉRICO", y: 230, tam: 110 }];

  som(0.02, "pop", { vol: 1.2 }); som(t2 - 0.08, "whoosh"); som(t3 - 0.08, "whoosh"); som(t3, "plim", { nota: 76, vol: 0.8 }); som(t4 - 0.08, "whoosh"); som(t4, "pop");

  return E.finalizar({
    planos, mundo, impactos, atores, oclusores: [chao.mesh, pessoa.raiz, mascote.raiz], carimbos, sons: E.sons,
    secoes: [[0, t3, "comico"], [t3, FIM, "comico"]],
    luz: () => ceu.seguir(V3(0, 0, 0)),
  });
};
