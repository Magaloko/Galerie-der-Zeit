export type VipSourcePlatform = "vinted" | "willhaben" | "instagram" | "sonst";

export interface VipSourceLink {
  url: string;
  platform: VipSourcePlatform;
  titleSuggestion: string;
}

export class VipSourceLinkError extends Error {
  constructor() {
    super("Ungültiger VIP-Quell-Link");
    this.name = "VipSourceLinkError";
  }
}

function isPlatformHost(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function platformFor(hostname: string): VipSourcePlatform {
  if (isPlatformHost(hostname, "vinted.at") || isPlatformHost(hostname, "vinted.de")) return "vinted";
  if (isPlatformHost(hostname, "willhaben.at")) return "willhaben";
  if (isPlatformHost(hostname, "instagram.com")) return "instagram";
  return "sonst";
}

function titleFromPath(pathname: string): string {
  let lastSegment = pathname.split("/").filter(Boolean).at(-1) ?? "";
  try { lastSegment = decodeURIComponent(lastSegment); }
  catch { /* Keep a usable suggestion for malformed percent escapes. */ }
  const withoutItemId = lastSegment.replace(/^\d+-/, "");
  return withoutItemId
    .split("-")
    .filter(Boolean)
    .join(" ")
    .replace(/^./, char => char.toUpperCase());
}

export function parseVipSourceLink(raw: string): VipSourceLink {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new VipSourceLinkError();
  }

  if (url.protocol !== "https:" || url.username || url.password) {
    throw new VipSourceLinkError();
  }

  url.hash = "";
  url.hostname = url.hostname.toLowerCase();

  return {
    url: url.toString(),
    platform: platformFor(url.hostname),
    titleSuggestion: titleFromPath(url.pathname),
  };
}
