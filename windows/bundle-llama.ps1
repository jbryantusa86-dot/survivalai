param([Parameter(Mandatory=$true)][string]$Out)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$tag = 'b11865'
$name = "llama-$tag-bin-win-cpu-x64.zip"
$sha = '06be7290f2e86aec5e86bdc8afda50c211163b30c89d3e01726bfb3fc32552a4'
$url = "https://github.com/ggml-org/llama.cpp/releases/download/$tag/$name"
$zip = Join-Path $env:RUNNER_TEMP $name
Invoke-WebRequest $url -OutFile $zip
if ((Get-FileHash $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne $sha) { throw 'llama.cpp runtime checksum mismatch' }
$dest = Join-Path $Out 'resources\llama'
New-Item -ItemType Directory -Force $dest | Out-Null
Expand-Archive $zip -DestinationPath $dest
$exes = @(Get-ChildItem $dest -Recurse -File -Filter 'llama-server.exe')
if ($exes.Count -ne 1) { throw 'Expected one bundled llama-server executable' }
[IO.Path]::GetRelativePath($dest,$exes[0].FullName).Replace('\','/') | Set-Content (Join-Path $dest 'runtime-path.txt') -Encoding ascii
Invoke-WebRequest "https://raw.githubusercontent.com/ggml-org/llama.cpp/$tag/LICENSE" -OutFile (Join-Path $dest 'LLAMA-LICENSE.txt')
@("llama.cpp $tag; Windows CPU x64","$url","SHA256: $sha","Published digest: https://github.com/ggml-org/llama.cpp/attestations/59465966","Source: https://github.com/ggml-org/llama.cpp/tree/$tag") | Set-Content (Join-Path $dest 'LAST-LIGHT-UPSTREAM.txt')
& $exes[0].FullName --version
