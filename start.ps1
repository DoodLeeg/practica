# Запуск учебного проекта: Ollama, MCP-сервер и веб-приложение.
# Использование: powershell -ExecutionPolicy Bypass -File .\start.ps1
# Остановка: закройте окна "MCP-сервер" и "Next.js" (Ctrl+C), Ollama — из трея.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $root ".venv\Scripts\python.exe"
$nodeDir = "C:\Users\User\AppData\Local\node24"
$npm = Join-Path $nodeDir "npm.cmd"

function Test-Port([int]$port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

if (-not (Test-Path $python)) {
    Write-Host "Не найдено виртуальное окружение: $python" -ForegroundColor Red
    Write-Host "Создайте его: python -m venv .venv; .\.venv\Scripts\pip install -r mcp-server\requirements.txt"
    exit 1
}

# 1. Ollama
$ollamaUp = $false
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 | Out-Null
    $ollamaUp = $true
} catch { }

if (-not $ollamaUp) {
    $ollama = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
    if (Test-Path $ollama) {
        Write-Host "Запускаю Ollama..."
        Start-Process -FilePath $ollama -ArgumentList "serve" -WindowStyle Hidden
        Start-Sleep -Seconds 3
    } else {
        Write-Host "Ollama не найдена. Установите её или запустите вручную." -ForegroundColor Yellow
    }
} else {
    Write-Host "Ollama уже запущена." -ForegroundColor Green
}

# 2. MCP-сервер
if (Test-Port 8000) {
    Write-Host "MCP-сервер уже слушает порт 8000." -ForegroundColor Green
} else {
    Write-Host "Запускаю MCP-сервер в отдельном окне..."
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoExit", "-Command", "`$env:PYTHONUTF8='1'; & '$python' server.py" `
        -WorkingDirectory (Join-Path $root "mcp-server") `
        -WindowStyle Minimized
}

# 3. Веб-приложение
if (Test-Port 3000) {
    Write-Host "Веб-приложение уже слушает порт 3000." -ForegroundColor Green
} else {
    if (-not (Test-Path $npm)) {
        Write-Host "Не найден Node.js: $npm" -ForegroundColor Red
        exit 1
    }
    Write-Host "Запускаю Next.js в отдельном окне..."
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoExit", "-Command", "`$env:PATH='$nodeDir;' + `$env:PATH; & '$npm' run dev" `
        -WorkingDirectory (Join-Path $root "web") `
        -WindowStyle Normal
}

Start-Sleep -Seconds 5
Write-Host "Открываю http://localhost:3000" -ForegroundColor Cyan
Start-Process "http://localhost:3000"
