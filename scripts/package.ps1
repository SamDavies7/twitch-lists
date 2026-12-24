$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
$extDir = Join-Path $repoRoot "extension"
$distDir = Join-Path $repoRoot "dist"
$xpiPath = Join-Path $distDir "twitch-lists.xpi"

if (-not (Test-Path $distDir)) {
  New-Item -ItemType Directory -Path $distDir | Out-Null
}

if (Test-Path $xpiPath) {
  Remove-Item $xpiPath -Force
}

[System.IO.Compression.ZipFile]::CreateFromDirectory($extDir, $xpiPath, [System.IO.Compression.CompressionLevel]::Optimal, $false)
Write-Host "Packaged Firefox extension: $xpiPath"
