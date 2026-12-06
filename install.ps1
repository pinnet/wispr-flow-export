# wispr-flow-export installer for Windows.
#
# Install or update:
#   irm https://raw.githubusercontent.com/pinnet/wispr-flow-export/main/install.ps1 | iex
#
# Uninstall (your saved history and settings are kept):
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/pinnet/wispr-flow-export/main/install.ps1))) -Uninstall
#
# Other options: -NoSchedule (don't set up the evening save), -Version v1.1.0 (a specific release),
# -Yes (answer yes to every question, for unattended installs).
#
# What it does: downloads wispr-flow-export.exe from this project's GitHub Releases, checks it
# against the published SHA-256 checksum, installs it for you only (no admin rights) in
# %LOCALAPPDATA%\Programs\wispr-flow-export, and adds it to your PATH.

param(
  [switch]$Uninstall,
  [switch]$NoSchedule,
  [switch]$Yes,
  [string]$Version = "latest"
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"

$Repo = "pinnet/wispr-flow-export"
$Name = "wispr-flow-export"
$InstallDir = Join-Path $env:LOCALAPPDATA "Programs\$Name"
$Exe = Join-Path $InstallDir "$Name.exe"
$TaskName = "Wispr Flow export"

function Write-Step([string]$Text) { Write-Host "-> $Text" }

function Confirm-Step([string]$Question) {
  if ($Yes) { return $true }
  $answer = Read-Host "$Question [Y/n]"
  return ($answer -eq "" -or $answer -match "^(y|yes)$")
}

function Get-UserPath {
  $path = [Environment]::GetEnvironmentVariable("Path", "User")
  if ($null -eq $path) { return @() }
  return @($path -split ";" | Where-Object { $_ -ne "" })
}

function Set-UserPath([string[]]$Parts) {
  [Environment]::SetEnvironmentVariable("Path", ($Parts -join ";"), "User")
}

# Uses the ScheduledTasks cmdlets rather than schtasks.exe: in Windows PowerShell 5.1, any
# error text from a native command becomes a terminating error under ErrorActionPreference Stop.
function Test-TaskExists {
  return [bool](Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)
}

if ($env:OS -ne "Windows_NT") { throw "$Name only runs on Windows." }

if ($Uninstall) {
  if (Test-TaskExists) {
    Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
    Write-Step "Removed the scheduled task '$TaskName'."
  }
  if (Test-Path $InstallDir) {
    Remove-Item $InstallDir -Recurse -Force
    Write-Step "Removed $InstallDir."
  }
  $parts = Get-UserPath
  if ($parts -contains $InstallDir) {
    Set-UserPath ($parts | Where-Object { $_ -ne $InstallDir })
    Write-Step "Removed it from your PATH."
  }
  Write-Host ""
  Write-Host "$Name is uninstalled. Your saved history and settings"
  Write-Host "(%APPDATA%\$Name\config.json) were left in place."
  return
}

# Older Windows PowerShell may not offer TLS 1.2 by default.
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$base = if ($Version -eq "latest") {
  "https://github.com/$Repo/releases/latest/download"
} else {
  "https://github.com/$Repo/releases/download/$Version"
}

$temp = Join-Path ([IO.Path]::GetTempPath()) "$Name-$([Guid]::NewGuid())"
New-Item -ItemType Directory -Path $temp | Out-Null
try {
  Write-Step "Downloading $Name ($Version) from GitHub..."
  $download = Join-Path $temp "$Name.exe"
  Invoke-WebRequest -UseBasicParsing -Uri "$base/$Name.exe" -OutFile $download
  $checksumText = (Invoke-WebRequest -UseBasicParsing -Uri "$base/$Name.exe.sha256").Content
  if ($checksumText -is [byte[]]) { $checksumText = [Text.Encoding]::ASCII.GetString($checksumText) }

  $expected = ($checksumText.Trim() -split "\s+")[0].ToLowerInvariant()
  $actual = (Get-FileHash -Algorithm SHA256 $download).Hash.ToLowerInvariant()
  if ($expected -notmatch "^[0-9a-f]{64}$" -or $expected -ne $actual) {
    throw "The download didn't match its published checksum, so it wasn't installed. Please try again."
  }
  Write-Step "Checksum verified."

  New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
  Move-Item $download $Exe -Force
  Write-Step "Installed to $Exe"
} finally {
  Remove-Item $temp -Recurse -Force -ErrorAction SilentlyContinue
}

$parts = Get-UserPath
if ($parts -notcontains $InstallDir) {
  Set-UserPath ($parts + $InstallDir)
  Write-Step "Added to your PATH (open a new terminal to use it by name)."
}
if (($env:Path -split ";") -notcontains $InstallDir) { $env:Path = "$env:Path;$InstallDir" }

$installedVersion = & $Exe --version
Write-Step "$Name $installedVersion is ready."

if (-not $NoSchedule) {
  if (Test-TaskExists) {
    Write-Step "Your evening save ('$TaskName') is already set up."
  } elseif (Confirm-Step "Save your Wispr Flow history automatically every evening at 23:30?") {
    $action = New-ScheduledTaskAction -Execute $Exe -Argument "--quiet"
    $trigger = New-ScheduledTaskTrigger -Daily -At ([datetime]::Today.AddHours(23).AddMinutes(30))
    # StartWhenAvailable: if the PC was off or asleep at 23:30, save at the next chance instead.
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries `
      -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 15)
    Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings `
      -Description "Saves your Wispr Flow dictation history (wispr-flow-export)." | Out-Null
    Write-Step "Scheduled. Run the installer with -Uninstall to remove it, or delete '$TaskName' in Task Scheduler."
  }
}

Write-Host ""
Write-Host "Next: choose where your history is saved and read it back with"
Write-Host "  $Name ui"
if (Confirm-Step "Open the settings page now?") {
  Start-Process -FilePath $Exe -ArgumentList "ui"
}
