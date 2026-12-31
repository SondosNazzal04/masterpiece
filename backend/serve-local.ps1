param([int]$Port = 8000)
$ErrorActionPreference = 'Stop'
$php = (Get-Command php.exe -ErrorAction Stop).Source
$router = Join-Path $PSScriptRoot 'vendor/laravel/framework/src/Illuminate/Foundation/resources/server.php'
$options = @('-d', 'opcache.enable=1', '-d', 'opcache.enable_cli=1', '-d', 'opcache.validate_timestamps=1', '-d', 'opcache.revalidate_freq=0')
$loaded = & $php -r "echo extension_loaded('Zend OPcache') ? 'yes' : 'no';"
if ($loaded -ne 'yes') {
    $dll = Join-Path (Split-Path $php) 'ext/php_opcache.dll'
    if (Test-Path -LiteralPath $dll) { $options = @('-d', "zend_extension=$dll") + $options }
    else { Write-Warning 'OPcache extension was not found; using normal PHP.'; $options = @() }
}
Push-Location (Join-Path $PSScriptRoot 'public')
try { & $php @options '-S' "127.0.0.1:$Port" $router } finally { Pop-Location }
