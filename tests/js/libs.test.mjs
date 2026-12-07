import test from "node:test";
import assert from "node:assert/strict";
import { ease, rng, track, norm, window01 } from "../../engine/web/lib/anim.js";
import { wordTime, captionBlocks, mouthFromVisemes, mouthFromAmplitude, mouthAt, blinkAt, VISEMES } from "../../engine/web/lib/speech.js";
import { frame, project, screenRect, inside, spherePoints } from "../../engine/web/lib/framing.js";
import { director, framingReport } from "../../engine/web/three/camera.js";
import { mouthPath, GESTURES } from "../../engine/web/characters/puppet2d.js";

test("curvas começam em 0 e terminam em 1", () => {
  for (const [nome, f] of Object.entries(ease)) {
    assert.ok(Math.abs(f(0)) < 1e-9, nome);
    assert.ok(Math.abs(f(1) - 1) < 1e-9, nome);
  }
  assert.equal(window01(5, 0, 2), 0);
});

test("aleatório com semente é reproduzível", () => {
  const a = rng(7), b = rng(7), c = rng(8);
  const x = [a(), a(), a()];
  assert.deepEqual(x, [b(), b(), b()]);
  assert.notDeepEqual(x, [c(), c(), c()]);
});

test("trilha segura as pontas e interpola", () => {
  const k = [{ t: 1, v: [0, 10] }, { t: 3, v: [10, 20], e: "linear" }];
  assert.deepEqual(track(k, 0), [0, 10]);
  assert.deepEqual(track(k, 2), [5, 15]);
  assert.deepEqual(track(k, 9), [10, 20]);
});

const cena = {
  voz_ini: 1, fim: 6, fala: "Olhe, só para a cruz!", ampFps: 10, amp: [0, 1, 0.5],
  palavras: [{ t: 0, d: 0.3, w: "Olhe" }, { t: 0.5, d: 0.2, w: "só" }, { t: 0.8, d: 0.2, w: "para" }, { t: 1.0, d: 0.1, w: "a" }, { t: 1.2, d: 0.4, w: "cruz" }],
};

test("gatilho por palavra ignora acento e pontuação", () => {
  assert.equal(wordTime(cena, "so"), 1.5);
  assert.equal(wordTime(cena, "CRUZ"), 2.2);
  assert.equal(wordTime(cena, "nada"), null);
  assert.equal(norm("Você!"), "voce");
});

test("legenda respeita pontuação e limite de palavras", () => {
  const b = captionBlocks(cena, { maxChars: 12, maxWords: 2 });
  assert.equal(b[0].words.length, 1);                    // a vírgula quebra o bloco
  assert.ok(b.every((x) => x.words.length <= 2 && x.fim <= cena.fim && x.ini < x.fim));
  assert.equal(b.flatMap((x) => x.words).length, 5);
});

test("boca por visemas, com mistura, e amplitude só como reserva", () => {
  const trilha = [[0, "X", 1], [1, "A", 1], [2, "P", 1]];
  assert.equal(mouthFromVisemes(trilha, 0.5).open, 0);
  assert.equal(mouthFromVisemes(trilha, 1.5).open, 1);
  const meio = mouthFromVisemes(trilha, 1 - 0.0275).open;
  assert.ok(meio > 0.3 && meio < 0.7);
  assert.equal(mouthFromVisemes(trilha, 2.5).open, VISEMES.P.open);
  assert.equal(mouthFromAmplitude([0, 1], 10, 0, 0.1).open, 1);
  assert.equal(mouthAt({ ...cena, visemas: [] }, 1.1).code, "amp");
  assert.equal(mouthAt({ ...cena, visemas: trilha }, 1.5).code, "A");
});

test("piscada é função só de t", () => {
  const amostras = Array.from({ length: 600 }, (_, i) => blinkAt(i / 60));
  assert.ok(Math.max(...amostras) > 0.9 && Math.min(...amostras) === 0);
  assert.deepEqual(amostras.slice().reverse(), Array.from({ length: 600 }, (_, i) => blinkAt((599 - i) / 60)));
});

const cubo = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => [x, y, z])));

test("enquadramento cabe na área segura em vertical e horizontal", () => {
  for (const [W, H, safe] of [[1080, 1920, { x: 150, y: 400, w: 780, h: 860 }], [1920, 1080, { x: 260, y: 185, w: 1400, h: 655 }]]) {
    for (const [az, el] of [[0, 0], [35, 20], [180, 85]]) {
      const cam = frame(cubo, { az, el, W, H, safe, fill: 0.95 });
      assert.ok(inside(screenRect(cubo, cam, W, H), safe), `${W}x${H} az=${az} el=${el}`);
      const c = project([0, 0, 0], cam, W, H);
      assert.ok(Math.abs(c.x - (safe.x + safe.w / 2)) < safe.w * 0.1);
    }
  }
});

test("diretor de câmera: contínuo, determinístico e o relatório acusa objeto fora", () => {
  const W = 1080, H = 1920, safe = { x: 50, y: 300, w: 980, h: 1000 };
  const pontos = spherePoints([0, 0, 0], 1);
  const cam = director([{ t: 0, points: pontos, az: 0, el: 0 }, { t: 2, points: pontos, az: 90, el: 40, shot: "close" }], { W, H, safe });
  for (let t = 0; t < 2; t += 1 / 60) {
    const a = cam(t).pos, b = cam(t + 1 / 60).pos;
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.5, `salto em t=${t}`);
  }
  assert.deepEqual(cam(1.3), cam(1.3));
  assert.ok(framingReport("esfera", pontos, cam(0), { W, H, safe }).ok);
  assert.ok(!framingReport("longe", [[40, 0, 0]], cam(0), { W, H, safe }).ok);
});

test("formas de boca e gestos 2D voltam ao neutro", () => {
  assert.ok(mouthPath(VISEMES.A, 100).h > mouthPath(VISEMES.I, 100).h);
  assert.ok(mouthPath(VISEMES.U, 100).w < mouthPath(VISEMES.E, 100).w);
  for (const [nome, g] of Object.entries(GESTURES)) {
    const fim = g.f(1);
    for (const k of ["dx", "dy", "rot"]) assert.ok(Math.abs(fim[k] || 0) < 1e-6, `${nome}.${k}`);
  }
});
