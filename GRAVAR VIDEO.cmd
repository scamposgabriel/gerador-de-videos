@echo off
rem Grava um tutorial web legado (Windows + Edge) em videos\<pasta>.
rem Para vídeos animados 2D: python -m engine episodio episodes\<pasta>
cd /d "%~dp0"
set PASTA=%1
if "%PASTA%"=="" (
  echo Projetos de tutorial disponiveis:
  dir /b videos
  set /p PASTA=Nome da pasta do tutorial:
)
py motor\gravar.py "videos\%PASTA%" %2 %3
echo.
pause
