param([int]$Port = 5010)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PARKSHARE_PORT = $Port
python manage.py stop
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
