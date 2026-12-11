import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SIGNATURE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export const CHECKOUT_CLIENT_COOKIE = "gdt_checkout_client";

export function isCheckoutGuestId(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_V4_PATTERN.test(value);
}

export function checkoutIdempotencySecret(): string {
  const secret = process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET für Checkout-Idempotenz fehlt");
  }
  return secret ?? "gdt-checkout-development-only";
}

export function checkoutIdempotencySubject(
  customerId: string | null | undefined,
  guestClientId: string | null | undefined,
): string | null {
  if (customerId) return `customer:${customerId}`;
  return guestClientId && UUID_V4_PATTERN.test(guestClientId)
    ? `guest:${guestClientId}`
    : null;
}

export function issueCheckoutIdempotencyKey(
  subject: string,
  secret: string,
  createId: () => string = randomUUID,
): string {
  const id = createId();
  if (!UUID_V4_PATTERN.test(id)) throw new Error("Ungültige Checkout-Attempt-ID");
  return `${id}.${sign(id, subject, secret)}`;
}

export function verifyCheckoutIdempotencyKey(
  token: string | null,
  subject: string,
  secret: string,
): string | null {
  if (!token) return null;
  const [id, signature, extra] = token.split(".");
  if (extra !== undefined || !UUID_V4_PATTERN.test(id ?? "") || !SIGNATURE_PATTERN.test(signature ?? "")) {
    return null;
  }

  const expected = sign(id, subject, secret);
  const actualBuffer = Buffer.from(signature, "utf8");
  const expectedBuffer = Buffer.from(expected, "utf8");
  if (actualBuffer.length !== expectedBuffer.length) return null;
  return timingSafeEqual(actualBuffer, expectedBuffer) ? id : null;
}

export function stripeCheckoutIdempotencyKey(orderId: string): string {
  return `checkout-order:${orderId}`;
}

export function checkoutRequestHash(value: unknown): string {
  return createHash("sha256").update(stableStringify(value)).digest("hex");
}

function sign(id: string, subject: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(`checkout-idempotency:v1:${subject}:${id}`)
    .digest("base64url");
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;

  const object = value as Record<string, unknown>;
  return `{${Object.keys(object)
    .sort()
    .map(key => `${JSON.stringify(key)}:${stableStringify(object[key])}`)
    .join(",")}}`;
}
