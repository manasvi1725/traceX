# TraceX Launch Script (Windows PowerShell)
$ErrorActionPreference = "Stop"

Set-Location -Path $PSScriptRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host " TraceX - Digital Evidence Intelligence " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] Node.js is not installed or not on PATH." -ForegroundColor Red
    Write-Host "Install Node.js LTS from https://nodejs.org/ and try again." -ForegroundColor Yellow
    exit 1
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] npm is not installed or not on PATH." -ForegroundColor Red
    exit 1
}

Write-Host ("Node version: " + (node -v)) -ForegroundColor Gray
Write-Host ("npm version:  " + (npm -v)) -ForegroundColor Gray

if (-not (Test-Path "node_modules")) {
    Write-Host "`nInstalling dependencies..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERROR] npm install failed." -ForegroundColor Red
        exit $LASTEXITCODE
    }
} else {
    Write-Host "`nDependencies already present (node_modules found)." -ForegroundColor Green
}

Write-Host "`nStarting TraceX dev server..." -ForegroundColor Green
npm run dev -- --open
