import { SiteHeader } from "@/components/layout/site-header";
import { SiteFooter } from "@/components/layout/site-footer";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title:       "Реквизиты",
  description: "Сведения и контакты онлайн-магазина Galerie der Zeit.",
  alternates:  { canonical: "/impressum" },
};
export const revalidate = 3600;

/** Public seller details. Stored invoice/legal settings remain unchanged.
 * Template addresses are withheld until the owner supplies actual details.
 */
export default async function ImpressumPage() {
  const sys = await systemEinstellungenLaden();
  const hasMinimalData = Boolean(sys.firma_strasse && sys.firma_ort && !/musterstra(?:ß|ss)e/i.test(sys.firma_strasse));
  const email = sys.firma_email.trim() || "bonjour@galeriederzeit.com";

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "var(--color-paper)" }}>
      <SiteHeader />
      <main className="flex-1 max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-7" style={{ color: "var(--color-ink)" }}>

        <header className="pb-6" style={{ borderBottom: "1px solid var(--color-line)" }}>
          <p className="text-[11px] uppercase font-medium mb-2" style={{ letterSpacing: "0.28em", color: "var(--color-coral)" }}>
            Реквизиты
          </p>
          <h1
            style={{
              fontFamily: "var(--font-display)",
              fontSize:   "clamp(2rem, 5vw, 3rem)",
              color:      "var(--color-ink)",
              lineHeight: 1,
            }}
          >
            Реквизиты компании
          </h1>
          <p
            className="mt-3 text-sm"
            style={{
              fontFamily: "var(--font-italic)",
              fontStyle:  "italic",
              color:      "var(--color-ink-soft)",
            }}
          >
            Контактные данные онлайн-магазина.
          </p>
        </header>

        {!hasMinimalData && (
          <div
            className="p-4"
            style={{
              background: "rgba(232,112,58,0.08)",
              border:     "1px solid rgba(232,112,58,0.35)",
              borderLeft: "3px solid var(--color-coral)",
              color:      "var(--color-ink-soft)",
              fontSize:   13,
            }}
          >
            Полные сведения о продавце уточняются. Перед оплатой вы можете запросить их по указанным ниже контактам.
          </div>
        )}

        <article className="space-y-7 text-sm leading-relaxed">

          <Section title="Сведения о продавце">
            <p style={{ color: "var(--color-ink)" }}>
              {sys.firma_name || "Galerie der Zeit"}<br/>
              {hasMinimalData && <>{sys.firma_strasse}<br/></>}
              {hasMinimalData && <>{[sys.firma_plz, sys.firma_ort].filter(Boolean).join(" ")}<br/></>}
              {hasMinimalData && sys.firma_land}
            </p>
          </Section>

          <Section title="Контактные данные">
            <p>
              E-mail:{" "}
              <a
                href={`mailto:${email}`}
                style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}
              >
                {email}
              </a>
              <br/>
              {sys.firma_telefon && (
                <>Телефон:{" "}
                  <a
                    href={`tel:+${sys.firma_telefon.replace(/\D/g, "")}`}
                    style={{ color: "var(--color-coral)" }}
                  >
                    {sys.firma_telefon}
                  </a>
                </>
              )}
            </p>
          </Section>

          {(sys.firma_steuer_id || sys.firma_ust_id || sys.firma_handelsregister) && (
            <Section title="Регистрационные данные">
              {sys.firma_handelsregister && <p>БИН / Регистрационный номер: <b style={{ color: "var(--color-ink)" }}>{sys.firma_handelsregister}</b></p>}
              {sys.firma_steuer_id       && <p>ИИН / Налоговый номер: <b style={{ color: "var(--color-ink)" }}>{sys.firma_steuer_id}</b></p>}
              {sys.firma_ust_id          && <p>НДС-номер: <b style={{ color: "var(--color-ink)" }}>{sys.firma_ust_id}</b></p>}
            </Section>
          )}

          <Section title="Ответственность за содержание">
            <p>
              За содержание данного сайта отвечает {sys.firma_name || "Galerie der Zeit"}.
              Доступные сведения о каждом предмете размещаются в его карточке.
              Дополнительные фотографии и пояснения можно запросить перед заказом.
            </p>
          </Section>

          <Section title="Авторские права">
            <p>
              Все тексты, фотографии и графические материалы на этом сайте защищены
              авторским правом. Использование возможно только с письменного разрешения
              правообладателя. © {new Date().getFullYear()} {sys.firma_name || "Galerie der Zeit"}.
            </p>
          </Section>

          <Section title="Возврат и обмен">
            <p>
              Информация о возврате и обращениях по заказу — на странице <a href="/widerruf" style={{ color: "var(--color-coral)", textDecoration: "underline", textUnderlineOffset: 2 }}>условий возврата</a>. Если нужна дополнительная информация, свяжитесь с нами до оплаты.
            </p>
          </Section>



        </article>

        <div className="mt-10 flex flex-wrap gap-4 text-sm" style={{ color: "var(--color-coral-deep)" }}>
          <a href="/agb" className="underline">Публичная оферта (AGB)</a>
          <a href="/widerruf" className="underline">Возврат и обмен</a>
          <a href="/datenschutz" className="underline">Политика конфиденциальности</a>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2
        className="mb-2"
        style={{
          fontFamily: "var(--font-display)",
          fontSize:   20,
          color:      "var(--color-ink)",
        }}
      >
        {title}
      </h2>
      <div style={{ color: "var(--color-ink-soft)" }}>{children}</div>
    </section>
  );
}
