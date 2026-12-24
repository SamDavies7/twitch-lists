$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
$extDir = (Resolve-Path (Join-Path $repoRoot "extension")).Path
$distDir = Join-Path $repoRoot "dist"
$xpiPath = Join-Path $distDir "twitch-lists.xpi"

if (-not (Test-Path $distDir)) {
  New-Item -ItemType Directory -Path $distDir | Out-Null
}

if (Test-Path $xpiPath) {
  Remove-Item $xpiPath -Force
}

$zip = [System.IO.Compression.ZipFile]::Open($xpiPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  $files = Get-ChildItem -Path $extDir -Recurse -File
  foreach ($file in $files) {
    $relPath = $file.FullName.Substring($extDir.Length + 1).Replace('\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
      $zip,
      $file.FullName,
      $relPath,
      [System.IO.Compression.CompressionLevel]::Optimal
    ) | Out-Null
  }
} finally {
  $zip.Dispose()
}

Write-Host "Packaged Firefox extension: $xpiPath"
