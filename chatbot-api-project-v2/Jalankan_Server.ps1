$ErrorActionPreference = 'Stop'

$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $projectRoot

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js belum terpasang atau tidak ada di PATH.'
}

Write-Output 'Menjalankan server RuangAPI di http://localhost:3000.'
Write-Output 'Konfigurasi AI opsional dibaca dari file .env.'
& node (Join-Path $projectRoot 'server.mjs')
exit $LASTEXITCODE
