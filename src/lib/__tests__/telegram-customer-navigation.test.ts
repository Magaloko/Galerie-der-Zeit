import { beforeEach, describe, expect, it, vi } from "vitest";
import { handleCustomerCommand } from "@/lib/telegram/customer-commands";
import { linkedHelpText } from "@/lib/telegram/bot-menu";
import type { Customer } from "@/types/commerce";

const { send, db } = vi.hoisted(() => ({ send: vi.fn().mockResolvedValue({}), db: vi.fn().mockResolvedValue({ rows: [] }) }));
vi.mock("@/lib/db", () => ({ query: db }));
vi.mock("@/lib/telegram/client", () => ({ sendMessage: send, sendRichMessage: vi.fn().mockResolvedValue({}) }));
vi.mock("@/lib/site-url", () => ({ getSiteUrl: () => "https://galerie.example" }));
const ctx = { botToken: "offline-test", chatId: 123, messageThreadId: 7, customer: { id: "customer-id" } as Customer };

beforeEach(() => { vi.clearAllMocks(); db.mockResolvedValue({ rows: [] }); });

describe("customer command next actions", () => {
  it.each(["/orders", "/status", "/status invalid", "/status 42", "/wishlist", "/help"])("offers home and contact after %s without losing the topic", async command => {
    expect(await handleCustomerCommand(command, ctx)).toBe(true);
    const [, , , options] = send.mock.calls.at(-1)!;
    expect(options.message_thread_id).toBe(7);
    expect(options.reply_markup.inline_keyboard.flat()).toEqual(expect.arrayContaining([
      expect.objectContaining({ callback_data: "menu" }), expect.objectContaining({ callback_data: "contact" }),
    ]));
  });
  it("reuses the same linked help instead of a second command list", async () => {
    await handleCustomerCommand("/help", ctx);
    expect(send.mock.calls.at(-1)?.[2]).toBe(linkedHelpText("https://galerie.example"));
  });
  it("explains where saved favourites are without promising future bot features", async () => {
    await handleCustomerCommand("/wishlist", ctx);
    expect(send.mock.calls.at(-1)?.[2]).not.toContain("будущей версии");
    expect(send.mock.calls.at(-1)?.[3].reply_markup.inline_keyboard.flat()).toContainEqual(expect.objectContaining({ web_app: { url: "https://galerie.example/tg/wunschliste" } }));
  });
  it("keeps order lookups scoped to the current customer", async () => {
    await handleCustomerCommand("/status 42", ctx);
    expect(db.mock.calls[0][0]).toContain("WHERE customer_id = $1 AND order_number = $2");
    expect(db.mock.calls[0][1]).toEqual(["customer-id", 42]);
  });
  it("offers the exact order detail page with home after a successful status lookup", async () => {
    db.mockResolvedValue({ rows: [{ id: "order-id", order_number: 42, status: "paid", total_cents: 1500000, waehrung: "KZT", erstellt_am: "2026-01-01", tracking_nummer: "<track>" }] });
    await handleCustomerCommand("/status 42", ctx);
    expect(send.mock.calls.at(-1)?.[2]).toContain("&lt;track&gt;");
    expect(send.mock.calls.at(-1)?.[3].reply_markup.inline_keyboard.flat()).toEqual(expect.arrayContaining([
      expect.objectContaining({ web_app: { url: "https://galerie.example/tg/orders/order-id" } }),
      expect.objectContaining({ callback_data: "menu" }),
    ]));
  });
});

it('opens favorites in the Telegram Mini App for legacy favorite aliases',async()=>{
 await handleCustomerCommand('/favoriten',{botToken:'test',chatId:42,customer:{id:'c'} as Customer});
 expect(send.mock.calls[0][3].reply_markup.inline_keyboard[0][0].web_app.url).toBe('https://galerie.example/tg/wunschliste');
});
