<#
.SYNOPSIS
  Installs Tarol Atlas as a Windows service (published with eng/publish.sh win-x64).
.EXAMPLE
  .\install-windows-service.ps1 -Path 'C:\Program Files\Tarol Atlas' -Source 'D:\landscape'
  .\install-windows-service.ps1 -Path 'C:\Program Files\Tarol Atlas' -Repository 'https://git.example.com/infra/landscape.git'
.NOTES
  Settings go into the service's environment (registry), not into a file next to the binary. Pass the webhook secret with
  -WebhookSecret; it is stored in the service's registry key, readable by administrators only.
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory)] [string] $Path,
  [string] $Source,
  [string] $Repository,
  [string] $Branch = 'main',
  [string] $Urls = 'http://localhost:8080',
  [string] $WebhookSecret,
  [string] $Name = 'TarolAtlas'
)
$ErrorActionPreference = 'Stop'
$exe = Join-Path $Path 'atlas-server.exe'
if (-not (Test-Path $exe)) { throw "atlas-server.exe not found in $Path" }
$data = Join-Path $env:ProgramData 'Tarol Atlas'
New-Item -ItemType Directory -Force -Path $data | Out-Null

New-Service -Name $Name -BinaryPathName "`"$exe`"" -DisplayName 'Tarol Atlas' -Description 'IT landscape as code' -StartupType Automatic | Out-Null

$environment = @("ASPNETCORE_URLS=$Urls", "Atlas__DataDirectory=$data")
if ($Source) { $environment += "Atlas__Source__Path=$Source" }
if ($Repository) { $environment += "Atlas__Source__Repository=$Repository", "Atlas__Source__Branch=$Branch" }
if ($WebhookSecret) { $environment += "Atlas__WebhookSecret=$WebhookSecret" }
Set-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\$Name" -Name Environment -Type MultiString -Value $environment

Start-Service -Name $Name
Write-Host "Tarol Atlas runs at $Urls (service $Name)."
