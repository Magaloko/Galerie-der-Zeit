import { formatPreis } from "@/lib/utils/preis";

type Currency = "KZT" | "EUR" | "USD" | "RUB";

export function productInquiryMessage({
  name,
  price,
  currency,
  url,
  intent = "question",
}: {
  name:     string;
  price?:   number | null;
  currency?: Currency;
  url:      string;
  intent?:  "question" | "reserve" | "find_similar";
}): string {
  const priceText = intent !== "find_similar" && typeof price === "number" && currency ? ` (${formatPreis(price, currency)})` : "";
  const action = intent === "reserve"
    ? "I would like to reserve this piece"
    : intent === "find_similar"
      ? "I see this piece is sold. I would like to source a similar one"
      : "I am interested in this piece";
  return `Hello! ${action}: "${name}"${priceText}\n${url}`;
}

export function whatsappInquiryUrl(baseUrl: string | null, message: string): string | null {
  return baseUrl ? `${baseUrl}?text=${encodeURIComponent(message)}` : null;
}

export function telegramInquiryUrl(productUrl: string, message: string): string {
  return `https://t.me/share/url?url=${encodeURIComponent(productUrl)}&text=${encodeURIComponent(message)}`;
}
