$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$projectRoot = Split-Path -Parent $PSScriptRoot
$textures = Join-Path $projectRoot 'assets\textures'
$audio = Join-Path $projectRoot 'assets\audio'
$tempRoot = Join-Path $env:TEMP 'NEON-DISTRICT-asset-install'
New-Item -ItemType Directory -Force -Path $textures, $audio, $tempRoot | Out-Null

function Install-AmbientCgMaterial {
    param(
        [Parameter(Mandatory=$true)][string]$AssetId,
        [Parameter(Mandatory=$true)][string]$OutputPrefix
    )

    $required = @(
        (Join-Path $textures "$OutputPrefix-color.jpg"),
        (Join-Path $textures "$OutputPrefix-normal.jpg"),
        (Join-Path $textures "$OutputPrefix-roughness.jpg")
    )
    if (($required | Where-Object { -not (Test-Path $_) }).Count -eq 0) {
        Write-Host "[OK] $AssetId PBR maps already installed."
        return
    }

    $archive = Join-Path $tempRoot "$AssetId-2K-JPG.zip"
    $extract = Join-Path $tempRoot "$AssetId"
    $url = "https://ambientcg.com/get?file=$($AssetId)_2K-JPG.zip"

    try {
        Write-Host "[DOWNLOAD] $AssetId 2K PBR maps from ambientCG (CC0)..."
        Invoke-WebRequest -Uri $url -OutFile $archive -UseBasicParsing
        if (Test-Path $extract) { Remove-Item $extract -Recurse -Force }
        Expand-Archive -LiteralPath $archive -DestinationPath $extract -Force

        $allFiles = Get-ChildItem -Path $extract -Recurse -File
        foreach ($map in @(
            @{ Suffix = '_Color.jpg'; Destination = "$OutputPrefix-color.jpg" },
            @{ Suffix = '_NormalGL.jpg'; Destination = "$OutputPrefix-normal.jpg" },
            @{ Suffix = '_Roughness.jpg'; Destination = "$OutputPrefix-roughness.jpg" }
        )) {
            $source = $allFiles | Where-Object { $_.Name -like "*$($map.Suffix)" } | Select-Object -First 1
            if (-not $source) { throw "Map not found in $AssetId archive: $($map.Suffix)" }
            Copy-Item -LiteralPath $source.FullName -Destination (Join-Path $textures $map.Destination) -Force
        }
        Write-Host "[OK] Installed $AssetId scanned PBR maps."
    }
    catch {
        Write-Warning "Could not install $AssetId. The game will keep its fallback material. $($_.Exception.Message)"
    }
    finally {
        if (Test-Path $archive) { Remove-Item $archive -Force -ErrorAction SilentlyContinue }
        if (Test-Path $extract) { Remove-Item $extract -Recurse -Force -ErrorAction SilentlyContinue }
    }
}

Install-AmbientCgMaterial -AssetId 'Asphalt033' -OutputPrefix 'asphalt'
Install-AmbientCgMaterial -AssetId 'Concrete049' -OutputPrefix 'concrete'

$musicFile = Join-Path $audio 'darkness_road_climax_remake_bpm180.mp3'
if (Test-Path $musicFile) {
    Write-Host '[OK] CC0 racing soundtrack already installed.'
}
else {
    try {
        Write-Host '[DOWNLOAD] Darkness Road Climax Remake (180 BPM, CC0) from OpenGameArt...'
        Invoke-WebRequest -Uri 'https://opengameart.org/sites/default/files/darkness_road_climax_remake_bpm180.mp3' -Headers @{ Referer = 'https://opengameart.org/content/darkness-roadremeke' } -OutFile $musicFile -UseBasicParsing
        if ((Get-Item $musicFile).Length -lt 100000) { throw 'The downloaded MP3 is unexpectedly small.' }
        Write-Host '[OK] Racing soundtrack installed.'
    }
    catch {
        if (Test-Path $musicFile) { Remove-Item $musicFile -Force -ErrorAction SilentlyContinue }
        Write-Warning "Could not install the soundtrack. The game will start without background music. $($_.Exception.Message)"
    }
}

Write-Host '[DONE] Optional game assets are ready.'
exit 0
