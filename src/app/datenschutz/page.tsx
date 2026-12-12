import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "Privacy Policy of Galerie der Zeit — how we collect, use, and protect your personal data.",
};

export default function DatenschutzPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-12 text-sm leading-relaxed">
      <h1 className="font-serif text-3xl mb-6">Privacy Policy</h1>
      <p className="mb-6 text-vintage-dust">
        This Privacy Policy explains how Galerie der Zeit (Vienna, Austria) collects, uses, stores,
        and protects personal data in accordance with the European Union General Data Protection
        Regulation (GDPR) and applicable Austrian data protection law (DSG).
      </p>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">1. Data Controller</h2>
        <p>
          The controller responsible for data processing is the legal entity listed on our{" "}
          <a href="/impressum" className="underline">Legal Notice / Imprint</a> page. We process
          personal data strictly on the basis of contractual necessity, your explicit consent,
          legitimate business interests, or legal obligations (Art. 6 GDPR).
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">2. Data We Collect</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Contact &amp; identity details: first name, last name, email address, phone number.</li>
          <li>Address details: international shipping address and/or billing address.</li>
          <li>Payment &amp; invoicing details: payment method (credit/debit card, PayPal, bank transfer, or cryptocurrency) and tax/VAT ID for business clients.</li>
          <li>Technical data: hashed IP address, browser type, essential cookies, and device metadata.</li>
          <li>Order history, collector preferences, and correspondence with our concierge team.</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">3. Purposes of Processing</h2>
        <ul className="list-disc pl-5 space-y-1">
          <li>Fulfillment of purchase agreements, insured packaging, and worldwide shipping.</li>
          <li>Processing of payments, deposits, customs documentation, and refunds.</li>
          <li>Customer support, provenance inquiries, and handling of claims or returns.</li>
          <li>Sending curated gallery newsletters and arrival alerts (only with your prior consent).</li>
          <li>Maintaining platform security and preventing fraud.</li>
          <li>Compliance with statutory retention and accounting obligations under Austrian and EU law.</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">4. Sharing Data with Third Parties</h2>
        <p>We only share personal data with authorized partners required to fulfill your order:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Insured international courier and customs brokerage services;</li>
          <li>Payment service providers (Stripe, PayPal, banking institutions, and crypto payment gateways);</li>
          <li>Secure European IT infrastructure and hosting providers;</li>
          <li>Public authorities where legally required.</li>
        </ul>
        <p className="mt-2">We never sell or rent your personal data to third parties for marketing purposes.</p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">5. Data Security &amp; Retention</h2>
        <p>We apply strict technical and organizational safeguards:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Encryption of sensitive personal and payment metadata;</li>
          <li>Two-factor authentication for administrative access;</li>
          <li>Audit logging of administrative actions involving personal data;</li>
          <li>Least-privilege access controls across all systems;</li>
          <li>End-to-end encrypted data transmission (HTTPS/TLS).</li>
        </ul>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">6. Cookies &amp; Analytics</h2>
        <p>
          Essential cookies are required for shopping bag functionality and account authentication.
          Optional website analytics are only activated after your explicit consent via our cookie
          banner. Refusing analytics does not restrict browsing the catalog or placing orders. You
          may update or withdraw your cookie preferences at any time.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">7. Your Rights Under GDPR</h2>
        <p>You have the right to:</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>Request access to the personal data we hold about you (Art. 15 GDPR);</li>
          <li>Request rectification or erasure of your personal data (Art. 16 &amp; 17 GDPR);</li>
          <li>Restrict or object to processing and request data portability (Art. 18, 20 &amp; 21 GDPR);</li>
          <li>Withdraw previously given consent at any time;</li>
          <li>Lodge a complaint with the Austrian Data Protection Authority (Datenschutzbehörde) or your local EU supervisory authority.</li>
        </ul>
        <p className="mt-2">
          To exercise any of these rights, please contact us via our Contact page or the email
          address listed in our Legal Notice.
        </p>
      </section>

      <section className="mb-6">
        <h2 className="font-semibold mb-2">8. Changes to This Policy</h2>
        <p>
          We may update this Privacy Policy from time to time to reflect legal or operational
          changes. The current version is always published on this page.
        </p>
      </section>

      <div className="mt-8 p-4 border border-vintage-sand/40 text-vintage-dust text-xs">
        <strong>Notice:</strong> This Privacy Policy is provided for general compliance with EU GDPR
        and Austrian data protection standards. Final review by qualified legal counsel is recommended.
      </div>
    </main>
  );
}
