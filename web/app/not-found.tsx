import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Страница не найдена</h1>
      <p className="text-sm text-slate-600">
        Возможно, командировка удалена или ссылка указана неверно.
      </p>
      <Link
        href="/trips"
        className="inline-flex min-h-10 items-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700"
      >
        К списку командировок
      </Link>
    </div>
  );
}
