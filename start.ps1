# Запуск учебного проекта: Ollama, MCP-сервер и веб-приложение.
# Использование (из корня проекта): powershell -ExecutionPolicy Bypass -File .\start.ps1
# Остановка: закройте окна "MCP-сервер" и "Next.js" (Ctrl+C в них). Ollama можно оставить.

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$python = Join-Path $root ".venv\Scripts\python.exe"
$mcpDir = Join-Path $root "mcp-server"
$webDir = Join-Path $root "web"
$envMcp = Join-Path $mcpDir ".env"
$envWeb = Join-Path $webDir ".env.local"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Test-Port([int]$port) {
    return [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Wait-Port([int]$port, [int]$seconds) {
    for ($i = 0; $i -lt $seconds; $i++) {
        if (Test-Port $port) { return $true }
        Start-Sleep -Seconds 1
    }
    return (Test-Port $port)
}

if (-not (Test-Path $python)) {
    Write-Host "Не найдено виртуальное окружение: $python" -ForegroundColor Red
    Write-Host "Создайте его из корня проекта:" -ForegroundColor Yellow
    Write-Host "  py -3.14 -m venv .venv"
    Write-Host "  .\.venv\Scripts\python.exe -m pip install -r mcp-server\requirements.txt"
    exit 1
}

# 0. Файлы окружения с общим токеном создаются из шаблонов, если их ещё нет.
if (-not (Test-Path $envMcp) -or -not (Test-Path $envWeb)) {
    $token = $null
    if (Test-Path $envMcp) {
        $line = Select-String -Path $envMcp -Pattern '^MCP_TOKEN=(.+)$' | Select-Object -First 1
        if ($line) { $token = $line.Matches[0].Groups[1].Value.Trim() }
    }
    if (-not $token -and (Test-Path $envWeb)) {
        $line = Select-String -Path $envWeb -Pattern '^MCP_TOKEN=(.+)$' | Select-Object -First 1
        if ($line) { $token = $line.Matches[0].Groups[1].Value.Trim() }
    }
    if (-not $token) {
        $token = (& $python -c "import secrets; print(secrets.token_urlsafe(32))").Trim()
    }
    $placeholder = "zamenite-na-svoj-dlinnyj-sluchajnyj-token"
    if (-not (Test-Path $envMcp)) {
        $text = [System.IO.File]::ReadAllText((Join-Path $mcpDir ".env.example")).Replace($placeholder, $token)
        [System.IO.File]::WriteAllText($envMcp, $text, $utf8NoBom)
        Write-Host "Создан mcp-server\.env" -ForegroundColor Green
    }
    if (-not (Test-Path $envWeb)) {
        $text = [System.IO.File]::ReadAllText((Join-Path $webDir ".env.example")).Replace($placeholder, $token)
        [System.IO.File]::WriteAllText($envWeb, $text, $utf8NoBom)
        Write-Host "Создан web\.env.local" -ForegroundColor Green
    }
}

# 1. Ollama
$ollamaUp = $false
try {
    Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 | Out-Null
    $ollamaUp = $true
} catch { }

$ollamaExe = $null
$ollamaCmd = Get-Command ollama -ErrorAction SilentlyContinue
if ($ollamaCmd) { $ollamaExe = $ollamaCmd.Source }
if (-not $ollamaExe) {
    $candidate = Join-Path $env:LOCALAPPDATA "Programs\Ollama\ollama.exe"
    if (Test-Path $candidate) { $ollamaExe = $candidate }
}

if ($ollamaUp) {
    Write-Host "Ollama уже запущена." -ForegroundColor Green
} elseif ($ollamaExe) {
    Write-Host "Запускаю Ollama..."
    Start-Process -FilePath $ollamaExe -ArgumentList "serve" -WindowStyle Hidden
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Seconds 1
        try {
            Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 1 | Out-Null
            $ollamaUp = $true
            break
        } catch { }
    }
    if ($ollamaUp) {
        Write-Host "Ollama запущена." -ForegroundColor Green
    } else {
        Write-Host "Ollama не ответила на 127.0.0.1:11434. Чат может не работать." -ForegroundColor Yellow
    }
} else {
    Write-Host "Ollama не найдена. Установите её или запустите вручную — чат работать не будет." -ForegroundColor Yellow
}

if ($ollamaUp) {
    try {
        $tags = Invoke-RestMethod -Uri "http://127.0.0.1:11434/api/tags" -TimeoutSec 3
        $modelNames = @($tags.models | ForEach-Object { $_.name })
        if (-not ($modelNames -contains "qwen3:4b-instruct")) {
            Write-Host "Модель qwen3:4b-instruct не найдена. Выполните: ollama pull qwen3:4b-instruct" -ForegroundColor Yellow
        }
    } catch { }
}

# 2. MCP-сервер
if (Test-Port 8000) {
    Write-Host "MCP-сервер уже слушает порт 8000." -ForegroundColor Green
} else {
    Write-Host "Запускаю MCP-сервер в отдельном окне..."
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoExit", "-Command", "`$env:PYTHONUTF8='1'; & '$python' server.py" `
        -WorkingDirectory $mcpDir `
        -WindowStyle Minimized
    if (Wait-Port 8000 15) {
        Write-Host "MCP-сервер запущен (127.0.0.1:8000)." -ForegroundColor Green
    } else {
        Write-Host "MCP-сервер не начал слушать порт 8000. Проверьте его окно." -ForegroundColor Yellow
    }
}

# 3. Node.js и веб-приложение
$portableNode = "C:\Users\User\AppData\Local\node24"
$npmCmd = Get-Command npm.cmd -ErrorAction SilentlyContinue
$nodeDir = $null
if ($npmCmd) {
    $nodeDir = Split-Path -Parent $npmCmd.Source
} elseif (Test-Path (Join-Path $portableNode "npm.cmd")) {
    $nodeDir = $portableNode
}

if (Test-Port 3000) {
    Write-Host "Веб-приложение уже слушает порт 3000." -ForegroundColor Green
} else {
    if (-not $nodeDir) {
        Write-Host "Не найден Node.js (npm.cmd)." -ForegroundColor Red
        Write-Host "Добавьте Node.js 24 в PATH или проверьте папку $portableNode" -ForegroundColor Yellow
        exit 1
    }
    if (-not (Test-Path (Join-Path $webDir "node_modules\next\package.json"))) {
        Write-Host "Не установлены зависимости сайта (web\node_modules)." -ForegroundColor Red
        Write-Host 'Выполните из корня проекта: $env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"; cd web; npm.cmd install; cd ..' -ForegroundColor Yellow
        exit 1
    }
    $npmPath = Join-Path $nodeDir "npm.cmd"
    Write-Host "Запускаю Next.js в отдельном окне..."
    Start-Process -FilePath "powershell.exe" `
        -ArgumentList "-NoExit", "-Command", "`$env:PATH='$nodeDir;' + `$env:PATH; & '$npmPath' run dev" `
        -WorkingDirectory $webDir `
        -WindowStyle Normal
    if (Wait-Port 3000 45) {
        Write-Host "Веб-приложение запущено (http://localhost:3000)." -ForegroundColor Green
    } else {
        Write-Host "Next.js не начал слушать порт 3000. Проверьте его окно." -ForegroundColor Yellow
    }
}

if (Test-Port 3000) {
    Write-Host "Открываю http://localhost:3000" -ForegroundColor Cyan
    Start-Process "http://localhost:3000"
} else {
    Write-Host "Сайт пока недоступен. Запустите вручную из папки web: npm.cmd run dev" -ForegroundColor Yellow
}
