param(
  [switch]$E2EOnly,
  [switch]$UnitOnly,
  [switch]$Headed
)

Write-Host "Starting tests..." -ForegroundColor Cyan

if (-not $E2EOnly) {
  Write-Host "Running unit tests (Vitest)..." -ForegroundColor Green
  npm run test:unit -- --run
  if ($LASTEXITCODE -ne 0) { Write-Host "Unit tests failed" -ForegroundColor Red }
}

if (-not $UnitOnly) {
  if ($Headed) {
    Write-Host "Running E2E tests (headed)..." -ForegroundColor Green
    npx playwright test --headed
  } else {
    Write-Host "Running E2E tests..." -ForegroundColor Green
    npm run test:e2e
  }
  Write-Host "Opening E2E report..." -ForegroundColor Cyan
  npm run test:e2e:report
}

Write-Host "Done." -ForegroundColor Cyan
