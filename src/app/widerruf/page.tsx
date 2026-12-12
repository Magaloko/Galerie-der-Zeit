import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Returns & Cancellation Policy",
  description: "14-day right of withdrawal and return policy for Galerie der Zeit.",
};

export default function WiderrufPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-12 text-sm leading-relaxed">
      <h1 className="font-serif text-3xl mb-6">Returns &amp; Cancellation Policy</h1>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">1. 14-Day Right of Withdrawal</h2>
        <p>
          In accordance with EU consumer protection directives and Austrian distance-selling law
          (FAGG), private collectors have the right to withdraw from a purchase within
          14 calendar days from the date of delivery, without giving any reason.
        </p>
        <p className="mt-2">
          To meet the withdrawal deadline, it is sufficient to send your return notice before the
          14-day period has expired.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">2. Conditions for Returns</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>The piece must be returned in the exact condition in which it was received, unaltered and accompanied by any provenance certificates, tags, and protective packaging.</li>
          <li>Proof of purchase (order confirmation or invoice number) must be included.</li>
          <li>Returns may be initiated via your client account or by emailing our concierge team listed on the Contact page.</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">3. Exceptions to the Right of Withdrawal</h2>
        <p>Unless a piece arrives damaged or materially differs from its catalog description, the right of withdrawal does not apply to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Bespoke restorations, custom framing, or pieces altered at the buyer&apos;s request;</li>
          <li>Digital content or electronic gift certificates once delivered or redeemed;</li>
          <li>Purchases made by commercial/trade (B2B) buyers outside statutory consumer protections.</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">4. Damaged or Misdescribed Pieces</h2>
        <p>
          Every vintage and antique piece is carefully inspected and photographed before dispatch.
          Because our items are authentic historical objects, minor age-appropriate patina is part
          of their character and is documented in the listing.
        </p>
        <p className="mt-2">
          If an item arrives damaged in transit or differs materially from its description, please
          notify us within 48 hours of delivery with photographs of the parcel and item. We will
          arrange an insured return and full refund, including original shipping costs.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">5. Refund Process</h2>
        <p>
          Once the returned piece arrives at our Vienna gallery and passes inspection, refunds are
          issued to your original payment method within 10 business days. For international returns
          outside the EU, please mark the customs declaration clearly as &ldquo;Returned Goods&rdquo;
          so unnecessary duties are avoided.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">6. How to Initiate a Return</h2>
        <ol className="list-decimal pl-5 space-y-1">
          <li>Sign in to your client account or write to us via the Contact page.</li>
          <li>Include your order number (e.g. GDT-XXXX) and whether you prefer a refund or gallery credit.</li>
          <li>Pack the object securely in its original protective packaging with all accompanying documents.</li>
          <li>Ship the parcel via insured, tracked courier to our Vienna return address provided upon authorization.</li>
        </ol>
      </section>

      <div className="mt-8 p-4 border border-vintage-sand/40 text-vintage-dust text-xs">
        <strong>Notice:</strong> This policy reflects standard EU and Austrian distance-selling
        guidelines. Final review by qualified legal counsel is recommended.
      </div>
    </main>
  );
}
