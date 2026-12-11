import { Camera, PackageCheck, ShieldCheck } from "lucide-react";

const TRUST_ITEMS = [
  {
    icon: ShieldCheck,
    title: "Authenticity & Personal Curation",
    text: "Every piece is hand-selected in Europe with careful inspection of hallmarks and condition.",
  },
  {
    icon: PackageCheck,
    title: "Careful Multi-Layer Packaging",
    text: "We securely pack delicate porcelain, glass, jewelry, and antiques for safe international transit.",
  },
  {
    icon: Camera,
    title: "Additional Photos & Video on Request",
    text: "We are happy to send close-up shots, hallmark details, and a short video before you order.",
  },
] as const;

export function ProductTrustBlock() {
  return (
    <ul
      data-product-trust-block
      aria-label="Guarantees and packaging"
      className="mt-4 space-y-2.5 border-t pt-3.5 text-xs leading-relaxed"
      style={{
        borderColor: "var(--color-line)",
        color: "var(--color-ink-soft)",
      }}
    >
      {TRUST_ITEMS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-start gap-2.5">
          <Icon
            size={15}
            aria-hidden
            className="mt-0.5 shrink-0"
            style={{ color: "var(--color-coral-deep, var(--color-coral))" }}
          />
          <div>
            <p className="font-medium" style={{ color: "var(--color-ink)" }}>
              {title}
            </p>
            <p className="mt-0.5">{text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
