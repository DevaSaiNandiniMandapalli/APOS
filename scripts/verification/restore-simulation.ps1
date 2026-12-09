# Local restore simulation for the existing live APOS source backup.
# Serves the restored build on loopback only, checks key routes, then stops.
$ErrorActionPreference = "Stop"
$root = "C:\Users\devas\OneDrive\Desktop\APOS\.apos\existing-live-source-remote"
$env:PORT = "8099"
$process = Start-Process -FilePath "node" -ArgumentList "scripts/serve-static.mjs" -WorkingDirectory $root -PassThru -WindowStyle Hidden
try {
  Start-Sleep -Seconds 3
  $results = foreach ($path in @("/", "/tools", "/tools/merge-pdf", "/studios", "/llms.txt", "/robots.txt", "/sitemap.xml")) {
    try {
      $response = Invoke-WebRequest -UseBasicParsing -Uri ("http://127.0.0.1:8099" + $path) -TimeoutSec 15
      [pscustomobject]@{ Path = $path; Status = $response.StatusCode; Bytes = $response.RawContentLength; Type = $response.Headers["Content-Type"] }
    } catch {
      [pscustomobject]@{ Path = $path; Status = 0; Bytes = 0; Type = $_.Exception.Message }
    }
  }
  $results | Format-Table -AutoSize
  $results | ConvertTo-Json -Depth 4 | Set-Content -Encoding utf8 "C:\Users\devas\OneDrive\Desktop\APOS\backups\existing-live-apos\20261123T073821Z\meta\restore-local-simulation.json"
} finally {
  if (-not $process.HasExited) { Stop-Process -Id $process.Id -Force }
}
