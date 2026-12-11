import { query } from "@/lib/db";
import { getDeepseekClient, DEEPSEEK_MODEL } from "@/lib/ai/deepseek-client";
import { sendMessage } from "@/lib/telegram/client";
import { rateLimitAsync } from "@/lib/utils/rate-limit";

const SYSTEM = `Ты помощник по контенту Galerie der Zeit. Обсуждай с администратором идеи и тему недели.
Аудитория: женщины Казахстана; язык публикаций русский. Винтаж, украшения, часы, посуда, поиск по запросу и доставка в Казахстан. Цель — узнаваемость. Ежедневные stories, несколько reels при наличии предметов; Instagram, TikTok, Telegram и WhatsApp. Автор говорит сам, в центре кадра предмет. Тон тёплый и элегантный. Не упоминай религии. Не выдумывай цену, возраст, материал, происхождение, наличие, статистику или результаты исследования; отмечай непроверенные сведения. Не утверждай, что создал, отправил или опубликовал файл. Отвечай кратко, на языке администратора.`;

interface Context { adminId: string; chatId: number; botToken: string; messageId: number; text: string }

/** Returns true only when the private, verified admin message belongs to this workflow. */
export async function handleContentAgent(ctx: Context): Promise<boolean> {
  const command = ctx.text.trim();
  if (/^\/content_status(?:@\w+)?$/i.test(command)) {
    const result = await query<{ status: string; uncertain: string; sent: string }>(`SELECT j.status,
      (SELECT count(*)::text FROM sebo.content_agent_deliveries d WHERE d.job_id=j.id AND d.status IN ('sending','uncertain')) AS uncertain,
      (SELECT count(*)::text FROM sebo.content_agent_deliveries d WHERE d.job_id=j.id AND d.status='sent') AS sent
      FROM sebo.content_agent_jobs j WHERE j.admin_id=$1 ORDER BY j.created_at DESC LIMIT 1`, [ctx.adminId]);
    const job = result.rows[0];
    await sendMessage(ctx.botToken, ctx.chatId, job
      ? `Последний отчёт: ${job.status}. Отправлено файлов: ${job.sent}. Не подтверждены доставки: ${job.uncertain}.`
      : "Запросов на отчёт пока нет.");
    return true;
  }
  const planCommand = command.match(/^\/content_(plan|test)(?:@\w+)?(?:\s+([\s\S]+))?$/i);
  if (planCommand) {
    const topic = planCommand[2]?.trim();
    if (!topic || topic.length > 1000) {
      await sendMessage(ctx.botToken, ctx.chatId, "Укажите тему после команды: /content_plan винтажные кольца");
      return true;
    }
    if (!process.env.APIFY_TOKEN || !process.env.APIFY_TASK_ID) {
      await sendMessage(ctx.botToken, ctx.chatId, "Отчёт пока не настроен: администратору нужно проверить Apify.");
      return true;
    }
    const test = planCommand[1].toLowerCase() === "test";
    await query(`INSERT INTO sebo.content_agent_jobs (admin_id, telegram_message_id, topic, recipient_admin_id)
      VALUES ($1,$2,$3,$4) ON CONFLICT (admin_id,telegram_message_id) DO NOTHING`, [ctx.adminId, ctx.messageId, topic, test ? ctx.adminId : null]);
    await sendMessage(ctx.botToken, ctx.chatId, test
      ? "Тестовый запрос принят. Исследование может быть платным; отчёт будет отправлен только вам."
      : "Запрос принят. Исследование может быть платным; готовый отчёт будет отправлен администраторам.");
    return true;
  }
  const isStart = /^\/content(?:@\w+)?$/i.test(command);
  const isStop = /^\/content_stop(?:@\w+)?$/i.test(command);
  if (isStart || isStop) {
    await query(`INSERT INTO sebo.content_agent_sessions (admin_id, active) VALUES ($1,$2)
      ON CONFLICT (admin_id) DO UPDATE SET active=EXCLUDED.active, updated_at=now()`, [ctx.adminId, isStart]);
    await sendMessage(ctx.botToken, ctx.chatId, isStart
      ? "Контент-диалог включён. Напишите тему или идею. Завершить: /content_stop. История сохраняется."
      : "Контент-диалог завершён. Вернуться: /content.");
    return true;
  }
  if (command.startsWith("/")) return false;
  const active = await query<{ active: boolean }>("SELECT active FROM sebo.content_agent_sessions WHERE admin_id=$1", [ctx.adminId]);
  if (!active.rows[0]?.active) return false;
  if (command.length > 3000) {
    await sendMessage(ctx.botToken, ctx.chatId, "Сообщение слишком длинное. Напишите до 3000 символов.");
    return true;
  }
  if (!(await rateLimitAsync(`content-agent:${ctx.adminId}`, 12, 60_000)).erlaubt) {
    await sendMessage(ctx.botToken, ctx.chatId, "Слишком много сообщений. Попробуйте через минуту.");
    return true;
  }
  const inserted = await query<{ id: number }>(`INSERT INTO sebo.content_agent_messages (admin_id,telegram_message_id,role,content)
    VALUES ($1,$2,'user',$3) ON CONFLICT (admin_id,telegram_message_id) DO NOTHING RETURNING id`, [ctx.adminId, ctx.messageId, command]);
  if (!inserted.rows.length) return true;
  try {
    const history = await query<{ role: "user" | "assistant"; content: string }>(
      "SELECT role,content FROM (SELECT id,role,content FROM sebo.content_agent_messages WHERE admin_id=$1 ORDER BY id DESC LIMIT 20) h ORDER BY id", [ctx.adminId]);
    const client = await getDeepseekClient();
    const result = await client.chat.completions.create({ model: DEEPSEEK_MODEL, max_tokens: 700,
      messages: [{ role: "system", content: SYSTEM }, ...history.rows] }, { timeout: 20_000, maxRetries: 0 });
    const answer = result.choices[0]?.message?.content?.trim();
    if (!answer) throw new Error("Empty response");
    await query("INSERT INTO sebo.content_agent_messages (admin_id,role,content) VALUES ($1,'assistant',$2)", [ctx.adminId, answer.slice(0, 3500)]);
    await sendMessage(ctx.botToken, ctx.chatId, answer.slice(0, 3500));
  } catch {
    await sendMessage(ctx.botToken, ctx.chatId, "Не удалось получить ответ. Попробуйте отправить сообщение ещё раз.").catch(() => {});
  }
  return true;
}
