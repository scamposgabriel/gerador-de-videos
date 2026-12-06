#!/usr/bin/env bash
set -euo pipefail
python -m engine verificar-ambiente
python -m engine poc
python -m engine episodio episodes/teste-mini-video
echo "Resultado em episodes/teste-mini-video/output/"
