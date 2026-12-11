import { afterEach, describe, expect, it } from "vitest";
import { sendEmailStrict } from "../email";

const originalProvider = process.env.EMAIL_PROVIDER;
const originalBrevo = process.env.BREVO_API_KEY;
const originalResend = process.env.RESEND_API_KEY;

afterEach(() => {
  if (originalProvider === undefined) delete process.env.EMAIL_PROVIDER;
  else process.env.EMAIL_PROVIDER = originalProvider;
  if (originalBrevo === undefined) delete process.env.BREVO_API_KEY;
  else process.env.BREVO_API_KEY = originalBrevo;
  if (originalResend === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = originalResend;
});

describe("sendEmailStrict", () => {
  it("wirft ohne konfigurierte Provider-Credentials statt Erfolg vorzutäuschen", async () => {
    process.env.EMAIL_PROVIDER = "brevo";
    delete process.env.BREVO_API_KEY;
    await expect(sendEmailStrict({
      to: [{ email: "kunde@example.com" }],
      subject: "Bestellung",
      htmlContent: "<p>ok</p>",
    })).rejects.toThrow("BREVO_API_KEY");
  });
});
