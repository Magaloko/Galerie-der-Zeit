"use client";

import Link from "next/link";
import { TelegramIcon, WhatsAppIcon } from "@/components/icons/social-icons";
import { trackOperatingEvent } from "@/lib/tracking-client";
import vintageStyles from "./product-hero-vintage.module.css";

interface Props {
  produktId: string;
  slug: string;
  name: string;
  preis: number;
  waehrung: "KZT" | "EUR" | "USD" | "RUB";
  whatsappUrl: string | null;
  telegramUrl: string | null;
  variant?: "default" | "vintage";
}

export function MobileProductContact({
  produktId,
  slug,
  name,
  preis,
  waehrung,
  whatsappUrl,
  telegramUrl,
  variant = "default",
}: Props) {
  const trackContact = (source: string) => {
    trackOperatingEvent("product_contact_clicked", {
      product_id: produktId,
      source,
      value: Math.round(preis * 100),
      currency: waehrung,
    });
  };

  const contactHref = `/kontakt?produkt=${produktId}&name=${encodeURIComponent(name)}&url=${encodeURIComponent(`/katalog/${slug}`)}`;

  if (variant === "vintage") {
    return (
      <div data-mobile-product-contact>
        {(whatsappUrl || telegramUrl) && (
          <div className={vintageStyles.messengerRow}>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackContact("whatsapp-mobile")}
                className={vintageStyles.messengerBtn}
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" style={{ color: "#6E5A34" }} />
                <span>WhatsApp</span>
              </a>
            )}
            {telegramUrl && (
              <a
                href={telegramUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackContact("telegram-mobile")}
                className={vintageStyles.messengerBtn}
              >
                <TelegramIcon className="h-3.5 w-3.5 shrink-0" style={{ color: "#6E5A34" }} />
                <span>Telegram</span>
              </a>
            )}
          </div>
        )}
        <Link
          href={contactHref}
          onClick={() => trackContact("contact-form-mobile")}
          className={vintageStyles.messengerContactLink}
        >
          Ask the curator
        </Link>
      </div>
    );
  }

  return (
    <div className="mt-3 space-y-2" data-mobile-product-contact>
      {(whatsappUrl || telegramUrl) && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {whatsappUrl && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackContact("whatsapp-mobile")}
              className="flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 font-body text-sm font-medium uppercase transition-opacity hover:opacity-90"
              style={{
                background: "#25D366",
                color: "#fff",
                letterSpacing: "0.08em",
              }}
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
              Message on WhatsApp
            </a>
          )}
          {telegramUrl && (
            <a
              href={telegramUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackContact("telegram-mobile")}
              className="flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 font-body text-sm font-medium transition-opacity hover:opacity-90"
              style={{
                background: "#26A3EE",
                color: "#fff",
              }}
            >
              <TelegramIcon className="h-3.5 w-3.5 shrink-0" />
              Message on Telegram
            </a>
          )}
        </div>
      )}
      <Link
        href={contactHref}
        onClick={() => trackContact("contact-form-mobile")}
        className="flex min-h-11 items-center justify-center text-sm underline underline-offset-4"
        style={{ color: "var(--color-ink-soft)" }}
      >
        Ask a question about this piece
      </Link>
    </div>
  );
}
