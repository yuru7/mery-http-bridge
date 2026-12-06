#Requires -Version 5.1
[CmdletBinding()]
param(
    [string]$Version
)

$ErrorActionPreference = 'Stop'
$versionSource = '-Version'
if (-not $PSBoundParameters.ContainsKey('Version')) {
    $versionSource = Join-Path $PSScriptRoot 'VERSION'
    $Version = ([string](Get-Content -LiteralPath $versionSource -Raw)).Trim()
}
if ($Version -notmatch '\Av[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z]+(?:[.-][0-9A-Za-z]+)*)?\z') {
    throw "Invalid release version in ${versionSource}. Use a tag such as v1.0.0 or v1.0.0-rc.1."
}

$go = (Get-Command go -CommandType Application).Source
$dist = Join-Path $PSScriptRoot 'dist'
$zipName = "mery-http-bridge-$Version-windows-amd64.zip"
$zipPath = Join-Path $dist $zipName

$staging = Join-Path $env:TEMP "mery-http-bridge-$([Guid]::NewGuid())"
New-Item -ItemType Directory -Path $staging | Out-Null
try {
    $macros = Join-Path $staging 'Macros'
    New-Item -ItemType Directory -Path $macros | Out-Null
    $exe = Join-Path $macros 'mery-http-bridge.exe'

    $oldGoos = $env:GOOS
    $oldGoarch = $env:GOARCH
    $oldGoamd64 = $env:GOAMD64
    $oldCgo = $env:CGO_ENABLED
    Push-Location -LiteralPath $PSScriptRoot
    try {
        $env:GOOS = 'windows'
        $env:GOARCH = 'amd64'
        $env:GOAMD64 = 'v1'
        $env:CGO_ENABLED = '0'
        & $go build -trimpath '-ldflags=-H windowsgui -s -w' -o $exe .\main.go
        if ($LASTEXITCODE -ne 0) {
            throw "go build failed (exit code $LASTEXITCODE)."
        }
    }
    finally {
        $env:GOOS = $oldGoos
        $env:GOARCH = $oldGoarch
        $env:GOAMD64 = $oldGoamd64
        $env:CGO_ENABLED = $oldCgo
        Pop-Location
    }

    foreach ($name in 'quickjs_call_common.js', 'quickjs_call_gemini.js', 'quickjs_call_gpt.js') {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot "Macros\$name") -Destination $macros
    }
    $docs = 'README.md', 'LICENSE.txt' | ForEach-Object { Join-Path $PSScriptRoot $_ }
    $stagedZip = Join-Path $staging $zipName
    Compress-Archive -LiteralPath (@($macros) + $docs) -DestinationPath $stagedZip

    New-Item -ItemType Directory -Force -Path $dist | Out-Null
    Move-Item -LiteralPath $stagedZip -Destination $dist -Force
    Write-Output $zipPath
}
finally {
    Remove-Item -LiteralPath $staging -Recurse -Force
}
