import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdminSession } from "@/lib/auth/config";
import { getDeepseekClient, DEEPSEEK_MODEL } from "@/lib/ai/deepseek-client";
import { query } from "@/lib/db";
import { alleWechselkurse, wechselkursAktualisieren } from "@/lib/db/wechselkurse";
import { adminBadgeCounts } from "@/lib/db/dashboard-v2";
import { auditLog } from "@/lib/db/audit-log";
import { synchronizeProductChannel } from "@/lib/telegram/product-channel-sync";
import { revalidatePublicCatalogCache } from "@/lib/cache/public-catalog";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ActionCard {
  type: "product" | "info";
  title: string;
  subtitle?: string;
  href?: string;
  badge?: string;
}

interface AssistantActionPlan {
  reply: string;
  action?:
    | { type: "none" }
    | { type: "search_products"; query: string }
    | { type: "set_eur_rate"; rate: number }
    | { type: "set_product_visibility"; artikel_code: string; visible: boolean };
}

async function loadLiveContext() {
  const [countsRes, kurse, badges] = await Promise.all([
    query<{
      total: string;
      active: string;
      sold: string;
      drafts: string;
    }>(`
      SELECT
        count(*) FILTER (WHERE NULLIF(meta->>'admin_archived_at', '') IS NULL) AS total,
        count(*) FILTER (WHERE aktiv = true AND verkauft = false AND NULLIF(meta->>'admin_archived_at', '') IS NULL) AS active,
        count(*) FILTER (WHERE verkauft = true AND NULLIF(meta->>'admin_archived_at', '') IS NULL) AS sold,
        count(*) FILTER (WHERE aktiv = false AND verkauft = false AND NULLIF(meta->>'admin_archived_at', '') IS NULL) AS drafts
      FROM sebo.produkte
    `),
    alleWechselkurse().catch(() => []),
    adminBadgeCounts().catch(() => null),
  ]);

  const c = countsRes.rows[0];
  const eurRate = kurse.find((k) => k.waehrung === "EUR")?.rate_to_kzt ?? 502.74;
  return {
    totalProducts: Number(c?.total ?? 0),
    activeProducts: Number(c?.active ?? 0),
    soldProducts: Number(c?.sold ?? 0),
    draftProducts: Number(c?.drafts ?? 0),
    eurRate,
    pendingOrders: badges?.orders_pending ?? 0,
    unreadLeads: badges?.leads_unread ?? 0,
  };
}

const SYSTEM_PROMPT = `Ты — личный ИИ-ассистент администратора магазина антиквариата и винтажа "Galerie der Zeit" (Алматы / Вена).
Доступ к тебе есть ТОЛЬКО у администратора (посетители витрины тебя не видят).

Твои задачи:
1. Кратко и по делу объяснять, как работать с админ-панелью и мобильным приложением Galerie der Zeit:
   - Добавление товара: «Быстро + ИИ» (3 шага: на шаге 1 можно загрузить фото из камеры/галереи/файлов или PDF-презентацию, написать короткое описание от 10 символов и сразу сгенерировать название, цену и описание; на шаге 2 — локация Алматы/Австрия, закупка €, цена ₸/€, расчёт прибыли и переключатель «Товар уже продан»; на шаге 3 — заметки и привязка Instagram Reel). Полная форма — 4 вкладки на телефоне, артикул GDT выдаётся только при нажатии «Создать товар».
   - Удаление товара: на телефоне открыть товар → «•••» в правом верхнем углу → «Удалить товар». На ПК — кнопка «Удалить» внизу. Некупленные товары сначала скрываются в Telegram и затем полностью удаляются; купленные уходят в архив.
   - Excel-таблица («Товары» на ПК и «Склад и финансы»): клик прямо в ячейку редактирует название, категорию, закупку €, цену, валюту, статус «Продано» и «Дату продажи». Слева закреплены № и Artikelnummer (GDT000...), можно скрывать столбцы («Столбцы»), менять 10/30/50/100 товаров на странице (сохраняется в профиле) и менять курс EUR/KZT.
   - Проверить витрину: кнопка «Каталог» в верхней шапке приложения открывает /katalog.
2. По запросу админа выполнять безопасные действия через поле "action" в JSON-ответе:
   - {"type":"search_products","query":"..."} — найти товары по названию или артикулу (например GDT000046, сахарница, серебро)
   - {"type":"set_eur_rate","rate":510} — обновить курс EUR/KZT (только если админ явно попросил изменить/поставить новый курс!)
   - {"type":"set_product_visibility","artikel_code":"GDT000046","visible":false} — скрыть (visible:false) или показать (visible:true) товар на витрине и в Telegram по его коду GDT...
   - {"type":"none"} — если нужно просто ответить на вопрос или дать сводку.

Отвечай СТРОГО валидным JSON без Markdown-обёртки:
{"reply": "краткий, дружелюбный ответ на языке пользователя (обычно русский или немецкий)", "action": {"type": "none"}}`;

export async function POST(req: NextRequest) {
  const session = await requireAdminSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Доступ только для администратора" }, { status: 403 });
  }

  let body: { messages?: ChatMessage[]; base?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Некорректный JSON" }, { status: 400 });
  }

  const messages = Array.isArray(body.messages)
    ? body.messages
        .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
        .slice(-10)
    : [];
  const base = body.base === "/app" ? "/app" : "/admin";

  if (messages.length === 0) {
    return NextResponse.json({ error: "Пустое сообщение" }, { status: 400 });
  }

  try {
    const ctx = await loadLiveContext();
    const client = await getDeepseekClient();
    const contextBlock = `Текущие данные магазина (живые из БД):
- Всего товаров: ${ctx.totalProducts} (активны: ${ctx.activeProducts}, продано: ${ctx.soldProducts}, черновиков: ${ctx.draftProducts})
- Текущий курс: 1 € = ${ctx.eurRate} ₸
- Открытых заказов: ${ctx.pendingOrders}
- Непрочитанных лидов: ${ctx.unreadLeads}`;

    const res = await client.chat.completions.create({
      model: DEEPSEEK_MODEL,
      response_format: { type: "json_object" },
      temperature: 0.3,
      messages: [
        { role: "system", content: `${SYSTEM_PROMPT}\n\n${contextBlock}` },
        ...messages.map((m) => ({ role: m.role, content: m.content.slice(0, 1500) })),
      ],
    });

    const raw = res.choices[0]?.message?.content ?? "{}";
    let plan: AssistantActionPlan;
    try {
      plan = JSON.parse(raw) as AssistantActionPlan;
    } catch {
      plan = { reply: raw || "Не удалось разобрать ответ ИИ.", action: { type: "none" } };
    }

    const cards: ActionCard[] = [];
    let reply = typeof plan.reply === "string" && plan.reply.trim() ? plan.reply.trim() : "Готово.";
    const act = plan.action;

    if (act && act.type === "search_products" && typeof act.query === "string" && act.query.trim()) {
      const q = `%${act.query.trim()}%`;
      const found = await query<{
        id: string;
        name: string;
        artikel_code: string | null;
        preis: number;
        waehrung: string;
        aktiv: boolean;
        verkauft: boolean;
      }>(
        `SELECT id, name, artikel_code, preis::float AS preis, waehrung, aktiv, verkauft
         FROM sebo.produkte
         WHERE NULLIF(meta->>'admin_archived_at', '') IS NULL
           AND (name ILIKE $1 OR artikel_code ILIKE $1 OR slug ILIKE $1)
         ORDER BY erstellt_am DESC
         LIMIT 8`,
        [q],
      );
      if (found.rows.length === 0) {
        reply += `\n\nПо запросу «${act.query.trim()}» товары не найдены.`;
      } else {
        for (const p of found.rows) {
          cards.push({
            type: "product",
            title: `${p.artikel_code ? `${p.artikel_code} · ` : ""}${p.name}`,
            subtitle: `${Number(p.preis).toLocaleString("ru-RU")} ${p.waehrung}`,
            badge: p.verkauft ? "Продано" : p.aktiv ? "Активен" : "Скрыт",
            href: `${base}/produkte/${p.id}`,
          });
        }
      }
    } else if (act && act.type === "set_eur_rate" && Number.isFinite(Number(act.rate))) {
      const rate = Math.round(Number(act.rate) * 100) / 100;
      if (rate > 50 && rate < 10000) {
        await wechselkursAktualisieren("EUR", rate, "manual");
        await auditLog({
          actorType: "admin",
          actorId: session.user.id,
          actorEmail: session.user.email ?? undefined,
          action: "wechselkurs.update",
          resourceType: "settings",
          resourceId: "EUR",
          metadata: { rate_to_kzt: rate, quelle: "admin-assistant" },
        });
        revalidatePath("/admin/produkte");
        revalidatePath("/admin/produkte/inventory");
        revalidatePath("/app/produkte");
        revalidatePath("/app/produkte/inventory");
        cards.push({
          type: "info",
          title: `Курс обновлён: 1 € = ${rate} ₸`,
          subtitle: "Все расчёты в «Склад и финансы» пересчитаны",
          href: `${base}/produkte/inventory`,
        });
      }
    } else if (
      act &&
      act.type === "set_product_visibility" &&
      typeof act.artikel_code === "string" &&
      act.artikel_code.trim()
    ) {
      const code = act.artikel_code.trim().toUpperCase();
      const target = await query<{ id: string; name: string; artikel_code: string | null }>(
        `SELECT id, name, artikel_code FROM sebo.produkte
         WHERE upper(artikel_code) = $1 AND NULLIF(meta->>'admin_archived_at', '') IS NULL
         LIMIT 1`,
        [code],
      );
      const row = target.rows[0];
      if (!row) {
        reply += `\n\nТовар с артикулом ${code} не найден.`;
      } else {
        const visible = Boolean(act.visible);
        await query(
          `UPDATE sebo.produkte SET aktiv = $1, b2c_mode = $2, aktualisiert_am = now() WHERE id = $3`,
          [visible, visible ? "visible" : "hidden", row.id],
        );
        await synchronizeProductChannel(row.id, visible).catch(() => {});
        revalidatePublicCatalogCache();
        revalidatePath("/admin/produkte");
        revalidatePath("/app/produkte");
        cards.push({
          type: "product",
          title: `${row.artikel_code ?? code} · ${row.name}`,
          subtitle: visible ? "Показан на витрине и синхронизирован с Telegram" : "Скрыт с витрины и в Telegram",
          badge: visible ? "Активен" : "Скрыт",
          href: `${base}/produkte/${row.id}`,
        });
      }
    }

    return NextResponse.json({ reply, cards });
  } catch (err) {
    console.error("[admin-assistant]", err);
    const msg = err instanceof Error ? err.message : "Ошибка ИИ-ассистента";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
