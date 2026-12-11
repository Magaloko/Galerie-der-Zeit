import type { Locale } from "@/i18n/types";

const enCopy = {
  location: "Vienna · Worldwide Shipping",
  eyebrow: "Curated by the Gallery",
  heading: "Available now.",
  intro: "Rare European vintage jewelry, watches, and antiques — ready to ship or sourced from Vienna.",
  selection: "Take a closer look",
  all: "View full catalog",
  filterAll: "All",
  filterAlmaty: "In Stock · Ready to Ship",
  filterVienna: "From Vienna",
  badgeAlmaty: "In Stock",
  badgeVienna: "Vienna",
  locAlmaty: "In Stock · Ready to Ship",
  locVienna: "Ships from Vienna",
  filterEmpty: "No pieces in this filter right now — explore the full catalog.",
  contact: "Get in touch",
  reassurance: "Would you like to know more about a piece? We are happy to answer any questions.",
  empty: "We are preparing a new selection. Get in touch and we will help you find something special.",
  unavailable: "We could not load the selection right now. Try opening the catalog or get in touch.",
  returns: "Returns",
  skip: "Skip to pieces",
  city: "Vienna · Worldwide",
};

const copy = {
  en: enCopy,
  ru: enCopy,
  kz: enCopy,
};

export function discoveryCopy(locale: Locale) {
  return copy[locale === "ru" || locale === "kz" ? locale : "en"];
}
