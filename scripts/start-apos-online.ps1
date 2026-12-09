# Starts the APOS API (uvicorn) and the Cloudflare Tunnel that exposes it at
# https://api.apos.nxtgensec.org. Run both windows manually, or run this script
# after login on the dev machine. Conversions on https://apos.nxtgensec.org only
# work while these are running.

# 1. API
$api = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue
if (-not $api) {
  Start-Process -FilePath "C:\Users\devas\AppData\Local\Programs\Python\Python312\python.exe" `
    -ArgumentList "-m","uvicorn","app.main:app","--host","127.0.0.1","--port","8000" `
    -WorkingDirectory "C:\Users\devas\OneDrive\Desktop\APOS\apps\apos-api" -WindowStyle Minimized
  Start-Sleep -Seconds 4
}

# 2. Tunnel (named tunnel apos-api; install as a Windows service for auto-start:
#    cloudflared service install)
$tunnel = Get-Process cloudflared -ErrorAction SilentlyContinue
if (-not $tunnel) {
  Start-Process -FilePath "cloudflared" `
    -ArgumentList "tunnel","run","--config","C:\Users\devas\.cloudflared\config-apos.yml","apos-api" `
    -WindowStyle Minimized
  Start-Sleep -Seconds 6
}

try {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/health" -TimeoutSec 8
  Write-Host "Local API: $($health.status) v$($health.version)"
} catch {
  Write-Host "Local API FAILED to start"
}
try {
  $remote = Invoke-RestMethod -Uri "https://api.apos.nxtgensec.org/api/health" -TimeoutSec 20
  Write-Host "Public tunnel: $($remote.status)"
} catch {
  Write-Host "Public tunnel not reachable yet (tunnel may still be connecting)"
}
