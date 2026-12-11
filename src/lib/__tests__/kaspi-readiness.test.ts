import { beforeEach, describe, expect, it, vi } from "vitest";

const settingsMock = vi.hoisted(() => vi.fn());
const blocked = vi.hoisted(() => vi.fn(async()=>false));
vi.mock("@/lib/db/feature-flags",()=>({kaufenGesperrt:blocked}));
vi.mock("@/lib/db/system-einstellungen", () => ({
  systemEinstellungenLaden: settingsMock,
}));

import { kaspiCheckoutBereitschaftPruefen } from "../payment/kaspi";

describe("kaspiCheckoutBereitschaftPruefen", () => {
  beforeEach(() => {settingsMock.mockReset();blocked.mockResolvedValue(false);});

  it("blocks Kaspi checkout when the central shop guard disables purchases",async()=>{
    blocked.mockResolvedValue(true);
    settingsMock.mockResolvedValue({payment_kaspi_enabled:true,payment_kaspi_trade_point_id:'test',payment_kaspi_api_key:'test',payment_kaspi_mode:'test',payment_kaspi_webhook_secret:'test'});
    await expect(kaspiCheckoutBereitschaftPruefen()).rejects.toThrow('Kauf ist derzeit gesperrt');
  });

  it("scheitert vor Provider-Claim bei fehlender lokaler Konfiguration", async () => {
    settingsMock.mockResolvedValue({
      payment_kaspi_enabled: true,
      payment_kaspi_trade_point_id: "",
      payment_kaspi_api_key: "",
      payment_kaspi_mode: "test",
      payment_kaspi_webhook_secret: "secret",
    });
    await expect(kaspiCheckoutBereitschaftPruefen()).rejects.toThrow("TradePointId oder ApiKey fehlt");
  });
});
