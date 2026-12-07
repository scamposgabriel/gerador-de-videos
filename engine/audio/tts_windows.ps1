# Gera um WAV por fala com as vozes que ja vem no Windows (Windows.Media.SpeechSynthesis). Nada vai para a internet.
# Entrada: arquivo JSON UTF-8 [{id, texto}]; saida: <Pasta>\<id>.wav
param([string]$Entrada, [string]$Pasta, [string]$Voz = '', [string]$Idioma = 'pt-BR', [string]$Taxa = '1.0')
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
function Wait-Operacao($op, [Type]$tipo) { $t = $asTask.MakeGenericMethod($tipo).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$v = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.Language -like "$Idioma*" -and $_.DisplayName -like "*$Voz*" } | Select-Object -First 1
if (-not $v) { throw "voz do Windows nao encontrada: nome '$Voz', idioma '$Idioma'" }
$s.Voice = $v
$s.Options.SpeakingRate = [double]::Parse($Taxa, [System.Globalization.CultureInfo]::InvariantCulture)
New-Item -ItemType Directory -Force $Pasta | Out-Null
$itens = Get-Content -Raw -Encoding UTF8 $Entrada | ConvertFrom-Json
foreach ($it in $itens) {
  $stream = Wait-Operacao ($s.SynthesizeTextToStreamAsync($it.texto)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
  $tam = [uint32]$stream.Size
  $leitor = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
  $null = Wait-Operacao ($leitor.LoadAsync($tam)) ([uint32])
  $bytes = New-Object byte[] $tam
  $leitor.ReadBytes($bytes)
  [System.IO.File]::WriteAllBytes((Join-Path $Pasta ($it.id + '.wav')), $bytes)
  $leitor.Dispose(); $stream.Dispose()
}
"ok: $($itens.Count) falas com a voz $($v.DisplayName)"
