# Requisitos de hardware

Separação obrigatória: **MEDIDO** (observado nesta máquina, com comando e resultado) × **ESTIMADO** (palpite razoável, nunca testado).

## MEDIDO — máquina de referência

| Item | Valor |
|---|---|
| GPU | NVIDIA GeForce RTX 2060, 4 GB de VRAM |
| CPU | Intel Core i5-9400F (6 núcleos, 6 threads) |
| RAM | 15,9 GB |
| SO | Windows 11 Pro |
| Navegador | Microsoft Edge 158.0.4370.61 (WebGL com aceleração por GPU) |
| Python / FFmpeg | 3.12.10 / 9.1 |

| Medida | Resultado |
|---|---|
| Exemplo genérico, vertical 1080 × 1920, 30 q/s, 22,0 s (660 quadros), voz offline | **60 s no total** (comando `py motor/animar.py exemplos/exemplo-generico`), dos quais ~45 s de quadros; arquivo de 11,3 MB; QA técnico APROVADO |
| Taxa de quadros do render nessa máquina e nessa cena | ~15 quadros por segundo de render (660 quadros em ~45 s) |
| Fotos de conferência (`--fotos`) | alguns segundos por foto, incluindo subir o navegador |

Outros números (vídeo longo, 60 q/s, várias cenas pesadas) **não foram medidos neste snapshot**; o tempo cresce com resolução, quadros por segundo, amostras de
desfoque de movimento e complexidade da cena.

## ESTIMADO — não testado, tratar como hipótese

- **Mínimo**: GPU com WebGL 2 e ~4 GB de VRAM, 8 GB de RAM, CPU de 4 núcleos, 5 GB livres em disco para os temporários de um vídeo curto.
- **Recomendado**: GPU de classe RTX 2060 ou superior, 16 GB de RAM, SSD.
- Sem GPU dedicada o Edge cai para renderização por software; **não foi testado** e deve ser muito mais lento (e a determinismo/qualidade podem mudar).
- Vídeos longos: o motor grava por partes (`--parte K/N`) justamente para limitar memória e permitir retomar; isso foi **verificado** só no exemplo curto.

## Como reproduzir a medida

```powershell
py motor/animar.py exemplos/exemplo-generico
```

O motor imprime quadros gastos e tempo restante durante a gravação. Para registrar seu hardware, anote GPU, RAM, versão do Edge e o tempo total impresso.
