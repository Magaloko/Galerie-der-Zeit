import {
  downloadTelegramFile,
  editMessageText,
  getFile,
  sendMessage,
  type InlineKeyboardButton,
  type InlineKeyboardMarkup,
  type TelegramVideo,
} from "@/lib/telegram/client";
import {
  instagramKategorienAlle,
  instagramKategorienPublic,
  instagramPostAktualisieren,
  instagramPostById,
  instagramPostByShortcode,
  instagramPostErstellen,
  instagramPostKanalMarkieren,
  instagramPostLoeschen,
  type InstagramKategorie,
  type InstagramPost,
} from "@/lib/db/instagram-archive";
import { auditLog } from "@/lib/db/audit-log";
import { bildVerarbeiten } from "@/lib/storage/upload";
import { broadcastDirectVideoInKanal, broadcastInstagramInKanal } from "@/lib/telegram/neuheiten";
import { fetchInstagramAutoPreview, resolveInstagramShareUrl } from "@/lib/telegram/instagram-preview";
import { customerNavigation } from "@/lib/telegram/rich-messages";
import { escapeHtml } from "@/lib/utils/escape-html";
import {
  extractInstagramShareUrl,
  extractInstagramUrl,
  instagramShortcode,
  parseInstagramBotMessage,
} from "@/lib/utils/instagram";
import { buildInstagramCategoryTree } from "@/lib/utils/instagram-categories";

/* ──────────────────────────────────────────────────────────────────────────
 * Telegram Bot — Instagram Link-Intake & Bibliotheks-Navigation (Weg C)
 *
 * Admin schickt einen Instagram-Link (Text oder Foto+Caption) an den Bot:
 *   1. Neuer Post wird zunächst als versteckter Entwurf (aktiv=false) angelegt.
 *   2. Bot antwortet mit Kategorie-Buttons (2 pro Zeile).
 *   3. 1 Tippen auf eine Kategorie setzt kategorie_id + aktiv=true (live!).
 *   4. Cover-Foto kann direkt mitgeschickt ODER als Reply auf die Bot-Nachricht
 *      nachgereicht werden.
 *
 * Callback-Protokoll (alle <= 50 Bytes, sicher unter Telegrams 64-Byte-Limit):
 *   - igc:<uuid>:<katId>  → Kategorie setzen + aktiv=true (veröffentlichen)
 *   - igch:<uuid>         → Kategorie-Auswahl erneut öffnen
 *   - igv:<uuid>:0|1      → Ausblenden (0) / Einblenden (1)
 *   - igk:<uuid>          → In Telegram-Kanal teilen
 *   - igd:<uuid>          → Aus Archiv löschen
 * ────────────────────────────────────────────────────────────────────────── */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_COVER_BYTES = 10 * 1024 * 1024;
const TYP_LABEL: Record<string, string> = { reel: "Reel", tv: "IGTV", p: "Пост" };

interface TgPhotoSize {
  file_id: string;
  width: number;
  height: number;
  file_size?: number;
}

export interface InstagramIntakeOpts {
  botToken: string;
  chatId: number;
  siteBase: string;
  text: string;
  photos?: TgPhotoSize[] | null;
  video?: TelegramVideo | null;
  messageThreadId?: number;
}

export interface InstagramCoverReplyOpts {
  botToken: string;
  chatId: number;
  siteBase: string;
  replyToText: string;
  photos: TgPhotoSize[];
  messageThreadId?: number;
}

export interface InstagramVideoReplyOpts {
  botToken: string;
  chatId: number;
  siteBase: string;
  replyToText: string;
  video: TelegramVideo;
  messageThreadId?: number;
}

export interface DirectVideoPromptOpts {
  botToken: string;
  chatId: number;
  messageId: number;
  caption?: string | null;
  messageThreadId?: number;
}

export interface DirectVideoCallbackOpts {
  botToken: string;
  chatId: number;
  messageId: number;
  data: string;
  replyToVideoFileId?: string | null;
  replyToCaption?: string | null;
  messageThreadId?: number;
}

export interface InstagramCallbackOpts {
  botToken: string;
  chatId: number;
  messageId: number;
  siteBase: string;
  data: string;
  messageThreadId?: number;
}

export function isInstagramCallbackData(data: string): boolean {
  return /^(?:igc|igp|igch|igv|igk|igd|igr):/.test(data);
}

export function isDirectVideoCallbackData(data: string): boolean {
  return data === "igvid:pub" || data === "igvid:cancel";
}

/** Lädt das größte Foto aus einer Telegram-Nachricht und verarbeitet es über unsere Bildpipeline. */
async function uploadTelegramCover(botToken: string, photos: TgPhotoSize[]): Promise<string | null> {
  const best = [...photos].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!best) return null;
  if ((best.file_size ?? 0) > MAX_COVER_BYTES) {
    throw new Error("Фото слишком большое (макс. 10 МБ).");
  }
  const info = await getFile(botToken, best.file_id);
  if (!info.file_path) throw new Error("Не удалось получить файл из Telegram.");
  const buffer = await downloadTelegramFile(botToken, info.file_path);
  if (buffer.byteLength > MAX_COVER_BYTES) {
    throw new Error("Фото слишком большое (макс. 10 МБ).");
  }
  const bild = await bildVerarbeiten(new File([new Uint8Array(buffer)], "ig-cover.jpg", { type: "image/jpeg" }));
  return bild.url_medium ?? bild.url;
}

function buildCategoryPickerKeyboard(
  postId: string,
  kategorien: InstagramKategorie[],
  siteBase: string,
): InlineKeyboardMarkup {
  const groups = buildInstagramCategoryTree(kategorien.filter(k => k.aktiv));
  const buttons: InlineKeyboardButton[] = [];
  for (const g of groups) {
    if (g.children.length > 0 && g.id !== null) {
      buttons.push({ text: `📁 ${g.name} ›`, callback_data: `igp:${postId}:${g.id}` });
    } else if (g.id !== null) {
      buttons.push({ text: `📁 ${g.name}`, callback_data: `igc:${postId}:${g.id}` });
    } else {
      for (const ch of g.children) {
        buttons.push({ text: `📂 ${ch.name}`, callback_data: `igc:${postId}:${ch.id}` });
      }
    }
  }
  const rows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < buttons.length; i += 2) {
    rows.push(buttons.slice(i, i + 2));
  }
  rows.push([
    { text: "✏️ В Mini-App", web_app: { url: `${siteBase}/tg/admin/instagram` } },
    { text: "🗑 Удалить", callback_data: `igd:${postId}` },
  ]);
  return { inline_keyboard: rows };
}

function buildSubcategoryPickerKeyboard(
  postId: string,
  parentId: number,
  parentName: string,
  children: Array<{ id: number; label: string }>,
): InlineKeyboardMarkup {
  const rows: InlineKeyboardButton[][] = [];
  for (let i = 0; i < children.length; i += 2) {
    rows.push(
      children.slice(i, i + 2).map(ch => ({
        text: `📂 ${ch.label}`,
        callback_data: `igc:${postId}:${ch.id}`,
      })),
    );
  }
  rows.push([
    { text: `✓ Просто «${parentName}»`, callback_data: `igc:${postId}:${parentId}` },
    { text: "← Назад", callback_data: `igch:${postId}` },
  ]);
  return { inline_keyboard: rows };
}

function buildPublishedActionsKeyboard(post: InstagramPost, siteBase: string): InlineKeyboardMarkup {
  const needsCover = !post.thumbnail_url && !post.produkt_bild_url;
  return {
    inline_keyboard: [
      [
        { text: "📂 Сменить категорию", callback_data: `igch:${post.id}` },
        { text: post.kanal_gepostet_am ? "📣 Повторно в канал" : "📣 В канал", callback_data: `igk:${post.id}` },
      ],
      [
        { text: post.aktiv ? "🙈 Скрыть" : "👁 Показать", callback_data: `igv:${post.id}:${post.aktiv ? "0" : "1"}` },
        { text: "✏️ В Mini-App", web_app: { url: `${siteBase}/tg/admin/instagram` } },
      ],
      [
        ...(needsCover ? [{ text: "🔄 Загрузить обложку", callback_data: `igr:${post.id}` }] : []),
        { text: "🗑 Удалить", callback_data: `igd:${post.id}` },
      ],
    ],
  };
}

function formatPostSummary(
  post: InstagramPost,
  opts: { heading: string; note?: string | null; coverHint?: boolean },
): string {
  const typLabel = TYP_LABEL[post.typ] ?? post.typ;
  const lines: string[] = [opts.heading, ""];
  lines.push(`Тип: <b>${escapeHtml(typLabel)}</b>`);
  if (post.titel) lines.push(`Заголовок: <b>${escapeHtml(post.titel)}</b>`);
  lines.push(`Категория: ${post.kategorie_name ? `<b>${escapeHtml(post.kategorie_name)}</b>` : "<i>не выбрана</i>"}`);
  lines.push(`Статус: ${post.aktiv ? "🟢 в ленте" : "⚪ черновик (скрыт до выбора категории)"}`);
  lines.push(`Обложка: ${post.thumbnail_url || post.produkt_bild_url ? "✓ есть" : "— нет"}`);
  if (post.telegram_video_file_id) {
    lines.push("Видео для канала: 🎬 прикреплено");
  }
  lines.push(`Ссылка: ${escapeHtml(post.permalink)}`);
  if (opts.note) {
    lines.push("", opts.note);
  }
  if (opts.coverHint && !post.thumbnail_url && !post.produkt_bild_url) {
    lines.push("", "<i>Совет: ответьте на это сообщение фотографией (для обложки) или видео (для публикации видео в канал).</i>");
  } else if (opts.coverHint && !post.telegram_video_file_id) {
    lines.push("", "<i>Совет: ответьте на это сообщение видеофайлом — тогда «📣 В канал» опубликует настоящее видео.</i>");
  }
  return lines.join("\n");
}

function threadOpts(messageThreadId?: number): { message_thread_id?: number } {
  return messageThreadId ? { message_thread_id: messageThreadId } : {};
}

/**
 * Verarbeitet einen vom Admin gesendeten Instagram-Link (Text oder Foto+Caption).
 * Gibt true zurück, wenn ein gültiger Instagram-Link erkannt und verarbeitet wurde.
 */
export async function handleAdminInstagramIntake(opts: InstagramIntakeOpts): Promise<boolean> {
  let parsed = parseInstagramBotMessage(opts.text);
  if (!parsed) {
    const shareUrl = extractInstagramShareUrl(opts.text);
    if (shareUrl) {
      const resolved = await resolveInstagramShareUrl(shareUrl);
      if (resolved) {
        parsed = parseInstagramBotMessage(opts.text.replace(shareUrl, resolved))
          ?? parseInstagramBotMessage(resolved);
      }
    }
  }
  if (!parsed) return false;

  let coverUrl: string | null = null;
  let coverError: string | null = null;
  if (opts.photos && opts.photos.length > 0) {
    try {
      coverUrl = await uploadTelegramCover(opts.botToken, opts.photos);
    } catch (err) {
      console.error("[ig-intake cover]", err);
      coverError = err instanceof Error ? err.message : "Не удалось сохранить обложку.";
    }
  }

  const [existing, kategorien] = await Promise.all([
    instagramPostByShortcode(parsed.shortcode),
    instagramKategorienAlle(),
  ]);

  // Wenn kein Foto mitgeschickt wurde (oder Titel fehlt), automatisch Cover & Titel
  // über öffentliche Instagram-OpenGraph-Daten nachladen und im Storage sichern.
  const videoFileId = opts.video?.file_id?.trim() || null;
  const videoThumb = opts.video?.thumbnail ?? opts.video?.thumb ?? null;
  let autoTitel: string | null = null;
  let autoCoverLoaded = false;
  const needAutoCover = !coverUrl && (!existing || (!existing.thumbnail_url && !existing.produkt_bild_url));
  const needAutoTitle = !parsed.titel && (!existing || !existing.titel);
  if (needAutoCover || needAutoTitle) {
    const preview = await fetchInstagramAutoPreview(parsed.permalink, {
      fetchCover: needAutoCover,
      fetchTitle: needAutoTitle,
    }).catch(() => ({ thumbnailUrl: null, titel: null }));
    if (!coverUrl && preview.thumbnailUrl) {
      coverUrl = preview.thumbnailUrl;
      autoCoverLoaded = true;
    }
    if (!parsed.titel && preview.titel) {
      autoTitel = preview.titel;
    }
  }
  // Fallback: Wenn OpenGraph kein Cover lieferte, aber ein Video mitgeschickt wurde,
  // verwenden wir das Telegram-Video-Thumbnail als persistentes Cover für die Лента.
  if (!coverUrl && needAutoCover && videoThumb) {
    try {
      coverUrl = await uploadTelegramCover(opts.botToken, [videoThumb]);
      if (coverUrl) autoCoverLoaded = true;
    } catch (err) {
      console.warn("[ig-intake video thumb]", err);
    }
  }

  if (existing) {
    const updates: { thumbnailUrl?: string; titel?: string; telegramVideoFileId?: string } = {};
    if (coverUrl) updates.thumbnailUrl = coverUrl;
    if (videoFileId) updates.telegramVideoFileId = videoFileId;
    const nextTitel = parsed.titel ?? autoTitel;
    if (nextTitel && !existing.titel) updates.titel = nextTitel;
    if (Object.keys(updates).length > 0) {
      await instagramPostAktualisieren(existing.id, updates);
    }
    const fresh = (await instagramPostById(existing.id)) ?? {
      ...existing,
      ...(updates.thumbnailUrl ? { thumbnail_url: updates.thumbnailUrl } : {}),
      ...(updates.telegramVideoFileId ? { telegram_video_file_id: updates.telegramVideoFileId } : {}),
      ...(updates.titel ? { titel: updates.titel } : {}),
    };
    const note = coverError
      ? `⚠ ${escapeHtml(coverError)}`
      : videoFileId
        ? "🎬 Видео прикреплено — кнопка «📣 В канал» опубликует настоящее видео."
        : coverUrl
          ? (autoCoverLoaded ? "✓ Обложка загружена автоматически." : "✓ Обложка обновлена.")
          : "Выберите категорию ниже или измените статус:";

    const keyboard = fresh.kategorie_id
      ? buildPublishedActionsKeyboard(fresh, opts.siteBase)
      : buildCategoryPickerKeyboard(fresh.id, kategorien, opts.siteBase);

    await sendMessage(
      opts.botToken,
      opts.chatId,
      formatPostSummary(fresh, {
        heading: videoFileId ? "🎬 <b>Видео прикреплено к посту</b>" : "ℹ <b>Этот пост уже в архиве</b>",
        note,
        coverHint: true,
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: keyboard,
        ...threadOpts(opts.messageThreadId),
      },
    );
    return true;
  }

  // Neuer Eintrag startet IMMER als Entwurf (aktiv=false) bis der Admin eine Kategorie antippt.
  const created = await instagramPostErstellen({
    permalink: parsed.permalink,
    shortcode: parsed.shortcode,
    typ: parsed.typ,
    titel: parsed.titel ?? autoTitel,
    thumbnailUrl: coverUrl,
    telegramVideoFileId: videoFileId,
    aktiv: false,
  });

  await auditLog({
    action: "instagram_post_erstellt",
    actorEmail: null,
    entity: parsed.shortcode,
    neuWert: { typ: parsed.typ, via: "tg-bot", aktiv: false },
  }).catch(() => {});

  const note = coverError
    ? `⚠ ${escapeHtml(coverError)}\nВыберите категорию — пост сразу появится в ленте:`
    : "Выберите категорию — пост сразу появится в ленте:";

  await sendMessage(
    opts.botToken,
    opts.chatId,
    formatPostSummary(created, {
      heading: "🎬 <b>Пост сохранён как черновик</b>",
      note,
      coverHint: true,
    }),
    {
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: buildCategoryPickerKeyboard(created.id, kategorien, opts.siteBase),
      ...threadOpts(opts.messageThreadId),
    },
  );
  return true;
}

/**
 * Verarbeitet ein Foto, das der Admin als Antwort (Reply) auf eine Bot-Instagram-Nachricht schickt.
 * Gibt true zurück, wenn ein passender Instagram-Post aktualisiert wurde.
 */
export async function handleAdminInstagramCoverReply(opts: InstagramCoverReplyOpts): Promise<boolean> {
  const permalink = extractInstagramUrl(opts.replyToText);
  if (!permalink) return false;
  const shortcode = instagramShortcode(permalink);
  if (!shortcode) return false;

  const post = await instagramPostByShortcode(shortcode);
  if (!post) return false;

  try {
    const coverUrl = await uploadTelegramCover(opts.botToken, opts.photos);
    if (!coverUrl) return false;
    await instagramPostAktualisieren(post.id, { thumbnailUrl: coverUrl });
    const fresh = (await instagramPostById(post.id)) ?? { ...post, thumbnail_url: coverUrl };
    const kategorien = fresh.kategorie_id ? [] : await instagramKategorienAlle();
    const keyboard = fresh.kategorie_id
      ? buildPublishedActionsKeyboard(fresh, opts.siteBase)
      : buildCategoryPickerKeyboard(fresh.id, kategorien, opts.siteBase);

    await sendMessage(
      opts.botToken,
      opts.chatId,
      formatPostSummary(fresh, {
        heading: "✓ <b>Обложка сохранена</b>",
        note: fresh.kategorie_id
          ? null
          : "Осталось выбрать категорию, чтобы опубликовать пост в ленте:",
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: keyboard,
        ...threadOpts(opts.messageThreadId),
      },
    );
    return true;
  } catch (err) {
    console.error("[ig-intake cover reply]", err);
    await sendMessage(
      opts.botToken,
      opts.chatId,
      `⚠ Не удалось сохранить обложку: ${escapeHtml(err instanceof Error ? err.message : "ошибка загрузки")}`,
      { parse_mode: "HTML", ...threadOpts(opts.messageThreadId) },
    ).catch(() => {});
    return true;
  }
}

/**
 * Verarbeitet ein Video, das der Admin als Antwort (Reply) auf eine Bot-Instagram-Nachricht schickt.
 * Speichert die Telegram video file_id am Post (und optional das Video-Thumbnail als Cover).
 */
export async function handleAdminInstagramVideoReply(opts: InstagramVideoReplyOpts): Promise<boolean> {
  const permalink = extractInstagramUrl(opts.replyToText);
  if (!permalink) return false;
  const shortcode = instagramShortcode(permalink);
  if (!shortcode) return false;

  const post = await instagramPostByShortcode(shortcode);
  if (!post) return false;

  const updates: { telegramVideoFileId: string; thumbnailUrl?: string } = {
    telegramVideoFileId: opts.video.file_id,
  };
  const videoThumb = opts.video.thumbnail ?? opts.video.thumb ?? null;
  if (!post.thumbnail_url && !post.produkt_bild_url && videoThumb) {
    try {
      const thumbUrl = await uploadTelegramCover(opts.botToken, [videoThumb]);
      if (thumbUrl) updates.thumbnailUrl = thumbUrl;
    } catch (err) {
      console.warn("[ig-intake video reply thumb]", err);
    }
  }

  await instagramPostAktualisieren(post.id, updates);
  const fresh = (await instagramPostById(post.id)) ?? {
    ...post,
    telegram_video_file_id: opts.video.file_id,
    ...(updates.thumbnailUrl ? { thumbnail_url: updates.thumbnailUrl } : {}),
  };
  const kategorien = fresh.kategorie_id ? [] : await instagramKategorienAlle();
  const keyboard = fresh.kategorie_id
    ? buildPublishedActionsKeyboard(fresh, opts.siteBase)
    : buildCategoryPickerKeyboard(fresh.id, kategorien, opts.siteBase);

  await sendMessage(
    opts.botToken,
    opts.chatId,
    formatPostSummary(fresh, {
      heading: "🎬 <b>Видео прикреплено</b>",
      note: fresh.kategorie_id
        ? "Нажмите «📣 В канал», чтобы опубликовать видео прямо в Telegram-канал."
        : "Выберите категорию для ленты — после этого можно сразу отправить видео в канал:",
    }),
    {
      parse_mode: "HTML",
      disable_web_page_preview: true,
      reply_markup: keyboard,
      ...threadOpts(opts.messageThreadId),
    },
  );
  return true;
}

/**
 * Spontanes Video vom Admin (ohne Instagram-Link und ohne Reply auf einen Post):
 * Antwortet auf die Video-Nachricht selbst (so bleibt file_id + caption im Telegram-Reply
 * erhalten — kein DB- oder RAM-State nötig) und bietet 1-Klick-Veröffentlichung in den Kanal.
 */
export async function handleAdminDirectVideoPrompt(opts: DirectVideoPromptOpts): Promise<void> {
  const previewCaption = opts.caption?.trim();
  const lines = [
    "🎬 <b>Видео готово к публикации в канал</b>",
    "",
    previewCaption
      ? `Подпись: <i>${escapeHtml(previewCaption.slice(0, 200))}${previewCaption.length > 200 ? "…" : ""}</i>`
      : "Подпись: <i>без текста</i>",
    "",
    "<i>Чтобы добавить видео и в ленту Instagram, отправьте его с ссылкой на Reel в подписи.</i>",
  ];
  await sendMessage(opts.botToken, opts.chatId, lines.join("\n"), {
    parse_mode: "HTML",
    reply_to_message_id: opts.messageId,
    reply_markup: {
      inline_keyboard: [[
        { text: "📣 Опубликовать в канал", callback_data: "igvid:pub" },
        { text: "❌ Отмена", callback_data: "igvid:cancel" },
      ]],
    },
    ...threadOpts(opts.messageThreadId),
  });
}

/** Verarbeitet `igvid:pub` / `igvid:cancel` für spontane Admin-Kanal-Videos. */
export async function handleDirectVideoCallback(opts: DirectVideoCallbackOpts): Promise<boolean> {
  if (!isDirectVideoCallbackData(opts.data)) return false;

  if (opts.data === "igvid:cancel") {
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      "Отменено.",
      threadOpts(opts.messageThreadId),
    ).catch(() => {});
    return true;
  }

  const videoFileId = opts.replyToVideoFileId?.trim();
  if (!videoFileId) {
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      "⚠ Не удалось найти исходное видео. Отправьте видео ещё раз.",
      threadOpts(opts.messageThreadId),
    ).catch(() => {});
    return true;
  }

  const res = await broadcastDirectVideoInKanal({
    videoFileId,
    caption: opts.replyToCaption ?? null,
  });

  if (res.ok) {
    await auditLog({
      action: "telegram_direct_video_kanal",
      actorEmail: null,
      entity: videoFileId.slice(0, 32),
      neuWert: { via: "tg-bot" },
    }).catch(() => {});
  }

  await editMessageText(
    opts.botToken,
    opts.chatId,
    opts.messageId,
    res.ok
      ? "✅ <b>Видео опубликовано в Telegram-канал</b>"
      : `⚠ <b>Не удалось отправить видео в канал</b>\n${escapeHtml(res.error ?? "Ошибка отправки")}`,
    { parse_mode: "HTML", ...threadOpts(opts.messageThreadId) },
  ).catch(() => {});
  return true;
}

/**
 * Verarbeitet alle Admin-Inline-Button-Klicks für Instagram-Posts (igc/igch/igv/igk/igd).
 */
export async function handleInstagramCallback(opts: InstagramCallbackOpts): Promise<boolean> {
  if (!isInstagramCallbackData(opts.data)) return false;

  const [action, postId, extra] = opts.data.split(":");
  if (!postId || !UUID_RE.test(postId)) return true;

  const post = await instagramPostById(postId);
  if (!post) {
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      "Пост уже удалён из архива.",
      threadOpts(opts.messageThreadId),
    ).catch(() => {});
    return true;
  }

  // 1) Kategorie zuweisen + sofort veröffentlichen (aktiv=true)
  if (action === "igc") {
    const katId = Number.parseInt(extra ?? "", 10);
    if (!Number.isFinite(katId) || katId <= 0) return true;
    const kategorien = await instagramKategorienAlle();
    const targetKat = kategorien.find(k => k.id === katId);
    if (!targetKat) {
      await sendMessage(opts.botToken, opts.chatId, "Категория не найдена.", threadOpts(opts.messageThreadId)).catch(() => {});
      return true;
    }

    await instagramPostAktualisieren(post.id, { kategorieId: katId, aktiv: true });
    const fresh = (await instagramPostById(post.id)) ?? {
      ...post,
      kategorie_id: katId,
      kategorie_name: targetKat.name,
      aktiv: true,
    };

    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(fresh, {
        heading: `✓ <b>Опубликовано в «${escapeHtml(targetKat.name)}»</b>`,
        coverHint: true,
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildPublishedActionsKeyboard(fresh, opts.siteBase),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 1b) Hauptkategorie mit Unterkategorien → Schritt 2 (Unterkategorie wählen)
  if (action === "igp") {
    const parentId = Number.parseInt(extra ?? "", 10);
    if (!Number.isFinite(parentId) || parentId <= 0) return true;
    const kategorien = await instagramKategorienAlle();
    const groups = buildInstagramCategoryTree(kategorien.filter(k => k.aktiv));
    const group = groups.find(g => g.id === parentId);
    if (!group) return true;
    if (group.children.length === 0) {
      // Fallback: falls inzwischen keine Unterkategorien mehr da sind, direkt zuweisen
      await instagramPostAktualisieren(post.id, { kategorieId: parentId, aktiv: true });
      const fresh = (await instagramPostById(post.id)) ?? { ...post, kategorie_id: parentId, kategorie_name: group.name, aktiv: true };
      await editMessageText(
        opts.botToken,
        opts.chatId,
        opts.messageId,
        formatPostSummary(fresh, { heading: `✓ <b>Опубликовано в «${escapeHtml(group.name)}»</b>`, coverHint: true }),
        {
          parse_mode: "HTML",
          disable_web_page_preview: true,
          reply_markup: buildPublishedActionsKeyboard(fresh, opts.siteBase),
          ...threadOpts(opts.messageThreadId),
        },
      ).catch(() => {});
      return true;
    }

    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(post, {
        heading: `📁 <b>${escapeHtml(group.name)}</b> — выберите подкатегорию`,
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildSubcategoryPickerKeyboard(post.id, parentId, group.name, group.children),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 2) Kategorie-Auswahl erneut öffnen
  if (action === "igch") {
    const kategorien = await instagramKategorienAlle();
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(post, {
        heading: "📂 <b>Выберите новую категорию</b>",
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildCategoryPickerKeyboard(post.id, kategorien, opts.siteBase),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 3) Sichtbarkeit umschalten (aktiv = 0 | 1)
  if (action === "igv") {
    const nextAktiv = extra === "1";
    await instagramPostAktualisieren(post.id, { aktiv: nextAktiv });
    const fresh = (await instagramPostById(post.id)) ?? { ...post, aktiv: nextAktiv };
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(fresh, {
        heading: nextAktiv ? "👁 <b>Пост снова в ленте</b>" : "🙈 <b>Пост скрыт из ленты</b>",
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildPublishedActionsKeyboard(fresh, opts.siteBase),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 4) In Telegram-Kanal teilen
  if (action === "igk") {
    const res = await broadcastInstagramInKanal({
      permalink: post.permalink,
      shortcode: post.shortcode,
      typ: post.typ,
      titel: post.titel,
      kategorie_name: post.kategorie_name,
      produkt_slug: post.produkt_slug,
      produkt_name: post.produkt_name,
      thumbnail_url: post.thumbnail_url,
      produkt_bild_url: post.produkt_bild_url,
      telegram_video_file_id: post.telegram_video_file_id,
    });
    if (res.ok) {
      await instagramPostKanalMarkieren(post.id);
      await auditLog({
        action: "instagram_broadcast_kanal",
        actorEmail: null,
        entity: post.id,
        neuWert: { via: "tg-bot", mode: res.mode },
      }).catch(() => {});
    }
    const fresh = (await instagramPostById(post.id)) ?? post;
    const okHeading = res.ok
      ? (res.mode === "video"
        ? "📣 <b>Видео опубликовано в Telegram-канал</b>"
        : res.mode === "photo"
          ? "📣 <b>Опубликовано в канал с обложкой</b>"
          : "📣 <b>Опубликовано в Telegram-канал</b>")
      : "⚠ <b>Не удалось отправить в канал</b>";
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(fresh, {
        heading: okHeading,
        note: res.ok ? null : escapeHtml(res.error ?? "Ошибка отправки"),
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildPublishedActionsKeyboard(fresh, opts.siteBase),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 5) Cover automatisch aus Instagram nachladen (igr:<uuid>)
  if (action === "igr") {
    const preview = await fetchInstagramAutoPreview(post.permalink, {
      fetchCover: true,
      fetchTitle: !post.titel,
    }).catch(() => ({ thumbnailUrl: null, titel: null }));

    const updates: { thumbnailUrl?: string; titel?: string } = {};
    if (preview.thumbnailUrl) updates.thumbnailUrl = preview.thumbnailUrl;
    if (!post.titel && preview.titel) updates.titel = preview.titel;
    if (Object.keys(updates).length > 0) {
      await instagramPostAktualisieren(post.id, updates);
    }
    const fresh = (await instagramPostById(post.id)) ?? { ...post, ...updates };
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      formatPostSummary(fresh, {
        heading: preview.thumbnailUrl
          ? "✓ <b>Обложка загружена из Instagram</b>"
          : "⚠ <b>Не удалось загрузить обложку автоматически</b>",
        note: preview.thumbnailUrl
          ? null
          : "Ответьте на это сообщение фотографией — она сразу станет обложкой.",
      }),
      {
        parse_mode: "HTML",
        disable_web_page_preview: true,
        reply_markup: buildPublishedActionsKeyboard(fresh, opts.siteBase),
        ...threadOpts(opts.messageThreadId),
      },
    ).catch(() => {});
    return true;
  }

  // 6) Löschen
  if (action === "igd") {
    await instagramPostLoeschen(post.id);
    await auditLog({
      action: "instagram_post_geloescht",
      actorEmail: null,
      entity: post.shortcode,
      neuWert: { via: "tg-bot" },
    }).catch(() => {});
    await editMessageText(
      opts.botToken,
      opts.chatId,
      opts.messageId,
      `🗑 Пост удалён из архива Instagram.\n${escapeHtml(post.permalink)}`,
      { parse_mode: "HTML", disable_web_page_preview: true, ...threadOpts(opts.messageThreadId) },
    ).catch(() => {});
    return true;
  }

  return true;
}

/**
 * Admin-Hinweis nach Klick auf «➕ Добавить рилс» im Bot-Menü.
 */
export async function sendAdminInstagramAddPrompt(opts: {
  botToken: string;
  chatId: number;
  siteBase: string;
  messageThreadId?: number;
}): Promise<void> {
  await sendMessage(
    opts.botToken,
    opts.chatId,
    `🎬 <b>Добавить рилс или пост из Instagram</b>\n\n` +
    `Просто отправьте ссылку на Reel или пост прямо сюда в чат.\n` +
    `• Обложка и описание загрузятся автоматически\n` +
    `• Можно дописать свой заголовок после ссылки\n` +
    `• Отправьте <b>видео с ссылкой в подписи</b> — тогда «В канал» опубликует настоящее видео\n` +
    `• Или отправьте просто видео без ссылки — бот сразу предложит выложить его в канал\n\n` +
    `После отправки выберите категорию в 1 нажатие — публикация сразу появится в ленте.`,
    {
      parse_mode: "HTML",
      reply_markup: {
        inline_keyboard: [
          [{ text: "✏️ Открыть форму в Mini-App", web_app: { url: `${opts.siteBase}/tg/admin/instagram?new=1` } }],
          [{ text: "🎬 Все публикации в ленте", web_app: { url: `${opts.siteBase}/tg/admin/instagram` } }],
        ],
      },
      ...threadOpts(opts.messageThreadId),
    },
  );
}

/**
 * Kunden-/Gast-Antwort für /instagram, /reels, /lenta und Deep-Links (/start instagram / ig_<slug>).
 * Zeigt direkte WebApp-Buttons in die Mini-App-Bibliothek (gesamt, Reels und pro Kategorie).
 */
export async function sendInstagramLibraryMessage(opts: {
  botToken: string;
  chatId: number;
  siteBase: string;
  kategorieSlug?: string;
  typ?: "reel";
  messageThreadId?: number;
}): Promise<void> {
  const kategorien = await instagramKategorienPublic().catch(() => []);
  const rows: InlineKeyboardButton[][] = [];

  if (opts.kategorieSlug) {
    const matched = kategorien.find(k => k.slug === opts.kategorieSlug);
    const label = matched ? `🎬 Open: ${matched.name}` : "🎬 Open Selection";
    rows.push([{
      text: label,
      web_app: { url: `${opts.siteBase}/tg/instagram?kat=${encodeURIComponent(opts.kategorieSlug)}` },
    }]);
  }

  rows.push([
    {
      text: opts.typ === "reel" ? "🎬 Open Reels" : "🎬 Open Full Feed",
      web_app: { url: opts.typ === "reel" ? `${opts.siteBase}/tg/instagram?typ=reel` : `${opts.siteBase}/tg/instagram` },
    },
    ...(opts.typ === "reel"
      ? [{ text: "📚 Full Feed", web_app: { url: `${opts.siteBase}/tg/instagram` } }]
      : [{ text: "🎞 Reels Only", web_app: { url: `${opts.siteBase}/tg/instagram?typ=reel` } }]),
  ]);

  // Bis zu 8 Hauptkategorien (mit Gesamtzahl inkl. Unterkategorien) als 2-Spalten-Buttons
  const topGroups = buildInstagramCategoryTree(kategorien).slice(0, 8);
  for (let i = 0; i < topGroups.length; i += 2) {
    const pair = topGroups.slice(i, i + 2);
    rows.push(
      pair.map(g => ({
        text: `${g.name}${g.totalCount ? ` · ${g.totalCount}` : ""}`,
        web_app: { url: `${opts.siteBase}/tg/instagram?kat=${encodeURIComponent(g.slug)}` },
      })),
    );
  }

  rows.push(...customerNavigation().inline_keyboard);

  const heading = opts.kategorieSlug
    ? `🎬 <b>Instagram Feed · Selection</b>\n\nAll posts and Reels for the selected topic in one place.`
    : `🎬 <b>Instagram Feed · Galerie der Zeit</b>\n\nAll our posts and Reels — organized by topic, searchable, and linked directly to our pieces.`;

  await sendMessage(opts.botToken, opts.chatId, heading, {
    parse_mode: "HTML",
    reply_markup: { inline_keyboard: rows },
    ...threadOpts(opts.messageThreadId),
  });
}
