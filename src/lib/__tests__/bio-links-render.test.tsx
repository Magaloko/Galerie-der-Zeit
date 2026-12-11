import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { LinkInBio } from "@/components/links/link-in-bio";
import { metadata } from "@/app/links/page";

it("renders only available configured links with native handlers and safe external attributes", () => {
  const html = renderToStaticMarkup(<LinkInBio config={[
    { id: "chat", type: "whatsapp", label: "Chat with us", url: "https://wa.me/77001234567", active: true },
    { id: "mail", type: "email", label: "Send email", url: "mailto:hello@example.com", active: true },
    { id: "later", type: "tiktok", label: "Not yet available", url: "", active: true },
    { id: "off", type: "phone", label: "Disabled phone", url: "tel:+77001234567", active: false },
  ]} />);
  expect(html).toContain('href="https://wa.me/77001234567" target="_blank" rel="noopener noreferrer"');
  expect(html).toContain('href="mailto:hello@example.com"');
  expect(html).not.toContain('href="mailto:hello@example.com" target=');
  expect(html).not.toContain("Not yet available");
  expect(html).not.toContain("Disabled phone");
  expect(html).toContain('aria-label="Коллекция и контакты"');
  expect(html).not.toContain("<button");
});

it("gives the bio page its own canonical and social preview", () => {
  expect(metadata.alternates?.canonical).toBe("/links");
  expect(metadata.openGraph).toMatchObject({ url: "/links", type: "website", siteName: "Galerie der Zeit" });
  expect(metadata.twitter).toMatchObject({ card: "summary_large_image" });
});
