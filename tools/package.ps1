#requires -Version 7.0
param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot)
$folder = Join-Path $env:LOCALAPPDATA Simple-QR-Scanner
$file = Join-Path $folder signing-key.dpapi
$scope = [Security.Cryptography.DataProtectionScope]::CurrentUser
if ($Initialize) {
    if ((Test-Path $file) -or (Test-Path updates.xml)) { throw 'Refusing to replace the signing key.' }
    [IO.Directory]::CreateDirectory($folder) | Out-Null
    $rsa = [Security.Cryptography.RSA]::Create(3072)
    try {
        $wrapped = [Security.Cryptography.ProtectedData]::Protect($rsa.ExportPkcs8PrivateKey(), $null, $scope)
        [IO.File]::WriteAllBytes($file, $wrapped)
    } finally { $rsa.Dispose() }
}
$key = [Security.Cryptography.ProtectedData]::Unprotect([IO.File]::ReadAllBytes($file), $null, $scope)
try {
    [Convert]::ToBase64String($key) | python tools/package.py
    if ($LASTEXITCODE) { throw 'Packaging failed.' }
} finally { [Array]::Clear($key, 0, $key.Length) }
