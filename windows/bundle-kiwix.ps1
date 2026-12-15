param([Parameter(Mandatory=$true)][string]$Out)
$ErrorActionPreference = 'Stop'
$version = '3.8.1'
$name = "kiwix-tools_win-x86_64-$version.zip"
$upstream = "https://download.kiwix.org/release/kiwix-tools/$name"
$mirror = "https://ftp.fau.de/kiwix/release/kiwix-tools/$name"
$first = Join-Path $env:RUNNER_TEMP "official-$name"
$second = Join-Path $env:RUNNER_TEMP "mirror-$name"
Invoke-WebRequest -Uri $upstream -OutFile $first
Invoke-WebRequest -Uri $mirror -OutFile $second
$hash = (Get-FileHash $first -Algorithm SHA256).Hash.ToLowerInvariant()
if ((Get-FileHash $second -Algorithm SHA256).Hash.ToLowerInvariant() -ne $hash) { throw 'Kiwix upstream and mirror downloads differ' }
if ($env:LL_KIWIX_EXPECTED_SHA256) {
  if ($env:LL_KIWIX_EXPECTED_SHA256 -notmatch '^[a-fA-F0-9]{64}$' -or $env:LL_KIWIX_EXPECTED_SHA256.ToLowerInvariant() -ne $hash) { throw 'Kiwix approved SHA256 mismatch' }
}
$dest = Join-Path $Out 'resources\kiwix'
New-Item -ItemType Directory -Force $dest | Out-Null
Expand-Archive -LiteralPath $first -DestinationPath $dest
$engines = @(Get-ChildItem $dest -Recurse -File -Filter 'kiwix-serve.exe')
if ($engines.Count -ne 1) { throw 'Expected exactly one Kiwix server executable in upstream ZIP' }
$relative = [System.IO.Path]::GetRelativePath($dest,$engines[0].FullName).Replace('\','/')
Set-Content -Path (Join-Path $dest 'runtime-path.txt') -Value $relative -Encoding ascii
@(
  "Kiwix Tools $version, unmodified upstream Windows x64 archive contents"
  "Download: $upstream"
  "Mirror: $mirror"
  "Archive SHA256 (both downloaded copies): $hash"
  "Source release: https://github.com/kiwix/kiwix-tools/tree/$version"
  "Upstream source and dependency build recipes: https://github.com/kiwix/kiwix-build"
  "Cross-source equality is not a publisher signature; preserve upstream notices."
) | Set-Content -Path (Join-Path $dest 'LAST-LIGHT-UPSTREAM.txt') -Encoding utf8
$versionText = & $engines[0].FullName --version
if ($LASTEXITCODE -ne 0) { throw 'Bundled Kiwix failed to execute' }
$versionText | Out-Host
if (($versionText -join ' ') -notmatch '3\.8\.1') { throw 'Unexpected Kiwix version' }
