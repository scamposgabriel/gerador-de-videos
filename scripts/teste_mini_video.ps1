$ErrorActionPreference = "Stop"
python -m engine verificar-ambiente
if ($LASTEXITCODE -ne 0) { throw "Verifique o ambiente" }
python -m engine poc
if ($LASTEXITCODE -ne 0) { throw "POC reprovada" }
python -m engine episodio episodes/teste-mini-video
if ($LASTEXITCODE -ne 0) { throw "Vídeo reprovado" }
Write-Host "Resultado em episodes/teste-mini-video/output/"
