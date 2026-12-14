"""Приёмочный клиент MCP-сервера командировок.

Запуск (сервер уже работает):
    .venv\\Scripts\\python.exe mcp-server\\check.py

Проверяет авторизацию, инструменты, ресурсы, промпты, расчёты и отказы.
Код возврата 0 — все проверки прошли, 1 — есть сбои.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import sys
from pathlib import Path

import httpx2
from dotenv import load_dotenv
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

URL = os.getenv("MCP_URL", "http://127.0.0.1:8000/mcp")
TOKEN = os.getenv("MCP_TOKEN", "")

EXPECTED_TOOLS = {
    "search_trips",
    "get_exchange_rate",
    "create_trip_request",
    "review_trip_request",
    "mark_trip_checkpoint",
    "add_trip_expense",
    "calculate_advance_report",
    "submit_trip_report",
    "cancel_trip",
}

passed = 0
failed = 0


def check(condition: bool, title: str, detail: str = "") -> None:
    global passed, failed
    if condition:
        passed += 1
        print(f"[OK]   {title}")
    else:
        failed += 1
        print(f"[FAIL] {title}" + (f" — {detail}" if detail else ""))


def text_of(result) -> str:
    parts = []
    for item in result.content:
        text = getattr(item, "text", None)
        if text:
            parts.append(text)
    return "\n".join(parts)


def trip_id_from(text: str) -> int:
    match = re.search(r"№(\d+)", text)
    if not match:
        raise AssertionError(f"В ответе нет номера заявки: {text}")
    return int(match.group(1))


async def call(session: ClientSession, name: str, args: dict) -> tuple[bool, str]:
    result = await session.call_tool(name, args)
    return bool(result.is_error), text_of(result)


async def main() -> int:
    if not TOKEN:
        print("Не задан MCP_TOKEN в mcp-server/.env")
        return 1

    # 1. Запрос без токена получает 401 на уровне HTTP.
    probe = {
        "jsonrpc": "2.0",
        "id": 1,
        "method": "initialize",
        "params": {
            "protocolVersion": "2025-06-18",
            "capabilities": {},
            "clientInfo": {"name": "check", "version": "1"},
        },
    }
    async with httpx2.AsyncClient(timeout=httpx2.Timeout(15.0)) as client:
        response = await client.post(
            URL,
            json=probe,
            headers={"Accept": "application/json, text/event-stream"},
        )
    check(response.status_code == 401, "Запрос без токена отклонён (401)",
          f"HTTP {response.status_code}")

    created: list[int] = []
    headers = {"Authorization": f"Bearer {TOKEN}"}
    try:
        async with httpx2.AsyncClient(headers=headers, timeout=httpx2.Timeout(40.0)) as http:
            async with streamable_http_client(URL, http_client=http) as (read, write):
                async with ClientSession(read, write) as session:
                    await session.initialize()

                    tools = await session.list_tools()
                    names = {tool.name for tool in tools.tools}
                    check(names == EXPECTED_TOOLS, "Список из 9 инструментов",
                          f"получено: {sorted(names)}")

                    resources = await session.list_resources()
                    uris = {str(item.uri) for item in resources.resources}
                    check({"trips://list", "destinations://list", "per-diem://norms"} <= uris,
                          "Статические ресурсы на месте", f"получено: {sorted(uris)}")

                    templates = await session.list_resource_templates()
                    template_uris = {t.uri_template for t in templates.resource_templates}
                    check("trips://{trip_id}" in template_uris,
                          "Шаблон ресурса с параметром", f"получено: {template_uris}")

                    prompts = await session.list_prompts()
                    prompt_names = {p.name for p in prompts.prompts}
                    check({"trip_briefing", "trip_report_help"} <= prompt_names,
                          "Промпты с аргументом на месте", f"получено: {prompt_names}")

                    prompt = await session.get_prompt("trip_briefing", {"trip_id": "1"})
                    prompt_text = "\n".join(
                        getattr(getattr(m, "content", None), "text", "")
                        for m in prompt.messages
                    )
                    check("командировке №1" in prompt_text, "Промпт подставляет аргумент")

                    trips = await session.read_resource("trips://list")
                    trips_data = json.loads(trips.contents[0].text)
                    check(trips_data["count"] >= 5, "Ресурс trips://list читается",
                          f"count={trips_data['count']}")

                    destinations = await session.read_resource("destinations://list")
                    dest_data = json.loads(destinations.contents[0].text)
                    check(len(dest_data["destinations"]) == 12,
                          "Ресурс destinations://list читается")

                    norms = await session.read_resource("per-diem://norms")
                    norms_data = json.loads(norms.contents[0].text)
                    check(len(norms_data["norms"]) == 3, "Ресурс per-diem://norms читается")

                    card = await session.read_resource("trips://2")
                    card_data = json.loads(card.contents[0].text)
                    check(card_data["id"] == 2 and card_data["expenses"],
                          "Шаблон trips://{trip_id} отдаёт карточку с расходами")

                    is_error, text = await call(session, "search_trips",
                                                {"query": "Петрова", "limit": 5})
                    check(not is_error and "Петрова" in text and "№2" in text,
                          "search_trips находит командировку", text[:160])

                    is_error, text = await call(session, "get_exchange_rate",
                                                {"currency": "USD"})
                    check(not is_error and "RUB" in text,
                          "get_exchange_rate получает курс из внешнего сервиса", text[:160])

                    # Полный цикл командировки в Казахстан (ставка в KZT).
                    is_error, text = await call(session, "create_trip_request", {
                        "employee_id": 3,
                        "destination_id": 7,
                        "purpose": "Проверка приёмочного клиента",
                        "start_date": "2028-02-01",
                        "end_date": "2028-02-03",
                        "advance_rub": 20000,
                    })
                    check(not is_error and "создана" in text,
                          "create_trip_request создаёт заявку", text[:160])
                    trip_id = trip_id_from(text)
                    created.append(trip_id)

                    is_error, text = await call(session, "review_trip_request", {
                        "trip_id": trip_id, "decision": "approve", "comment": "Проверка",
                    })
                    check(not is_error and "согласована" in text,
                          "review_trip_request согласует заявку", text[:160])

                    is_error, text = await call(session, "mark_trip_checkpoint", {
                        "trip_id": trip_id, "checkpoint": "departure",
                    })
                    check(not is_error and "Отъезд" in text,
                          "mark_trip_checkpoint отмечает отъезд", text[:160])

                    is_error, text = await call(session, "add_trip_expense", {
                        "trip_id": trip_id, "category": "transport",
                        "amount_rub": 4500, "description": "Авиабилеты",
                    })
                    check(not is_error and "добавлен" in text,
                          "add_trip_expense добавляет расход", text[:160])

                    is_error, text = await call(session, "calculate_advance_report",
                                                {"trip_id": trip_id})
                    check(not is_error and "Итого к возмещению" in text and "KZT" in text,
                          "calculate_advance_report считает суточные и курс", text[:200])

                    is_error, text = await call(session, "mark_trip_checkpoint", {
                        "trip_id": trip_id, "checkpoint": "arrival",
                    })
                    check(not is_error and "Приезд" in text,
                          "mark_trip_checkpoint отмечает приезд", text[:160])

                    is_error, text = await call(session, "submit_trip_report",
                                                {"trip_id": trip_id, "comment": "Проверка"})
                    check(not is_error and "завершена" in text,
                          "submit_trip_report завершает командировку", text[:160])

                    is_error, text = await call(session, "calculate_advance_report",
                                                {"trip_id": 9999})
                    check(is_error and "не найдена" in text,
                          "Отказ по несуществующей командировке", text[:160])

                    is_error, text = await call(session, "create_trip_request", {
                        "employee_id": 1,
                        "destination_id": 1,
                        "purpose": "Проверка отмены",
                        "start_date": "2028-03-10",
                        "end_date": "2028-03-09",
                    })
                    check(is_error and "не может быть раньше" in text,
                          "Проверка дат отклоняет перевёрнутый срок", text[:160])

                    is_error, text = await call(session, "create_trip_request", {
                        "employee_id": 1,
                        "destination_id": 1,
                        "purpose": "Проверка отмены",
                        "start_date": "2028-03-10",
                        "end_date": "2028-03-12",
                    })
                    cancel_id = trip_id_from(text)
                    created.append(cancel_id)

                    is_error, text = await call(session, "cancel_trip", {
                        "trip_id": cancel_id, "reason": "Поездка отменена руководителем",
                    })
                    check(not is_error and "отменена" in text,
                          "cancel_trip отменяет командировку", text[:160])

                    is_error, text = await call(session, "cancel_trip", {
                        "trip_id": cancel_id, "reason": "Повторная отмена",
                    })
                    check(is_error and "не подлежит" in text,
                          "Повторная отмена отклоняется", text[:160])

    except Exception as exc:  # noqa: BLE001 — приёмочный клиент печатает причину
        check(False, "Соединение или вызов инструмента", repr(exc)[:300])
    finally:
        # Убираем записи, созданные этим прогоном, чтобы не засорять демо-базу.
        if created:
            try:
                sys.path.insert(0, str(HERE))
                import db

                with db.connect() as conn:
                    placeholders = ",".join("?" for _ in created)
                    conn.execute(
                        f"DELETE FROM trip_expenses WHERE trip_id IN ({placeholders})",
                        created,
                    )
                    conn.execute(
                        f"DELETE FROM trips WHERE id IN ({placeholders})", created
                    )
            except Exception as exc:  # noqa: BLE001
                print(f"[WARN] Не удалось очистить тестовые записи: {exc!r}")

    print(f"\nИтого: {passed} успешно, {failed} сбоев.")
    return 0 if failed == 0 else 1


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
