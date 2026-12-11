import { describe, expect, it } from "vitest";
import { buildAdminMainMenu } from "@/lib/telegram/admin-bot-menu";

describe("Telegram admin bot menu", () => {
  it("offers the daily admin areas including VIP management", () => {
    const menu = buildAdminMainMenu("https://galerie.example");
    const buttons = menu.inline_keyboard.flat();
    const destinations = buttons.flatMap(button => "web_app" in button ? [button.web_app.url] : []);

    expect(destinations).toEqual(expect.arrayContaining([
      "https://galerie.example/tg/admin",
      "https://galerie.example/tg/admin/produkte/neu",
      "https://galerie.example/tg/admin/vip",
      "https://galerie.example/tg/admin/orders",
      "https://galerie.example/tg/admin/produkte",
      "https://galerie.example/tg/admin/kunden",
      "https://galerie.example/tg/admin/statistik",
    ]));
  });
});
