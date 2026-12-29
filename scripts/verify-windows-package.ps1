param([Parameter(Mandatory=$true)][string]$Archive)

# A successful functional test is not a security clearance. Fail closed when
# Defender is unavailable, the file is blocked, or this archive has a detection.
$ErrorActionPreference = 'Stop'
try {
    $target = (Resolve-Path -LiteralPath $Archive -ErrorAction Stop).Path
    if ([IO.Path]::GetExtension($target) -ne '.zip') { throw 'Kies de Windows-ZIP.' }
    $status = Get-MpComputerStatus -ErrorAction Stop
    $preferences = Get-MpPreference -ErrorAction Stop
    if (-not $status.AntivirusEnabled -or -not $status.RealTimeProtectionEnabled -or $preferences.DisableArchiveScanning) {
        throw 'Defender en archiefscanning moeten actief zijn; pas geen uitzonderingen toe.'
    }
    if (-not $status.AntivirusSignatureLastUpdated -or $status.AntivirusSignatureLastUpdated -lt (Get-Date).AddDays(-7)) {
        throw 'Defender-definities zijn te oud. Werk deze eerst bij.'
    }
    $before = (Get-FileHash -LiteralPath $target -Algorithm SHA256 -ErrorAction Stop).Hash
    Start-MpScan -ScanType CustomScan -ScanPath $target -ErrorAction Stop
    $detections = @(Get-MpThreatDetection -ErrorAction Stop | Where-Object {
        @($_.Resources | Where-Object { $_ -match [regex]::Escape($target) }).Count -gt 0
    })
    if ($detections.Count -gt 0) { throw 'Defender heeft een detectie voor dit archief geregistreerd. Niet vrijgeven zonder verdere beoordeling.' }
    $after = (Get-FileHash -LiteralPath $target -Algorithm SHA256 -ErrorAction Stop).Hash
    if ($before -ne $after) { throw 'De ZIP is tijdens de controle gewijzigd.' }
    [pscustomobject]@{
        Resultaat = 'Geen detectie in deze Defender-controle; geen garantie op afwezigheid van malware'
        Bestand = [IO.Path]::GetFileName($target)
        SHA256 = $after
        DefenderDefinities = $status.AntivirusSignatureVersion
        Gecontroleerd = (Get-Date).ToUniversalTime().ToString('o')
    } | ConvertTo-Json
} catch {
    Write-Output 'NIET VRIJGEGEVEN: de Windows-ZIP heeft geen geslaagde beveiligingscontrole.'
    # Avoid exposing local paths, download URLs or unrelated threat history.
    Write-Output 'Controleer de beschikbaarheid van het pakket en de bijbehorende Defender-detectie. Omzeil quarantaine of beveiliging niet.'
    exit 1
}
