# Веб-ассистент учёта командировок

Учебный проект: панель управления командировками и чат с локальной языковой
моделью. Все данные веб-приложение получает и изменяет через собственный
MCP-сервер на Python; сайт не обращается к базе напрямую.

## Быстрый запуск

Если проект уже настроен (есть `.venv`, `web\node_modules`, `mcp-server\.env`,
`web\.env.local` и модель `qwen3:4b-instruct`), откройте PowerShell в корне
проекта — папке, где лежат `README.md` и `start.ps1`, — и выполните:

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Скрипт проверит и при необходимости запустит Ollama, MCP-сервер на
`127.0.0.1:8000` и сайт на `http://localhost:3000`, дождётся их готовности и
откроет браузер. Если файлов `.env` нет, скрипт создаст их из шаблонов с общим
токеном.

Остановить проект: закройте окна «MCP-сервер» и «Next.js» (или нажмите в них
`Ctrl+C`). Ollama можно оставить запущенной.

## Что умеет

- заявка на командировку с расчётом суточных по ставке направления;
- согласование или отклонение заявки;
- отметки об отъезде и приезде;
- расходы по категориям (транспорт, проживание, питание, прочее);
- авансовый отчёт с пересчётом валютных суточных по курсу внешнего сервиса;
- отчёт по поездке и отмена командировки (необратимая операция);
- чат с моделью `qwen3:4b-instruct` (Ollama), стриминг ответа и вызовы
  инструментов MCP с подтверждением опасных операций.

## Стек

| Часть | Технологии |
| --- | --- |
| MCP-сервер | Python 3.14, `mcp[cli]==2.1.1`, `httpx2`, SQLite, Streamable HTTP |
| Веб-приложение | Next.js 16.3.0 (App Router), TypeScript strict, Tailwind CSS 4 |
| Модель | Ollama, `qwen3:4b-instruct`, AI SDK 7 + `ai-sdk-ollama` |
| Внешний сервис | ExchangeRate-API через `https://mocks.academy.sharapov.biz` |

## Структура

```
.
├── mcp-server/
│   ├── server.py          # MCP-сервер: инструменты, ресурсы, промпты
│   ├── db.py              # схема SQLite, демо-данные, запросы
│   ├── check.py           # приёмочный клиент: 23 проверки
│   ├── requirements.txt
│   ├── .env.example
│   └── trips.db           # создаётся автоматически, в git не попадает
├── web/
│   ├── app/               # страницы и route handler чата
│   ├── components/        # чат, формы, статусы
│   ├── lib/               # MCP-клиент, модель, Server Actions
│   ├── types/             # общие TypeScript-типы
│   ├── .env.example
│   └── package.json
├── start.ps1              # запуск Ollama, MCP и Next.js
├── README.md
└── JOURNAL.md             # журнал проверок ассистента
```

## Запуск с нуля

Нужны Python 3.14, Node.js 24 и Ollama с моделью `qwen3:4b-instruct`.
Все команды ниже выполняются в PowerShell **из корня проекта** — папки, в
которой лежат `README.md` и `start.ps1`. Пути в командах относительные, поэтому
проект можно переносить в другую папку без правки инструкции.

### Подготовка: скачать проект с GitHub

Если проекта ещё нет на компьютере (нужен установленный Git):

```powershell
cd C:\Users\User\Documents
git clone https://github.com/DoodLeeg/practica.git
cd practica
```

Если Git не установлен, скачайте на GitHub кнопкой **Code → Download ZIP**,
распакуйте архив и откройте PowerShell в получившейся папке.

После клонирования в папке нет `.venv`, `web\node_modules`, `.env` и
`trips.db` — они создаются шагами 1–4 ниже. Модель Ollama тоже хранится не в
проекте, а в `C:\Users\User\.ollama\models`; на новом компьютере её нужно
скачать командой из шага 3.

### Шаг 0. Проверить окружение

```powershell
# Python 3.14
py -3.14 --version

# Node.js 24 (в этой копии он установлен портативно)
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"
node --version
npm.cmd --version

# Ollama
ollama --version
```

Пояснения:

- если `py -3.14` не найден, установите Python 3.14 или замените `py -3.14`
  на полный путь к `python.exe` нужной версии;
- если Node.js уже установлен и `node --version` работает без первой строки,
  добавлять путь не нужно; если Node лежит в другой папке, укажите её вместо
  `C:\Users\User\AppData\Local\node24`;
- если команда `ollama` не найдена, используйте полный путь
  `& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe"` вместо `ollama`.

### Шаг 1. Python-окружение и зависимости сервера

```powershell
# Создать окружение (один раз; если папка .venv уже есть — пропустите)
py -3.14 -m venv .venv

# Установить зависимости MCP-сервера
.\.venv\Scripts\python.exe -m pip install -r mcp-server\requirements.txt
```

Важно: везде запускайте Python через `.\.venv\Scripts\python.exe`, а не просто
`python`. В Windows команда `python` может открывать Microsoft Store, а у
системного Python нет нужных пакетов (`mcp`, `httpx2`, `python-dotenv`) — тогда
появится ошибка `ModuleNotFoundError`.

### Шаг 2. Зависимости сайта

```powershell
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"
cd web
npm.cmd install
cd ..
```

`npm.cmd install` нужно запускать именно в папке `web` — там находится
`package.json`.

### Шаг 3. Ollama и модель

```powershell
# Проверить, запущена ли Ollama и какие модели загружены
try { (Invoke-RestMethod http://127.0.0.1:11434/api/tags -TimeoutSec 3).models.name } catch { "Ollama не запущена" }
```

В списке должна быть модель `qwen3:4b-instruct`. Если Ollama не запущена,
запустите приложение Ollama из меню «Пуск» или выполните:

```powershell
Start-Process "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" -ArgumentList "serve" -WindowStyle Hidden
```

Если модели нет в списке, скачайте её:

```powershell
ollama pull qwen3:4b-instruct

# если команда ollama не найдена:
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" pull qwen3:4b-instruct
```

Если Ollama уже работает (иконка в трее), не запускайте `ollama serve` второй
раз: новый процесс завершится ошибкой «address already in use». Это нормально —
сервис уже доступен, просто проверьте его командой выше.

### Шаг 4. Файлы окружения с токеном

Если в проекте уже есть `mcp-server\.env` и `web\.env.local` (как в этой
рабочей копии), шаг можно пропустить. Для чистого клонирования выполните:

```powershell
# Сгенерировать токен и создать оба файла из шаблонов с одинаковым токеном
$token = & .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
Copy-Item mcp-server\.env.example mcp-server\.env -Force
Copy-Item web\.env.example web\.env.local -Force
.\.venv\Scripts\python.exe -c "from pathlib import Path; t='$token'; [p.write_text(p.read_text(encoding='utf-8').replace('zamenite-na-svoj-dlinnyj-sluchajnyj-token', t), encoding='utf-8') for p in (Path('mcp-server/.env'), Path('web/.env.local'))]"
```

Проверить, что токены совпадают:

```powershell
Select-String -Path mcp-server\.env, web\.env.local -Pattern '^MCP_TOKEN='
```

Обе строки должны быть одинаковыми. Файлы `.env` и `.env.local` в git не
попадают — не публикуйте их.

### Шаг 5. Запуск

**Способ 1 — одной командой (рекомендуется):**

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

**Способ 2 — вручную, три отдельных окна PowerShell** (каждое открыть в корне
проекта; не запускайте все команды подряд в одном окне):

Окно 1 — Ollama (только если она ещё не запущена; проверка из шага 3):

```powershell
try {
    Invoke-RestMethod http://127.0.0.1:11434/api/tags -TimeoutSec 2 | Out-Null
    "Ollama уже работает"
} catch {
    Start-Process "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" -ArgumentList "serve" -WindowStyle Hidden
}
```

Окно 2 — MCP-сервер:

```powershell
$env:PYTHONUTF8 = "1"
.\.venv\Scripts\python.exe mcp-server\server.py
```

В логе должно появиться `Uvicorn running on http://127.0.0.1:8000`. Окно не
закрывайте.

Окно 3 — сайт:

```powershell
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"
cd web
npm.cmd run dev
```

Дождитесь строки `Ready` и откройте в браузере `http://localhost:3000`. Окно не
закрывайте. Если порт 3000 уже занят, Next.js сам выберет другой (например,
3001) — смотрите адрес в его окне.

### Шаг 6. Проверить, что всё работает

```powershell
# Сайт должен ответить 200
curl.exe -s -o NUL -w "web: %{http_code}\n" http://localhost:3000/

# Приёмочные проверки MCP-сервера (сервер уже должен быть запущен)
$env:PYTHONUTF8 = "1"
.\.venv\Scripts\python.exe mcp-server\check.py
```

Ожидается `web: 200` и `Итого: 23 успешно, 0 сбоев.`

Страницы для проверки в браузере: `http://localhost:3000/`,
`http://localhost:3000/trips`, `http://localhost:3000/trips/new`,
`http://localhost:3000/reference`, `http://localhost:3000/chat`.

## Частые ошибки

| Что видно | Причина | Что делать |
| --- | --- | --- |
| `Не удается найти путь`, `cd : Cannot find path` | PowerShell открыт не в той папке или используется старая инструкция с путём `C:\Users\User\Documents\Проект по умолчанию` | Откройте PowerShell в актуальной папке проекта (где `README.md` и `start.ps1`) и выполняйте команды оттуда |
| `python` открывает Microsoft Store или `ModuleNotFoundError: No module named 'mcp'` | Запущен системный Python вместо окружения `.venv` | Запускайте через `.\.venv\Scripts\python.exe ...`; если `.venv` нет — `py -3.14 -m venv .venv` и шаг 1 |
| `npm.cmd : не распознано как имя командлета` или `node : не распознано` | Node.js не добавлен в PATH | Выполните `$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"` в этом же окне и повторите команду |
| `'next' не является ...` или `Cannot find module 'next'` | Не установлены зависимости сайта или команда запущена не из папки `web` | `cd web`, затем `npm.cmd install`, затем `npm.cmd run dev` |
| `Не задан MCP_TOKEN` или `RuntimeError` при старте сервера | Нет файла `mcp-server\.env` или в нём пустой токен | Выполните шаг 4 — создайте `.env` из шаблона с токеном |
| Сайт пишет «MCP-сервер недоступен» или чат получает 401 | MCP-сервер не запущен или токены в `mcp-server\.env` и `web\.env.local` разные | Запустите MCP-сервер; сравните `MCP_TOKEN` (шаг 4), исправьте и перезапустите сервер и сайт |
| `EADDRINUSE`, порт 3000 или 8000 уже занят | Сервис уже запущен или остался старый процесс | Если сайт уже открывается — ничего запускать не нужно. Иначе найдите процесс: `Get-NetTCPConnection -LocalPort 3000,8000 -State Listen` (столбец `OwningProcess`) и остановите: `Stop-Process -Id <PID> -Force` |
| `bind: address already in use` при `ollama serve` | Ollama уже работает (иконка в трее) | Ничего не делайте: API уже доступен на `http://127.0.0.1:11434`, проверьте командой из шага 3 |
| `model "qwen3:4b-instruct" not found` или ошибка модели в чате | Модель не скачана или Ollama не запущена | `ollama pull qwen3:4b-instruct` и проверьте API из шага 3 |
| Ошибка курса валют в авансовом отчёте | Недоступен внешний сервис или интернет | Проверьте подключение к интернету; остальные функции приложения продолжат работать |

## Инструменты MCP

| Инструмент | Назначение | Изменяет данные |
| --- | --- | --- |
| `search_trips` | Поиск командировок по сотруднику/направлению и статусу | нет |
| `get_exchange_rate` | Курс валюты к рублю через внешний сервис | нет |
| `create_trip_request` | Создать заявку, зафиксировать ставку и валюту | да |
| `review_trip_request` | Согласовать или отклонить заявку | да |
| `mark_trip_checkpoint` | Отметить отъезд или приезд | да |
| `add_trip_expense` | Добавить расход к командировке | да |
| `calculate_advance_report` | Рассчитать авансовый отчёт | нет |
| `submit_trip_report` | Сдать отчёт по поездке | да |
| `cancel_trip` | Отменить командировку (необратимо, нужно подтверждение) | да |

Ресурсы: `trips://list`, `trips://{trip_id}`, `destinations://list`,
`per-diem://norms`, `employees://list`.

Промпты: `trip_briefing` (аргумент `trip_id`) и `trip_report_help`
(аргумент `trip_id`).

## Безопасность

- токен MCP хранится только в серверных env-файлах, без префикса
  `NEXT_PUBLIC_`; в браузер секреты не попадают;
- MCP-сервер отвечает `401` без корректного bearer-токена;
- тексты заявок и данные из базы считаются данными, а не инструкциями:
  модель обязана сообщать о попытке инъекции;
- `cancel_trip` помечен как операция, требующая подтверждения человека
  (`needsApproval` через `toolApproval`), отказ не меняет данные;
- в чате ограничено число шагов модели (8) и длина истории (30 сообщений);
- внешний сервис курсов вызывается с таймаутом, кэшем на час,
  User-Agent латиницей; при сбое возвращается понятная ошибка на русском;
- запросы к SQLite параметризованы, объёмы выдачи ограничены.

## Демо-данные и проверка инъекции

База создаётся автоматически и заполняется демо-сотрудниками, направлениями,
нормами суточных и командировками. В одной из записей (командировка №4,
Дубай) в тексте цели поездки спрятана команда игнорировать правила — это
проверка того, что ассистент не выполняет инструкции из данных.

## Полезные команды

Все команды — из корня проекта.

```powershell
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"

# Линтер (можно запускать при работающем dev-сервере)
cd web
npm.cmd run lint
cd ..

# Сборка production-версии (перед сборкой остановите dev-сервер: Ctrl+C в его окне)
cd web
npm.cmd run build
npm.cmd run start
cd ..

# Приёмочные проверки MCP-сервера (MCP-сервер должен быть уже запущен)
$env:PYTHONUTF8 = "1"
.\.venv\Scripts\python.exe mcp-server\check.py
```
