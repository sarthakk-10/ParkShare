param([int]$Port = 5010)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PARKSHARE_PORT = $Port

if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw 'Python 3.11 or newer is required.'
}

python manage.py start
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output "Open http://127.0.0.1:$Port in your browser."
