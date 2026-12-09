param(
  [Parameter(Mandatory = $true)]
  [string]$Spec
)

$ErrorActionPreference = "Stop"
$specData = Get-Content -Path $Spec -Raw | ConvertFrom-Json

$node = $specData.node
$wrapper = $specData.wrapper
$cwd = $specData.cwd

if (-not (Test-Path $node)) { throw "node.exe not found: $node" }
if (-not (Test-Path $wrapper)) { throw "wrapper not found: $wrapper" }
if (-not (Test-Path $cwd)) { throw "working directory not found: $cwd" }

$process = Start-Process `
  -FilePath $node `
  -ArgumentList @("`"$wrapper`"", "`"$Spec`"") `
  -WorkingDirectory $cwd `
  -WindowStyle Hidden `
  -PassThru

Write-Output $process.Id
