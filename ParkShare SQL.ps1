param([switch]$Reports)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

if (-not (Test-Path '.runtime\mysql.pid')) {
    throw 'Start ParkShare first.'
}

$mysql = (Get-Command mysql -ErrorAction SilentlyContinue).Source
if (-not $mysql) {
    $mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
}
if (-not (Test-Path $mysql)) {
    throw 'MySQL client not found.'
}

$mysqlArgs = @('--defaults-extra-file=.runtime\client.cnf', 'parkshare_db')
if ($Reports) {
    Get-Content 'sql\03_reports.sql' | & $mysql @mysqlArgs
} else {
    & $mysql @mysqlArgs
}
exit $LASTEXITCODE
