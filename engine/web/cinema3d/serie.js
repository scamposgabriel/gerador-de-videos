// Série: tudo o que todo episódio repete. O episódio só descreve mundo, atuação, planos e sons.
// Roda dentro do compositor: o palco (canvas, tamanho, lugar da legenda) vem do adaptador.js; nada é lido da janela
// nem gravado em window. A marca do canal e a legenda são do compositor; aqui há um selo opcional (o.selo).
import { THREE, V3, lerp, pulso, criarPipeline } from "./base.js";
import { poseFluida, naTrilha } from "./atores.js";
import { criarDiretor, criarHud, validar, assentar, retanguloJusto } from "./diretor.js";

export function episodio(TL, o = {}, palco) {
  const larg = palco.W, alt = palco.H, horizontal = larg > alt;
  const formato = { larg, alt, nativo: true };
  const P = criarPipeline(palco.canvas, larg, alt);
  const cena = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, larg / alt, 0.1, 900);
  P.vestir(cena, o.reflexo ?? 0.22);
  const chao = o.chao ?? (() => 0);
  const FIM = TL.total;

  // ---------------- tempos presos à narração
  const C = (n) => TL.cenas[n - 1];
  const limpa = (s) => s.toLowerCase().normalize("NFC").replace(/[^\p{L}\p{N}']/gu, "");
  const W = (n, palavra, vez = 1) => { let k = 0; for (const w of C(n).palavras) if (limpa(w.w) === limpa(palavra) && ++k === vez) return C(n).ini + w.t;
    console.warn("palavra não achada", n, palavra); return C(n).ini; };

  // ---------------- voz -> boca e gestos
  const quemDe = (c) => c.cena.split("|")[2];
  const amostra = (quem, t, campo) => { for (const c of TL.cenas) { if (quemDe(c) !== quem || t < c.ini || t >= c.ini + c.dur || !c[campo]) continue;
      const i = (t - c.ini) * c.ampFps, a = Math.floor(i); return lerp(c[campo][a] ?? 0, c[campo][a + 1] ?? c[campo][a] ?? 0, i - a); } return 0; };
  const falaDe = (quem, t) => amostra(quem, t, "amp");
  const enfases = new Map();
  const enfasesDe = (quem) => { if (!enfases.has(quem)) enfases.set(quem, TL.cenas.filter((c) => quemDe(c) === quem).flatMap((c) => c.palavras.filter((w) => w.w.length > 3).map((w) => c.ini + w.t))); return enfases.get(quem); };

  // ---------------- atuação
  const mover = (h, x, z, ry) => { h.raiz.position.set(x, chao(x, z), z); if (ry != null) h.raiz.rotation.y = ry; };
  const virar = (h, x, z) => { h.raiz.rotation.y = Math.atan2(x - h.raiz.position.x, z - h.raiz.position.z); };
  function atuar(h, t, trilhaPose, trilhaExpr, extra = {}) {
    const e = naTrilha(trilhaExpr, t, 0.18);
    const ultima = trilhaPose.reduce((m, [x]) => (t >= x ? x : m), -9);
    const fala = extra.quem ? falaDe(extra.quem, t) : 0;
    h.animar({ t, pose: poseFluida(trilhaPose, t, 0.32), expr: e, impulso: ultima > 0 ? pulso(t, ultima + 0.05, 0.26) * 0.45 : 0,
      fala, redondo: extra.quem ? amostra(extra.quem, t, "redondo") : 0.4, enfases: extra.quem ? enfasesDe(extra.quem) : null, ...extra });
    assentar(h, chao);
    if (extra.correr != null) h.raiz.position.y += Math.abs(Math.cos((extra.correr / (extra.passada ?? 1.35)) * Math.PI * 2)) * 0.1;
    if (extra.alto) h.raiz.position.y += extra.alto;
  }

  // ---------------- fechamento: diretor, texto, validação, sons e relatório
  function finalizar(def) {
    const { planos, mundo, impactos = [], sons = [], secoes, carimbos = [], atores = [], oclusores = [], claroes = [], visual = () => ({}), luz } = def;
    const D = criarDiretor({ cena, camera, planos, chao, formato });
    const H = criarHud(palco.raiz, formato, { legenda: palco.legenda });
    for (const c of carimbos) H.carimbo(c);
    // selo opcional (ex.: um jogo recorrente do canal): só aparece se o episódio passar o.selo = { de, ate, html }
    const selo = o.selo ?? null;                           // os primeiros 3 s devem ficar livres para o gancho
    if (selo) H.carimbo({ de: selo.de, ate: selo.ate, html: selo.html ?? "", y: horizontal ? 60 : 1560, x: horizontal ? 83 : 50, tam: 46, fundo: "#17214a", giro: 0 });
    const posicionar = (t) => { mundo(t); const q = D.enquadrar(t, impactos); if (luz) luz(q.p, camera); return q; };
    const atualizar = (t) => {
      const q = posicionar(t), p = q.p;
      H.atualizar(t, TL, o.nomes);
      const clarao = impactos.reduce((m, [ti, f]) => { const d = t - ti; return d >= 0 && d < 0.25 && f >= 0.4 ? Math.max(m, 0.7 * Math.exp(-d * 18)) : m; }, 0);
      return { de: p.de, ate: p.ate, foco: q.foco, abertura: p.abertura ?? 0.22, amostras: p.amostras ?? 1, obturador: p.obturador ?? 1 / 90, clarao,
        aberracao: 0.05 + q.treme * 0.6, bloom: 0.2, exposicao: 1.02, vinheta: p.vinheta ?? 0.26, aoRaio: p.aoRaio ?? 0.45, ...(o.cor ?? {}), ...visual(t, p) };
    };
    const relatorio = validar({ diretor: D, cena, camera, chao, atores, oclusores, hud: H, atualizar: (t) => posicionar(t) });
    const ev = sons.slice();
    if (secoes) ev.push({ t: 0, som: "__musica", secoes });
    const luzes = []; cena.traverse((x) => { if (x.isLight) luzes.push(x.type); });
    const plano = { duracao: FIM, planos: planos.map((p) => ({ id: p.id, de: p.de, ate: p.ate })), impactos: impactos.filter((i) => i[1] >= 0.2).map((i) => i[0]),
      claroes: [...claroes, ...impactos.filter((i) => i[1] >= 0.4).map(([ti]) => [ti - 0.02, ti + 0.3])], validacao: relatorio,
      luzes, atores: atores.map((a) => a.nome || a.tipo) };

    // retângulos (px) dos sujeitos do plano atual, para o QA de enquadramento do compositor
    const subjects = (t) => {
      const p = D.planoEm(t), out = [];
      for (const s of p.sujeitos ?? []) {
        if (s.desde != null && t < s.desde) continue;
        let visivel = true; for (let x = s.obj; x; x = x.parent) if (!x.visible) visivel = false;
        const r = visivel ? retanguloJusto(s.obj, camera) : null;
        if (!r) continue;
        out.push({ name: s.nome, rect: { x0: r.x0 * larg, y0: r.y0 * alt, x1: r.x1 * larg, y1: r.y1 * alt }, behind: r.atras,
          bleed: s.rosto ? 0 : 1 - (s.minDentro ?? 0.8), critico: !!s.rosto });
      }
      return out;
    };
    return { sons: ev, plano, subjects, render: (t) => { P.desenhar(cena, camera, t, atualizar); } };
  }

  const sons = [];
  const som = (t, s, extra = {}) => sons.push({ t: +t.toFixed(3), som: s, ...extra });

  return { P, cena, camera, formato, horizontal, C, W, FIM, falaDe, enfasesDe, mover, virar, atuar, finalizar, som, sons, chao };
}
