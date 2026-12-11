import { expect, it } from "vitest";
import { activeBioLinks, bioLinkDestination, type BioLink } from "@/config/links";

it("keeps configured order and hides disabled, empty and unusable destinations", () => {
  const item: BioLink = { id: "one", type: "website", label: "One", url: "/katalog", active: true };
  const links = activeBioLinks([
    item, { ...item, id: "disabled", active: false }, { ...item, id: "blank", url: "  " },
    { ...item, id: "unsafe", url: "javascript:alert(1)" },
    { ...item, id: "two", url: "https://t.me/gallery" },
  ]);
  expect(links.map(link => link.id)).toEqual(["one", "two"]);
});

it("uses native mail/phone handlers and safe new tabs for messenger HTTPS fallbacks", () => {
  expect(bioLinkDestination("mailto:hello@example.com")).toEqual({ href: "mailto:hello@example.com" });
  expect(bioLinkDestination("tel:+77001234567")).toEqual({ href: "tel:+77001234567" });
  expect(bioLinkDestination("/katalog")).toEqual({ href: "/katalog" });
  for (const href of ["https://wa.me/77001234567", "https://t.me/gallery?startapp"]) {
    expect(bioLinkDestination(href)).toEqual({ href, target: "_blank", rel: "noopener noreferrer" });
  }
  expect(bioLinkDestination("//example.com")).toBeNull();
  expect(bioLinkDestination("https://user:password@example.com")).toBeNull();
});

it("offers exactly the approved public WhatsApp contact", () => {
  const whatsapp = activeBioLinks().filter(link => link.type === "whatsapp");
  expect(whatsapp.map(link => link.destination.href)).toEqual(["https://wa.me/436781228875"]);
});
