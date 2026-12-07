// História fictícia num campo só: quatro falas, quatro câmeras. O mascote narra (quem: mascote) e a vaca atua.
// O tempo aqui é local (0 = começo do grupo) e E.C(n).ini é o começo da voz da fala n.
import { cena3d } from "/engine/web/cinema3d/adaptador.js";
import { V3, seg } from "/engine/web/cinema3d/base.js";
import { criarMascote } from "/engine/web/cinema3d/atores.js";
import { criarVaca } from "/engine/web/cinema3d/bichos.js";
import { criarCeu, criarNuvens } from "/engine/web/cinema3d/mundo.js";
import * as K from "/engine/web/cinema3d/campo.js";
import { dolly } from "/engine/web/cinema3d/diretor.js";

export default (ctx) => cena3d(ctx, (episodio) => {
  let terreno = () => 0;
  const E = episodio({ chao: (x, z) => terreno(x, z), nomes: { mascote: ["NARRADOR", "#ffb35c"] } });
  const { cena, C, FIM, som } = E;
  const ceu = criarCeu(cena, { topo: 0x4f9be0, meio: 0xa9d6f2, horiz: 0xfde4c0, sol: [0.4, 0.55, 0.6], forca: 2.6, hemi: 1.1 });
  const nuvens = criarNuvens(cena, 10, 7);
  const chao = K.criarChao(cena, { cor1: 0x6fa63e, cor2: 0x9bbd4a, plano: 26, planoX: 50, tufos: 1600 }); terreno = chao.altura;
  K.criarCerca(cena, -9, 9, -3.2, chao.altura);
  K.criarArvores(cena, [[-7, -9, 1.1], [-2.5, -12, 0.9], [6, -10, 1.2], [10, -6, 0.8]], chao.altura);

  const vaca = criarVaca({ cor: "#8a5a3c", listra: "#f4f1ea" }); vaca.raiz.name = "vaca"; cena.add(vaca.raiz);
  const mascote = criarMascote({ figurino: "cartola" }); mascote.nome = "mascote"; cena.add(mascote.raiz);

  const t2 = C(2).ini, t3 = C(3).ini, t4 = C(4).ini;
  function mundo(t) {
    nuvens(t);
    vaca.raiz.position.set(-0.55, chao.altura(-0.55, 0), 0);
    vaca.raiz.rotation.y = -Math.PI / 2 + 0.55;                      // o rosto da vaca olha para +x do corpo
    vaca.pintar(seg(t, t3 + 0.2, t4 - 0.2));
    vaca.animar(t, { cabY: t >= t2 && t < t3 ? Math.sin((t - t2) * 3) * 0.25 : 0, susto: t >= t4 ? 0.35 : 0 });
    const mx = t >= t2 && t < t4 ? 7 : 1.15;                        // nos closes da vaca o narrador sai da frente (troca no corte)
    mascote.raiz.position.set(mx, chao.altura(mx, 2.4), 2.4); mascote.raiz.rotation.y = -0.2;
    mascote.animar({ t, fala: E.falaDe("mascote", t), asaE: t >= t4 ? 1.4 : 0.1, asaD: t >= t4 ? 1.4 : 0.1 });
  }

  const P = (id, de, ate, cam, extra = {}) => ({ id, de, ate, cam: (u, t) => { const c = cam(u, t); return { pos: c[0], alvo: c[1], fov: c[2] }; }, ...extra });
  const corpo = { obj: vaca.raiz, nome: "vaca", minArea: 0.05 };
  const planos = [
    P("01 sonho", 0, t2, (u) => [dolly(u, [2.4, 3.0, 12.5], [1.4, 2.7, 11.0]), V3(0.2, 1.3, 0.8), 42], { abertura: 0.3, sujeitos: [corpo] }),
    P("02 plano", t2, t3, (u) => [dolly(u, [2.6, 2.6, 7.4], [2.0, 2.5, 6.6]), V3(0.25, 1.9, 0.5), 36], { abertura: 0.5, sujeitos: [{ obj: vaca.cabeca, nome: "cabeca", rosto: true, minArea: 0.01 }] }),
    P("03 tinta", t3, t4, (u) => [dolly(u, [-6.8, 3.3, 11.4], [-5.0, 3.1, 11.8]), V3(-0.2, 1.2, 0), 38], { abertura: 0.4, sujeitos: [corpo] }),
    P("04 fama", t4, FIM, (u) => [dolly(u, [0.6, 2.6, 11.0], [1.2, 2.8, 12.2]), V3(0.2, 1.3, 0.8), 42], { abertura: 0.3, sujeitos: [corpo, { obj: mascote.raiz, nome: "mascote", minArea: 0.01 }] }),
  ];
  const carimbos = [{ de: t4 + 0.9, ate: FIM, html: "ZEBRA?", y: E.horizontal ? 130 : 360, tam: E.horizontal ? 90 : 130 }];

  som(0.02, "pop", { vol: 1.1 }); som(t2 - 0.08, "whoosh"); som(t3 - 0.08, "whoosh"); som(t3 + 0.2, "risco"); som(t4 - 0.08, "whoosh"); som(t4 + 0.9, "womp");

  return E.finalizar({
    planos, mundo, carimbos, sons: E.sons, oclusores: [chao.mesh, vaca.raiz, mascote.raiz],
    impactos: [[t4 + 0.9, 0.25]], secoes: [[0, t3, "comico"], [t3, t4, "suspense"], [t4, FIM, "comico"]], luz: () => ceu.seguir(V3(0, 0, 0)),
  });
});
