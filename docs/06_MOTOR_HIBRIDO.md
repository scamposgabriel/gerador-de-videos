# Motor híbrido — base experimental

Implementação independente inspirada na documentação do Kiniss; não é um port do código original. 2D continua padrão. Instale Node.js e execute npm install na raiz (Three.js fixado em 0.180.0, licença MIT); não versione node_modules. Python e FFmpeg continuam necessários.

No storyboard, configure producao: {motor: hibrido, fps: 60}. Também aceita 3d ou 2d. O modo WebGL usa uma origem virtual local, bloqueia requisições externas e carrega módulos via /engine/, /node_modules/, /brand/ e /episode/ (diretório scenes). Assets devem estar em uma dessas raízes. Não use file:// para recursos do modo híbrido. O perfil usa SwiftShader por padrão para compatibilidade; GPU real é opcional via navegador_args e requer teste. Não há garantia de igualdade de pixels entre máquinas.

A página define window.iniciar(TL) e window.render(t), como antes. Para 3D importe stage3d.js. Há palco, luz, sombra, câmera interpolada, ator procedural articulado e envelope RMS de fala. Composição híbrida usa DOM sobre canvas; a página controla visibilidade por tempo. Não há skinning, física, pós-processamento avançado ou reconhecimento de fala implementados nesta etapa.

Teste sem TTS: npm install; python -m pytest tests/test_hybrid.py. Demo em engine/renderer/demo3d.html, usada pelo teste de navegador. O teste verifica mudança de modo e repetição do quadro no mesmo navegador; não certifica vídeo completo. As skills devem registrar o modo e as limitações, revisar fotos e QA, e nunca prometer uma função que não foi testada. Vídeo longo em segmentos existentes não equivale a retomada persistente. Aprovação humana continua obrigatória.
