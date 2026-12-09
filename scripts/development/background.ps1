<#
.SYNOPSIS
  Optional background host for the APOS development environment on Windows.

.DESCRIPTION
  `npm run dev:all` supervises in the current terminal. This script starts the
  same supervisor in a hidden process that survives the terminal closing, which
  is useful when the workspace is launched by an IDE or an automation session.

  It does not install a Windows service, scheduled task, or startup entry.
  Logs:  .apos/logs/launcher.out.log and launcher.err.log
  Stop:  npm run stop:all   (or run this script with -Action stop)
#>
param(
  [ValidateSet("start", "stop", "status")]
  [string]$Action = "status"
)

$ErrorActionPreference = "Stop"
$Root = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path
$Launcher = Join-Path $PSScriptRoot "launcher.mjs"
$StateDir = Join-Path $Root ".apos"
$LogDir = Join-Path $StateDir "logs"
$SupervisorFile = Join-Path $StateDir "pids\supervisor.json"

function Get-NodePath {
  $command = Get-Command node -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  $fallback = Join-Path $env:ProgramFiles "nodejs\node.exe"
  if (Test-Path $fallback) { return $fallback }
  throw "Node.js was not found on PATH."
}

function Get-Supervisor {
  if (-not (Test-Path $SupervisorFile)) { return $null }
  try { return Get-Content $SupervisorFile -Raw | ConvertFrom-Json } catch { return $null }
}

function Test-Alive([int]$ProcessId) {
  if (-not $ProcessId) { return $false }
  return [bool](Get-Process -Id $ProcessId -ErrorAction SilentlyContinue)
}

function Invoke-Launcher([string[]]$Arguments) {
  $node = Get-NodePath
  & $node $Launcher @Arguments
  if ($LASTEXITCODE -ne 0) {
    throw "APOS launcher exited with code $LASTEXITCODE."
  }
}

switch ($Action) {
  "start" {
    $existing = Get-Supervisor
    if ($existing -and (Test-Alive $existing.pid)) {
      Write-Host "APOS supervisor is already running (pid $($existing.pid))."
      Invoke-Launcher @("status")
      return
    }

    New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
    $node = Get-NodePath
    $out = Join-Path $LogDir "launcher.out.log"
    $err = Join-Path $LogDir "launcher.err.log"

    $process = Start-Process `
      -FilePath $node `
      -ArgumentList @("`"$Launcher`"", "start", "all") `
      -WorkingDirectory $Root `
      -WindowStyle Hidden `
      -RedirectStandardOutput $out `
      -RedirectStandardError $err `
      -PassThru

    Write-Host "APOS supervisor started in the background (pid $($process.Id))."
    Write-Host "Waiting for the development services..."

    $deadline = (Get-Date).AddSeconds(150)
    do {
      Start-Sleep -Seconds 2
      if (-not (Test-Alive $process.Id)) {
        throw "The APOS supervisor exited during startup. See .apos/logs/launcher.err.log."
      }
      $status = $null
      if (Test-Path (Join-Path $StateDir "dev-status.json")) {
        try {
          $status = Get-Content (Join-Path $StateDir "dev-status.json") -Raw | ConvertFrom-Json
        } catch {
          $status = $null
        }
      }
      $allHealthy = $status -and $status.launcherRunning -and
        (($status.processes | Where-Object { $_.state -ne "running" }).Count -eq 0)
    } while (-not $allHealthy -and (Get-Date) -lt $deadline)

    Invoke-Launcher @("status")
    if (-not $allHealthy) {
      Write-Warning "Not every service reached a healthy state. Inspect the table and logs above."
    }
  }

  "stop" {
    Invoke-Launcher @("stop", "all")
  }

  "status" {
    $existing = Get-Supervisor
    if ($existing -and (Test-Alive $existing.pid)) {
      Write-Host "Supervisor: running (pid $($existing.pid))"
    } else {
      Write-Host "Supervisor: not running"
    }
    Invoke-Launcher @("status")
  }

  default {
    throw "Unknown action: $Action"
  }
}
