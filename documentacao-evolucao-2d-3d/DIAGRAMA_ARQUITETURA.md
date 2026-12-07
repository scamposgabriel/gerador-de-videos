# Diagramas da arquitetura

Os diagramas usam Mermaid (renderiza no GitHub, VS Code e na maioria dos visualizadores de Markdown) e, onde ajuda, uma versão em texto puro. Todos representam **o que existe no código** (referências ao lado). Detalhes em `ARQUITETURA_ATUAL.md`.

## 1. Fluxo de produção de ponta a ponta

```mermaid
flowchart TD
    A[Pesquisa e roteiro<br/>skills pesquisa-viral e roteirista] --> B[roteiro.py<br/>CONFIG + FALAS / LINHAS / BATIDAS / CAPITULOS]
    B --> C[vozes.py<br/>Edge TTS · ElevenLabs · Windows]
    C --> D[WAV por fala + palavras.json<br/>tempo de cada palavra]
    D --> E[animar.py: linha_do_tempo<br/>intro → fala → folga → ... → fim]
    E --> F{CONFIG motor3d?}
    F -- não --> G2[pagina.html 2D<br/>HTML / CSS / SVG]
    F -- sim --> G3[cena.js 3D<br/>Three.js + motor3d]
    E -->|3D: volume e formato da voz| H[amp / redondo / ampFps<br/>animar.py:121-139]
    H --> G3
    G2 --> I[Edge via Playwright<br/>iniciar TL → render t → screenshot]
    G3 --> I
    I --> J[ffmpeg image2pipe → libx264<br/>so_imagem.mp4 ou partes]
    G2 -. eventos de som .-> K
    G3 -. eventos de som .-> K
    D --> K[trilha.py / sons_cine.py<br/>efeitos + trilha sintetizados]
    K --> L[mixar / mixar_cinema<br/>sidechain + loudnorm -14 LUFS]
    J --> M[MP4 final]
    L --> M
    M --> N[qa.py · qa3d.py · qa_audio.py · retencao.py]
    N --> O[Relatórios: aprovacao.json · audio.json · controle_de_qualidade.json]
```

Referências: roteiro `animar.py:27-33`; vozes `vozes.py`; linha do tempo `animar.py:42-60`; desenho `animar.py:142-199`; mixagem `animar.py:207-249`; QA `qa3d.py`, `qa_audio.py`.

## 2. O que muda entre 2D e 3D (mesmo funil, página diferente)

```mermaid
flowchart LR
    subgraph COMUM[Comum aos dois modos]
        R[roteiro.py] --> V[vozes.py] --> TL[linha do tempo TL]
        TL --> PW[Playwright + Edge]
        PW --> FF[ffmpeg libx264]
        FF --> MIX[mixagem + loudnorm]
        MIX --> QA[qa.py]
    end
    subgraph D2[Modo 2D · original]
        P2[pagina.html SVG/CSS<br/>file://] --> PW
    end
    subgraph D3[Modo 3D · acrescentado em 5/12/2026]
        P3[pagina.html + cena.js<br/>http://motor.local/] --> PW
        M3[motor3d/*.js<br/>Three.js 0.187.0] --> P3
        GPU[GPU / WebGL] --- PW
        QA3[qa3d.py · qa_audio.py · retencao.py] --- QA
        SC[sons_cine.py] --- MIX
    end
```

No 2D o Edge abre `pagina.html` por `file://` (`animar.py:156`). No 3D ele abre `http://motor.local/video/<pagina>` servido do disco por `ctx.route` (`animar.py:152-153`).

## 3. Pipeline de imagem do 3D, por quadro

```mermaid
flowchart LR
    T[t da linha do tempo] --> U[atualizar t<br/>mundo · atores · câmera do plano]
    U --> S1[subquadro 1..n<br/>MSAA 4x, sombras PCF]
    S1 --> ACC[acumulação<br/>desfoque de movimento]
    ACC --> AO[oclusão de ambiente]
    AO --> DOF[profundidade de campo]
    DOF --> BL[bloom]
    BL --> FIN[passe final<br/>ACES · cor · vinheta · aberração · grão · letterbox]
    FIN --> PNG[screenshot JPEG 95 → ffmpeg]
```

Fonte: `base.js:73-182` (`desenhar`, `criarPipeline`). O desfoque nunca atravessa um corte: as amostras são presas ao intervalo do plano (`base.js:172`).

## 4. Dentro de um episódio 3D

```mermaid
flowchart TD
    CJ[cena.js do episódio] --> EP[episodio TL opts<br/>serie.js]
    EP --> PIPE[criarPipeline<br/>base.js]
    EP --> DIR[criarDiretor<br/>diretor.js]
    EP --> HUD[criarHud: legenda, carimbos, selo<br/>diretor.js]
    CJ --> MUN[mundo: ceu, chao, cidade, campo, bichos<br/>mundo.js · campo.js · cidade.js · bichos.js]
    CJ --> ATO[atores: criarHumano · criarMascote<br/>atores.js]
    CJ --> EFE[efeitos: explosão, fumaça, destroços<br/>efeitos.js]
    CJ --> ESP[módulos do episódio<br/>ex.: longo3d-B/enchente.js]
    CJ --> FIN[E.finalizar planos, mundo, impactos, sons ...]
    FIN --> VAL[validar<br/>enquadramento · pés · legenda · teleporte]
    FIN --> PLN[window.__plano → plano_render.json]
    FIN --> RND[window.render t]
    FIN --> EVT[eventos de som → eventos_som.json]
```

## 5. Vídeo longo em partes

```mermaid
sequenceDiagram
    participant U as Operador
    participant A as animar.py
    participant E as Edge/WebGL
    participant F as ffmpeg
    U->>A: --parte 1/9
    A->>E: render(t) dos quadros da faixa 1
    E->>F: JPEG por quadro
    F-->>A: parte_01.mp4
    Note over U,A: repete para as partes 2..9 (qualquer ordem; render(t) só depende de t)
    U->>A: --montar 9
    A->>F: concat -c copy → so_imagem.mp4
    A->>F: mixar_cinema (voz + música + efeitos, loudnorm)
    F-->>A: MP4 final
    A->>A: qa.py (básico)
    U->>A: qa3d.py (nota, aprovação, áudio)
```

Referências: `animar.py:283-293`. Uma parte de ~54 s (3245 quadros a 60 q/s) levou cerca de 5 a 6 min nesta máquina.

## 6. Camadas de controle de qualidade

```
 ANTES DE GRAVAR            DEPOIS DE GRAVAR
 ───────────────            ──────────────────────────────────────────────
 validar() (diretor.js)  →  qa.py  (arquivo, FPS, congelamento, tela preta, volume)
 retencao.py (roteiro)   →  qa3d.py (22 itens, nota 0-100, obrigatórios)
                         →  qa_audio.py (reconhecedor de voz; voz × fundo em dB)
                         →  conferência humana (voz, graça, emoção)  ← não automatizável
```

## 7. Mapa do que é original e do que foi acrescentado

```
motor/
├── animar.py          ← existe desde 20/11, MODIFICADO (a versão de 20/11 não foi preservada; +133 −13 linhas entre o snapshot de 5/12 e hoje)
├── vozes.py           ← existe desde 20/11, ajustado (versão de 20/11 não preservada; 1 linha mudou desde o snapshot de 5/12)
├── trilha.py          ← original, intacto
├── qa.py              ← original, intacto
├── gravar.py          ← original, intacto (tutorial)
├── camada.js          ← original, intacto (tutorial)
├── tts_windows.ps1    ← original, intacto
├── sons_cine.py       ← NOVO
├── qa3d.py            ← NOVO
├── qa_audio.py        ← NOVO
├── retencao.py        ← NOVO
├── motor3d/           ← NOVO (9 módulos)
└── vendor/            ← NOVO (three 0.187.0 · whisper-small.en)
```
