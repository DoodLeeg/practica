# Веб-ассистент учёта командировок

Учебный проект: панель управления командировками и чат с локальной языковой
моделью. Все данные веб-приложение получает и изменяет через собственный
MCP-сервер на Python; сайт не обращается к базе напрямую.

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

## Запуск

Нужны Python 3.14, Node.js 24 и Ollama с моделью `qwen3:4b-instruct`.

### 1. Зависимости (один раз)

```powershell
cd "C:\Users\User\Documents\Проект по умолчанию"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r mcp-server\requirements.txt

cd web
npm.cmd install
ollama pull qwen3:4b-instruct
```

Если Node.js установлен портативно и его нет в PATH, используйте полный путь к
`npm.cmd` и добавьте каталог Node в PATH:

```powershell
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"
```

### 2. Переменные окружения

```powershell
Copy-Item mcp-server\.env.example mcp-server\.env
Copy-Item web\.env.example web\.env.local
```

В `mcp-server/.env` задайте длинный случайный `MCP_TOKEN`. Тот же токен
пропишите в `web/.env.local`. Сгенерировать токен:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### 3. Запуск

```powershell
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

Скрипт поднимет Ollama (если она не запущена), MCP-сервер на
`127.0.0.1:8000` и Next.js на `localhost:3000`, затем откроет браузер.

Вручную — три терминала:

```powershell
# 1. Ollama
& "$env:LOCALAPPDATA\Programs\Ollama\ollama.exe" serve

# 2. MCP-сервер
cd "C:\Users\User\Documents\Проект по умолчанию"
.\.venv\Scripts\python.exe mcp-server\server.py

# 3. Веб-приложение
cd "C:\Users\User\Documents\Проект по умолчанию\web"
$env:PATH = "C:\Users\User\AppData\Local\node24;$env:PATH"
npm.cmd run dev
```

Проверка MCP-сервера:

```powershell
.\.venv\Scripts\python.exe mcp-server\check.py
```

Ожидаемый результат: `23 проверки, 0 ошибок`.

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

```powershell
# сборка и линтер веб-приложения
cd web
npm.cmd run build
npm.cmd run lint

# приёмочные проверки MCP
cd ..
.\.venv\Scripts\python.exe mcp-server\check.py
```
