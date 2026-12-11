import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { affiliateById } from "@/lib/db/affiliates";
import { systemEinstellungenLaden } from "@/lib/db/system-einstellungen";
import { formatPreis } from "@/lib/utils/preis";
import { PrintButton } from "./print-button";
import type { Auszahlung, Provision } from "@/types/affiliate";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Акт начисления" };
export const dynamic = "force-dynamic";

interface DetailRow extends Provision {
  produkt_name: string | null;
}

export default async function BelegPage({
  params,
}: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  // Auszahlung laden
  const auszahlungRes = await query<Auszahlung>(
    `SELECT * FROM sebo.auszahlungen WHERE id = $1`,
    [id]
  );
  const auszahlung = auszahlungRes.rows[0];
  if (!auszahlung) notFound();

  // Affiliate-Daten + Provisions-Details
  const [affiliate, provisionenRes, sys] = await Promise.all([
    affiliateById(auszahlung.affiliate_id),
    query<DetailRow>(
      `SELECT p.*, pr.name AS produkt_name
       FROM sebo.provisionen p
       LEFT JOIN sebo.produkte pr ON pr.id = p.produkt_id
       WHERE p.auszahlung_id = $1
       ORDER BY p.erstellt_am`,
      [id]
    ),
    systemEinstellungenLaden(),
  ]);

  if (!affiliate) notFound();

  const datum = new Date(auszahlung.erstellt_am).toLocaleDateString("ru-RU");
  const belegnr = `GDT-${id.slice(0, 8).toUpperCase()}`;
  const companyName = sys.firma_name.trim() || "Galerie der Zeit";
  const companyAddress = [
    sys.firma_strasse,
    [sys.firma_plz, sys.firma_ort].filter(Boolean).join(" "),
    sys.firma_land,
  ].map((line) => line.trim()).filter(Boolean);
  const companyEmail = sys.firma_email.trim() || "bonjour@galeriederzeit.com";

  return (
    <div className="min-h-screen bg-white print:bg-white">
      {/* Print-Button (nur Bildschirm) */}
      <div className="print:hidden p-4 bg-vintage-parchment border-b border-vintage-sand flex items-center justify-between">
        <p className="text-sm font-sans text-vintage-brown">Акт начисления #{belegnr}</p>
        <PrintButton />
      </div>

      {/* Beleg-Inhalt (druckbar) */}
      <div className="max-w-3xl mx-auto p-4 sm:p-12 print:p-0 font-sans text-black">
        {/* Kopfzeile */}
        <div className="flex flex-col gap-6 sm:flex-row sm:justify-between sm:items-start mb-8 sm:mb-12 border-b-2 border-black pb-6 print:flex-row print:justify-between">
          <div>
            <p className="text-vintage-gold text-2xl tracking-widest mb-1">✦</p>
            <h1 className="font-serif text-3xl text-black">{companyName}</h1>
            <p className="text-sm text-black/70 mt-2">
              {companyAddress.map((line) => <span key={line}>{line}<br/></span>)}
              {companyEmail}
            </p>
          </div>
          <div className="text-left sm:text-right print:text-right">
            <h2 className="font-serif text-2xl text-black mb-1">Акт начисления</h2>
            <p className="text-sm text-black/70">№ акта: <strong>{belegnr}</strong></p>
            <p className="text-sm text-black/70">Дата: <strong>{datum}</strong></p>
          </div>
        </div>

        {/* Empfänger */}
        <div className="mb-10">
          <p className="text-xs uppercase tracking-widest text-black/50 mb-2">Начисление для</p>
          <p className="text-base text-black font-serif">
            {affiliate.vorname} {affiliate.nachname}
          </p>
          <p className="text-sm text-black/70">{affiliate.email}</p>
          {affiliate.steuer_id && (
            <p className="text-sm text-black/70 mt-1">Налоговый ID: {affiliate.steuer_id}</p>
          )}
        </div>

        {/* Provisionen: Karten auf schmalen Displays, Tabelle für Desktop/Druck. */}
        <div className="mb-8 space-y-3 sm:hidden print:hidden">
          {provisionenRes.rows.map(p => (
            <article key={p.id} className="border border-black/20 p-3">
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 font-serif text-black">Партнёрская комиссия{p.produkt_name ? ` – ${p.produkt_name}` : ""}</p>
                <p className="shrink-0 font-serif text-black">{formatPreis(p.betrag_cent / 100)}</p>
              </div>
              <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-black/10 pt-2 text-xs text-black/70">
                <div><dt>Уровень</dt><dd className="mt-1 text-black">L{p.ebene}</dd></div>
                <div className="text-right"><dt>База</dt><dd className="mt-1 text-black">{formatPreis(p.verkaufspreis_cent / 100)}</dd></div>
                <div className="text-right"><dt>Ставка</dt><dd className="mt-1 text-black">{p.satz_prozent}%</dd></div>
              </dl>
            </article>
          ))}
          <div className="flex items-end justify-between gap-4 border-t-2 border-black pt-3 font-serif"><span>Итого</span><span className="text-xl">{formatPreis(auszahlung.betrag_cent / 100)}</span></div>
        </div>
        <table className="hidden w-full mb-8 border-collapse text-sm sm:table print:table">
          <thead>
            <tr className="border-b-2 border-black">
              <th className="text-left  py-2 text-xs uppercase tracking-widest font-normal">Описание</th>
              <th className="text-center py-2 text-xs uppercase tracking-widest font-normal">Уровень</th>
              <th className="text-right py-2 text-xs uppercase tracking-widest font-normal">База</th>
              <th className="text-right py-2 text-xs uppercase tracking-widest font-normal">Ставка</th>
              <th className="text-right py-2 text-xs uppercase tracking-widest font-normal">Сумма</th>
            </tr>
          </thead>
          <tbody>
            {provisionenRes.rows.map(p => (
              <tr key={p.id} className="border-b border-black/20">
                <td className="py-2 text-black">
                  Партнёрская комиссия{p.produkt_name ? ` – ${p.produkt_name}` : ""}
                </td>
                <td className="py-2 text-center text-black/70">L{p.ebene}</td>
                <td className="py-2 text-right text-black/70">{formatPreis(p.verkaufspreis_cent / 100)}</td>
                <td className="py-2 text-right text-black/70">{p.satz_prozent}%</td>
                <td className="py-2 text-right text-black font-serif">{formatPreis(p.betrag_cent / 100)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black">
              <td colSpan={4} className="py-3 text-right font-serif text-base">Итого</td>
              <td className="py-3 text-right font-serif text-xl">{formatPreis(auszahlung.betrag_cent / 100)}</td>
            </tr>
          </tfoot>
        </table>

        {/* Steuer-Hinweis */}
        <div className="mb-8 p-4 border border-black/20 bg-black/5">
          {affiliate.ist_kleinunternehmer ? (
            <p className="text-xs text-black leading-relaxed">
              <strong>Примечание:</strong> Согласно § 19 Abs. 1 UStG НДС не начисляется
              (режим малого предпринимателя). Указанная сумма является окончательной.
            </p>
          ) : (
            <p className="text-xs text-black leading-relaxed">
              <strong>Примечание:</strong> Этот акт начисления выставляется получателем услуги
              (Galerie der Zeit) согласно § 14 Abs. 2 Satz 2 UStG. Пожалуйста, проверьте его
              и при необходимости направьте письменное возражение в течение 14 дней.
              {!affiliate.steuer_id && <> Пожалуйста, сообщите Ваш налоговый номер.</>}
            </p>
          )}
        </div>

        {/* Zahlungsinfo */}
        <div className="mb-12 text-sm">
          <p className="text-xs uppercase tracking-widest text-black/50 mb-2">Способ оплаты</p>
          <p className="text-black">
            {auszahlung.methode === "sepa" ? "SEPA-перевод" : "PayPal"}
          </p>
          {auszahlung.status === "bezahlt" && auszahlung.bezahlt_am && (
            <p className="text-xs text-black/70 mt-1">
              Оплачено {new Date(auszahlung.bezahlt_am).toLocaleDateString("ru-RU")}
            </p>
          )}
          {auszahlung.status === "erstellt" && (
            <p className="text-xs text-black/70 mt-1">Статус: платёж готовится</p>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-black/20 pt-6 text-xs text-black/50 leading-relaxed">
          <p>
            {companyName} · Партнёрская программа<br/>
            По вопросам обращайтесь на {companyEmail}
          </p>
          <p className="mt-2">
            Этот акт начисления создан автоматически и действителен без подписи.
          </p>
        </div>
      </div>

      {/* Print-Styles */}
      <style>{`
        @media print {
          @page { margin: 1.5cm; }
          body { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
        }
      `}</style>
    </div>
  );
}
