import Link from "next/link";
import { getWebAppSession } from "@/lib/telegram/webapp-session";
import { TelegramAuthGate } from "../../auth-gate";
import { AdminBack, AdminHeader, AdminEmpty, AdminNotAllowed } from "../_ui";
import { produkteListe } from "@/lib/db/produkte";
import { ProduktRow } from "./produkt-row";
import { ProduktNeuButton } from "./produkt-neu-button";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Товары · Mini-App", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

type StatusFilter = "aktiv" | "entwurf" | "verkauft" | "reserviert" | "archiv";
const STATUS_CHIPS: { value: StatusFilter | ""; label: string }[] = [
  { value: "",            label: "Все" },
  { value: "aktiv",       label: "Активные" },
  { value: "entwurf",     label: "Черновики" },
  { value: "reserviert",  label: "Бронь" },
  { value: "verkauft",    label: "Проданные" },
  { value: "archiv",      label: "Архив" },
];

/* /tg/admin/produkte — Produkt-Liste mit Suche, Status-Filter + Inline-Actions. */
export default async function TgAdminProdukte({
  searchParams,
}: { searchParams: Promise<{ q?: string; status?: string; page?: string; deleted?: string }> }) {
  const session = await getWebAppSession();
  if (!session || session.role !== "admin") {
    return <TelegramAuthGate><AdminNotAllowed /></TelegramAuthGate>;
  }

  const sp = await searchParams;
  const status = (["aktiv", "entwurf", "verkauft", "reserviert", "archiv"].includes(sp.status ?? "")
    ? sp.status
    : undefined) as StatusFilter | undefined;
  const listFilters = status === "archiv" ? { archiv: true, status: undefined } : { status };

  const requestedPage = Number(sp.page ?? 1);
  const initialPage = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, 100000) : 1;
  let page = initialPage;
  let result: Awaited<ReturnType<typeof produkteListe>>;
  try {
    result = await produkteListe({ seite: page, limit: 30, suche: sp.q, ...listFilters });
    // A deletion can remove the last page while the browser still has its URL.
    const lastPage = Math.max(1, result.seiten ?? 1);
    if (page > lastPage) {
      page = lastPage;
      result = await produkteListe({ seite: page, limit: 30, suche: sp.q, ...listFilters });
    }
  } catch {
    return <TelegramAuthGate><main className="p-4">
      <AdminBack /><AdminHeader eyebrow="Каталог" titel="Товары" />
      <div className="tg-editor-card p-4 space-y-3" role="alert">
        <p>Не удалось загрузить товары. Данные не потеряны.</p>
        <Link className="tg-editor-chip inline-flex min-h-11 items-center px-4" href={`/tg/admin/produkte?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(status ? { status } : {}), page: String(page) })}`}>Повторить загрузку</Link>
      </div>
    </main></TelegramAuthGate>;
  }
  const { items, gesamt, seiten } = result;
  const totalPages = Math.max(1, seiten ?? 1);
  const nearbyPages = totalPages <= 7
    ? Array.from({ length: totalPages }, (_, index) => index + 1)
    : [...new Set([1, page - 1, page, page + 1, totalPages])]
      .filter(number => number >= 1 && number <= totalPages)
      .sort((a, b) => a - b);
  const pageNumbers: (number | string)[] = [];
  for (const number of nearbyPages) {
    const previous = pageNumbers.at(-1);
    if (typeof previous === "number" && number - previous === 2) pageNumbers.push(previous + 1);
    else if (typeof previous === "number" && number - previous > 2) pageNumbers.push(`gap-${number}`);
    pageNumbers.push(number);
  }

  // Filter-Chip-Links bauen (Suche beibehalten).
  const chipHref = (s: StatusFilter | "") => {
    const params = new URLSearchParams();
    if (sp.q) params.set("q", sp.q);
    if (s)    params.set("status", s);
    const qs = params.toString();
    return qs ? `/tg/admin/produkte?${qs}` : "/tg/admin/produkte";
  };
  const pageHref = (next: number) => `${chipHref(status ?? "")}${chipHref(status ?? "").includes("?") ? "&" : "?"}page=${next}`;

  return (
    <TelegramAuthGate>
      <main className="p-4 pb-28">
        <AdminBack />
        <AdminHeader eyebrow="✦ Каталог" titel="Товары" sub={`${items.length} из ${gesamt ?? items.length}`} />

        {/* Neuen Entwurf anlegen → Editor */}
        <ProduktNeuButton />
        {sp.deleted === '1' && <p role="status" className="tg-editor-card mb-4 p-4">Товар удалён.</p>}

        {/* Suche (Status bleibt via hidden erhalten) */}
        <form action="/tg/admin/produkte" method="get" className="mb-3">
          {status && <input type="hidden" name="status" value={status} />}
          <input
            type="search"
            name="q"
            aria-label="Поиск товаров"
            defaultValue={sp.q ?? ""}
            placeholder="Поиск по названию / коду…"
            className="tg-editor-control min-h-12 px-4 py-3"
            style={{ fontSize: 16, color: "var(--tg-app-text)" }}
          />
        </form>

        {/* Status-Filter-Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1 mb-4" style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}>
          {STATUS_CHIPS.map(c => {
            const aktiv = (status ?? "") === c.value;
            return (
              <Link
                key={c.value || "all"}
                href={chipHref(c.value)}
                className={`tg-editor-chip min-h-11 shrink-0 inline-flex items-center px-4 py-2 text-sm font-semibold whitespace-nowrap ${aktiv ? "tg-editor-chip--active" : ""}`}
                aria-current={aktiv ? "page" : undefined}
                style={{
                  touchAction: "manipulation",
                }}
              >
                {c.label}
              </Link>
            );
          })}
        </div>

        {items.length === 0 ? (
          <AdminEmpty text="Ничего не найдено." />
        ) : (
          <div className="space-y-3">
            {items.map(p => (
              <ProduktRow
                key={p.id}
                id={p.id}
                name={p.name}
                artikelCode={p.artikel_code}
                preis={Number(p.preis)}
                waehrung={p.waehrung}
                aktiv={p.aktiv}
                lagerbestand={p.lagerbestand}
                bildUrl={p.hauptbild_url}
                verkauft={p.verkauft}
                reserviert={p.reserviert ?? false}
                b2cMode={p.b2c_mode}
                location={p.versandstandort}
                archiv={status === "archiv"}
              />
            ))}
          </div>
        )}
        {(totalPages > 1 || initialPage > 1) && <nav aria-label="Страницы товаров" className="mt-5 flex flex-wrap items-center justify-center gap-2">
          <span className="w-full text-center text-sm">Страница {page} / {totalPages}</span>
          {page > 1 && <Link className="tg-editor-chip inline-flex min-h-11 min-w-11 items-center justify-center px-4" href={pageHref(page - 1)}>Назад</Link>}
          {pageNumbers.map(number => typeof number === "number" ? (
            <Link
              key={number}
              href={pageHref(number)}
              aria-label={`Страница ${number}`}
              aria-current={page === number ? "page" : undefined}
              className={`tg-editor-chip inline-flex min-h-11 min-w-11 items-center justify-center px-3 ${page === number ? "tg-editor-chip--active" : ""}`}
            >{number}</Link>
          ) : <span key={number} aria-hidden="true">…</span>)}
          {page < totalPages && <Link className="tg-editor-chip inline-flex min-h-11 min-w-11 items-center justify-center px-4" href={pageHref(page + 1)}>Далее</Link>}
        </nav>}
      </main>
    </TelegramAuthGate>
  );
}
