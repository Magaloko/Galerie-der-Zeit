import { kontaktKanaeleLaden } from "@/lib/db/kontakt-kanaele";
import type { VipChannelPost } from "@/lib/db/vip";
import { readVipImage } from "@/lib/storage/vip-private";
import { loadBroadcastBotToken, type BroadcastErgebnis } from "./neuheiten";
import { sendMediaGroupPhotos, sendPhotoBytes } from "./client";

type CaptionInput = Omit<VipChannelPost, "imageKeys">;

function publicDescription(value: string): string {
  return value
    .split(/\r?\n|(?<=[.!?])\s+/u)
    .filter(segment => !/\bvinted\b|https?:\/\/|\bwww\.|^\s*[·•-]?\s*(?:plattform|platform|quelle|source|платформа|продавец|seller|verkäufer|цена|preis)\s*:/iu.test(segment))
    .join("\n")
    .trim();
}

export function vipChannelCaption(product: CaptionInput): string {
  const price = product.vipPriceAmount === null
    ? "Comment below if interested."
    : `Price: ${product.vipPriceAmount.toLocaleString("en-US", { maximumFractionDigits: 2 })} ${product.vipPriceCurrency ?? ""}`.trim();
  const fixed = `✦ Galerie der Zeit · VIP\n\n${product.title.trim()}\n\n${price}`;
  const available = Math.max(0, 1024 - fixed.length - 2);
  const description = publicDescription(product.description).slice(0, available);
  return description ? `✦ Galerie der Zeit · VIP\n\n${product.title.trim()}\n\n${description}\n\n${price}` : fixed;
}

export async function broadcastVipPreviewInKanal(product: VipChannelPost): Promise<BroadcastErgebnis> {
  const token = await loadBroadcastBotToken();
  if (!token) return { ok: false, error: "Bot is not configured (missing token)" };

  const { telegram_channel } = await kontaktKanaeleLaden();
  const channel = (telegram_channel ?? "").replace(/^@/, "").trim();
  if (!channel) return { ok: false, error: "Channel not configured (Settings → Contacts)" };

  try {
    const photos = await Promise.all(product.imageKeys.slice(0, 10).map(readVipImage));
    const caption = vipChannelCaption(product);
    if (photos.length === 1) await sendPhotoBytes(token, `@${channel}`, photos[0], caption);
    else await sendMediaGroupPhotos(token, `@${channel}`, photos, caption);
    return { ok: true };
  } catch (error) {
    console.error("[broadcastVipPreviewInKanal]", error);
    return { ok: false, error: error instanceof Error ? error.message : "Failed to send to channel" };
  }
}
