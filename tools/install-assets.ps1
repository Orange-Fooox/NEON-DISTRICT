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

function Install-PolyHavenModel {
    param([string]$AssetId, [string]$TargetDirectory)
    try {
        $headers = @{ 'User-Agent' = 'NEON-DISTRICT/0.32.0 (asset installer; https://github.com/Orange-Fooox/NEON-DISTRICT)' }
        Write-Host "[API] Resolving Poly Haven model $AssetId (CC0)..."
        $files = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$AssetId" -Headers $headers
        $model = $files.modelFiles.gltf.'2k'.gltf
        if (-not $model) { $model = $files.modelFiles.gltf.'1k'.gltf }
        if (-not $model -or -not $model.url) { throw 'No downloadable glTF entry was returned by the API.' }
        New-Item -ItemType Directory -Force -Path $TargetDirectory | Out-Null
        $mainFile = Join-Path $TargetDirectory 'scene.gltf'
        if (-not (Test-Path $mainFile) -or (Get-Item $mainFile).Length -lt 100000) {
            Write-Host '[DOWNLOAD] Poly Haven modular urban apartments facade glTF...'
            Invoke-WebRequest -Uri $model.url -OutFile $mainFile -UseBasicParsing
        }
        if ($model.include) {
            foreach ($dependency in $model.include.PSObject.Properties) {
                $relative = [System.Uri]::UnescapeDataString($dependency.Name.Replace('/', '\'))
                $destination = [System.IO.Path]::GetFullPath((Join-Path $TargetDirectory $relative))
                $root = [System.IO.Path]::GetFullPath($TargetDirectory)
                if (-not $destination.StartsWith($root, [System.StringComparison]::OrdinalIgnoreCase)) {
                    throw "Unsafe asset dependency path: $($dependency.Name)"
                }
                if (-not (Test-Path $destination) -or (Get-Item $destination).Length -lt 1000) {
                    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
                    Invoke-WebRequest -Uri $dependency.Value.url -OutFile $destination -UseBasicParsing
                }
            }
        }
        if ((Get-Item $mainFile).Length -lt 100000) { throw 'The glTF main file is unexpectedly small.' }
        Write-Host '[OK] Poly Haven city facade and its PBR dependencies installed.'
    }
    catch {
        Write-Warning "Could not install Poly Haven city facade. City buildings will be hidden instead of using generated facades. $($_.Exception.Message)"
    }
}

function Install-PolyHavenNightHdri {
    param([string]$AssetId, [string]$TargetFile)
    if (Test-Path $TargetFile) { Write-Host '[OK] 4K night HDRI already installed.'; return }
    try {
        $headers = @{ 'User-Agent' = 'NEON-DISTRICT/0.32.0 (asset installer; https://github.com/Orange-Fooox/NEON-DISTRICT)' }
        Write-Host "[API] Resolving Poly Haven night HDRI $AssetId (CC0)..."
        $files = Invoke-RestMethod -Uri "https://api.polyhaven.com/files/$AssetId" -Headers $headers
        $hdri = $files.hdriFiles.hdri.'4k'.hdr
        if (-not $hdri) { $hdri = $files.hdriFiles.hdri.'2k'.hdr }
        if (-not $hdri -or -not $hdri.url) { throw 'No HDRI download was returned by the API.' }
        New-Item -ItemType Directory -Force -Path (Split-Path -Parent $TargetFile) | Out-Null
        Invoke-WebRequest -Uri $hdri.url -OutFile $TargetFile -UseBasicParsing
        if ((Get-Item $TargetFile).Length -lt 1000000) { throw 'The downloaded HDRI is unexpectedly small.' }
        Write-Host '[OK] Real night-city HDRI installed.'
    }
    catch {
        if (Test-Path $TargetFile) { Remove-Item $TargetFile -Force -ErrorAction SilentlyContinue }
        Write-Warning "Could not install the night HDRI. Bundled HDRI will be used. $($_.Exception.Message)"
    }
}

Install-PolyHavenModel -AssetId 'modular_urban_apartments_facade' -TargetDirectory (Join-Path $projectRoot 'assets\city\facade')
Install-PolyHavenModel -AssetId 'modular_factory_facade' -TargetDirectory (Join-Path $projectRoot 'assets\city\factory')
Install-PolyHavenModel -AssetId 'street_lamp_01' -TargetDirectory (Join-Path $projectRoot 'assets\city\street-lamp')
Install-PolyHavenModel -AssetId 'fire_hydrant' -TargetDirectory (Join-Path $projectRoot 'assets\city\hydrant')
Install-PolyHavenNightHdri -AssetId 'modern_buildings_night' -TargetFile (Join-Path $projectRoot 'assets\hdr\modern_buildings_night_4k.hdr')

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

Write-Host '[DONE] PBR materials, imported city architecture, night HDRI and soundtrack installation have completed or reported warnings.'
exit 0
