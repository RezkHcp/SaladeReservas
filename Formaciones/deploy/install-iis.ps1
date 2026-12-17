<#
.SYNOPSIS
  Instala la app "Formaciones HCP" en IIS como aplicacion /formaciones.

.DESCRIPTION
  - Crea (o actualiza) un Application Pool propio "Formaciones" (sin codigo administrado,
    siempre activo, UN solo proceso: necesario para que dos personas no ocupen la misma ultima plaza).
  - Crea la aplicacion /formaciones dentro del sitio indicado (por defecto "Default Web Site").
  - Copia los archivos publicados (dotnet publish) y CONSERVA los datos (App_Data), los logs
    y appsettings.Production.json.
  - Guarda la contrasena del panel y la clave de la tablet en appsettings.Production.json,
    fuera del codigo, con permisos NTFS restringidos.
  - Da permiso de escritura en App_Data a la identidad del pool (alli se guardan formaciones e inscripciones).

  Ejecutar en PowerShell COMO ADMINISTRADOR en el servidor Windows.

.EXAMPLE
  dotnet publish -c Release -o .\publish
  .\deploy\install-iis.ps1 -SourcePath .\publish -KioskKey "una-clave-larga-y-aleatoria"
  (la contrasena del panel de administracion se pide de forma oculta si no se pasa con -AdminPassword)

.EXAMPLE
  # Actualizar a una version nueva (conserva datos y configuracion)
  .\deploy\install-iis.ps1 -SourcePath .\publish
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$SourcePath,
    [string]$SiteName     = 'Default Web Site',
    [string]$AppName      = 'formaciones',
    [string]$PoolName     = 'Formaciones',
    [string]$PhysicalPath = 'C:\inetpub\formaciones',

    [securestring]$AdminPassword,
    [string]$KioskKey,
    [string]$Title,
    [switch]$NoSampleData
)

$ErrorActionPreference = 'Stop'

# --- Comprobaciones previas ---------------------------------------------------
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
           ).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) { throw 'Ejecuta este script en una consola de PowerShell como Administrador.' }

if (-not (Test-Path (Join-Path $SourcePath 'Formaciones.dll'))) {
    throw "No encuentro Formaciones.dll en '$SourcePath'. Genera antes la publicacion: dotnet publish -c Release -o .\publish"
}

Import-Module WebAdministration

if (-not (Get-WebGlobalModule | Where-Object { $_.Name -eq 'AspNetCoreModuleV2' })) {
    throw 'Falta el modulo ASP.NET Core de IIS. Instala el ".NET 8 Hosting Bundle" (https://dotnet.microsoft.com/download/dotnet/8.0) y ejecuta iisreset.'
}
if (-not (Get-Website -Name $SiteName)) { throw "No existe el sitio IIS '$SiteName'." }

if (-not (Get-WebBinding -Name $SiteName -Protocol 'https')) {
    Write-Warning "El sitio '$SiteName' no tiene un enlace HTTPS. La app exige HTTPS: anade un binding https con un certificado valido."
}

# --- Archivos -----------------------------------------------------------------
New-Item -ItemType Directory -Force -Path $PhysicalPath | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PhysicalPath 'logs') | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $PhysicalPath 'App_Data') | Out-Null

# Se detiene el pool (si ya existe) para poder sustituir la DLL sin bloqueos.
if (Test-Path "IIS:\AppPools\$PoolName") {
    if ((Get-WebAppPoolState -Name $PoolName).Value -ne 'Stopped') { Stop-WebAppPool -Name $PoolName }
    $t = 0; while ((Get-WebAppPoolState -Name $PoolName).Value -ne 'Stopped' -and $t -lt 30) { Start-Sleep -Seconds 1; $t++ }
}

# Copia de seguridad de los datos antes de actualizar
$dataFile = Join-Path $PhysicalPath 'App_Data\formaciones.json'
if (Test-Path $dataFile) {
    $stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
    Copy-Item $dataFile (Join-Path $PhysicalPath "App_Data\formaciones.$stamp.backup.json")
}

# /MIR deja la carpeta igual que el origen, salvo lo excluido: configuracion, datos y logs.
robocopy $SourcePath $PhysicalPath /MIR /XF appsettings.Production.json /XD logs App_Data /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "robocopy fallo con el codigo $LASTEXITCODE" }

# --- Application Pool ---------------------------------------------------------
if (-not (Test-Path "IIS:\AppPools\$PoolName")) { New-WebAppPool -Name $PoolName | Out-Null }
$pool = "IIS:\AppPools\$PoolName"
Set-ItemProperty $pool -Name managedRuntimeVersion -Value ''                 # Sin codigo administrado
Set-ItemProperty $pool -Name startMode -Value 'AlwaysRunning'               # arranca sin esperar la 1a peticion
Set-ItemProperty $pool -Name processModel.idleTimeout -Value ([TimeSpan]::Zero)
Set-ItemProperty $pool -Name processModel.maxProcesses -Value 1             # un solo proceso (bloqueo de plazas)
Set-ItemProperty $pool -Name recycling.periodicRestart.time -Value ([TimeSpan]::Zero)

# --- Aplicacion /formaciones --------------------------------------------------
$app = "IIS:\Sites\$SiteName\$AppName"
if (-not (Test-Path $app)) {
    New-WebApplication -Name $AppName -Site $SiteName -PhysicalPath $PhysicalPath -ApplicationPool $PoolName | Out-Null
} else {
    Set-ItemProperty $app -Name physicalPath -Value $PhysicalPath
    Set-ItemProperty $app -Name applicationPool -Value $PoolName
}
Set-ItemProperty $app -Name preloadEnabled -Value $true

# --- Configuracion (appsettings.Production.json) -----------------------------
$prodFile = Join-Path $PhysicalPath 'appsettings.Production.json'
$wantsConfig = $AdminPassword -or $KioskKey -or $Title -or $NoSampleData

if ($wantsConfig -or -not (Test-Path $prodFile)) {
    $cfg = @{}
    if (Test-Path $prodFile) {
        # Conserva lo que ya hubiera y solo cambia lo indicado
        $old = Get-Content $prodFile -Raw | ConvertFrom-Json
        foreach ($p in $old.PSObject.Properties) { $cfg[$p.Name] = $p.Value }
    }
    if (-not $AdminPassword -and -not $cfg.ContainsKey('Admin')) {
        $AdminPassword = Read-Host 'Contrasena del panel de administracion (/formaciones/admin)' -AsSecureString
    }
    if ($AdminPassword) {
        $cfg['Admin'] = @{ Password = [System.Net.NetworkCredential]::new('', $AdminPassword).Password }
    }
    if (-not $KioskKey -and -not $cfg.ContainsKey('Kiosk')) {
        $KioskKey = Read-Host 'Clave de acceso de la tablet (deja vacio para no exigirla)'
    }
    if ($PSBoundParameters.ContainsKey('KioskKey') -or -not $cfg.ContainsKey('Kiosk')) { $cfg['Kiosk'] = @{ AccessKey = $KioskKey } }

    $appCfg = @{}
    if ($cfg.ContainsKey('App')) { foreach ($p in $cfg['App'].PSObject.Properties) { $appCfg[$p.Name] = $p.Value } }
    if ($Title) { $appCfg['Title'] = $Title }
    if ($NoSampleData) { $appCfg['SeedSampleData'] = $false }
    if ($appCfg.Count -gt 0) { $cfg['App'] = $appCfg }

    $json = $cfg | ConvertTo-Json -Depth 5
    [System.IO.File]::WriteAllText($prodFile, $json, (New-Object System.Text.UTF8Encoding($false)))
    Write-Host "Configuracion guardada en $prodFile"
}

# --- Permisos NTFS ------------------------------------------------------------
$identity = "IIS AppPool\$PoolName"
icacls $PhysicalPath /grant "${identity}:(OI)(CI)RX" /T /C | Out-Null
icacls (Join-Path $PhysicalPath 'logs') /grant "${identity}:(OI)(CI)M" /C | Out-Null
icacls (Join-Path $PhysicalPath 'App_Data') /grant "${identity}:(OI)(CI)M" /T /C | Out-Null   # datos: lectura y escritura
if (Test-Path $prodFile) {
    icacls $prodFile /inheritance:r | Out-Null
    icacls $prodFile /grant 'SYSTEM:(R)' 'BUILTIN\Administrators:(F)' "${identity}:(R)" | Out-Null
}

Start-WebAppPool -Name $PoolName

Write-Host ''
Write-Host 'Instalacion terminada.' -ForegroundColor Green
Write-Host "  Aplicacion : $SiteName/$AppName   ->  $PhysicalPath"
Write-Host "  Pool       : $PoolName (sin codigo administrado, 1 proceso)"
Write-Host "  Datos      : $PhysicalPath\App_Data\formaciones.json (copia .bak y copias *.backup.json al actualizar)"
Write-Host ("  Tablet     : https://<nombre-del-servidor>/$AppName/" + $(if ($KioskKey) { '?key=<clave>' } else { '' }))
Write-Host "  Panel      : https://<nombre-del-servidor>/$AppName/admin"
Write-Host '  Si falla   : revisa .\logs y el Visor de eventos > Aplicacion (origen IIS AspNetCore Module V2).'
