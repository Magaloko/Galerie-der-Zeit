// @vitest-environment jsdom
import React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { KontaktClient } from "@/app/(telegram)/tg/kontakt/kontakt-client";
import { sourcingInquiry } from "@/lib/contact/sourcing-inquiry";
import { KontaktFormular } from "@/app/(public)/kontakt/kontakt-formular";
vi.mock("@/app/(public)/kontakt/actions", () => ({ kontaktSendenAction: async () => ({ ok: true }) }));
afterEach(() => { cleanup(); delete window.Telegram; vi.unstubAllGlobals(); });
it("opens an individual search inquiry without product or reservation context", () => {
  render(<KontaktClient produktId={null} produktName={null} intent="sourcing" />);
  expect(screen.getByRole("heading", { name: sourcingInquiry.betreff })).toBeTruthy();
  expect(screen.getByRole("textbox").textContent).toBe(sourcingInquiry.nachricht);
  const button = screen.getByRole("button", { name: /Отправить/ });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "Ищу серебряную вазу, бюджет 300 евро, доставка в Алматы." } });
  expect(button.hasAttribute("disabled")).toBe(false);
});
it("does not send the untouched search template", () => {
  Object.defineProperty(window, "Telegram", { configurable: true, value: { WebApp: { initData: "fixture-only" } } });
  const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
  render(<KontaktClient produktId={null} produktName={null} intent="sourcing" />);
  fireEvent.submit(screen.getByRole("textbox").closest("form")!);
  expect(fetch).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("requires a real search description in the website form too", () => {
  render(<KontaktFormular requiresEditing prefill={sourcingInquiry} labels={{ name: "Name", name_placeholder: "Name", email: "Email", email_placeholder: "Email", betreff: "Subject", betreff_placeholder: "Subject", nachricht: "Message", nachricht_placeholder: "Message", senden: "Send", gesendet: "Sent", danke: "Thanks" }} />);
  const button = screen.getByRole("button", { name: "Send" });
  expect(button.hasAttribute("disabled")).toBe(true);
  fireEvent.change(screen.getByLabelText(/Message/), { target: { value: "Ищу серебряную вазу, бюджет 300 евро, доставка в Алматы." } });
  expect(button.hasAttribute("disabled")).toBe(false);
});

it("sends reference photos without the untouched template, retains them on failure and retries the same request", async () => {
  Object.defineProperty(window, "Telegram", { configurable: true, value: { WebApp: { initData: "signed-telegram-fixture" } } });
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:photo-preview") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  const fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 503, json: async () => ({ error: "Попробуйте ещё раз" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ ok: true }) });
  vi.stubGlobal("fetch", fetch);
  render(<KontaktClient produktId={null} produktName={null} intent="sourcing" />);
  const photo = new File(["photo"], "reference.jpg", { type: "image/jpeg" });
  fireEvent.change(screen.getByLabelText("Выбрать фотографии"), { target: { files: [photo] } });
  expect(screen.getByRole("img", { name: "Фото 1" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
  await screen.findByRole("alert");
  expect(screen.getByRole("img", { name: "Фото 1" })).toBeTruthy();
  const first = fetch.mock.calls[0][1];
  expect(first.body).toBeInstanceOf(FormData);
  expect(first.headers["X-Telegram-Init-Data"]).toBe("signed-telegram-fixture");
  expect(first.headers["Content-Type"]).toBeUndefined();
  expect(first.body.getAll("photos")).toEqual([photo]);
  expect(first.body.get("text")).toBe("Фото для индивидуального поиска в Европе.");
  fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
  await screen.findByText("Куратор скоро ответит");
  expect(fetch.mock.calls[1][1].body.get("request_id")).toBe(first.body.get("request_id"));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo-preview");
});

it("removes a selected photo and rejects unsupported or oversized files without sending", () => {
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:remove") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  render(<KontaktClient produktId={null} produktName={null} intent="sourcing" />);
  const picker = screen.getByLabelText("Выбрать фотографии");
  fireEvent.change(picker, { target: { files: [new File(["photo"], "one.png", { type: "image/png" })] } });
  fireEvent.click(screen.getByRole("button", { name: "Удалить фото 1" }));
  expect(screen.queryByRole("img", { name: "Фото 1" })).toBeNull();
  expect(screen.getByRole("button", { name: "Отправить" }).hasAttribute("disabled")).toBe(true);
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:remove");
  fireEvent.change(picker, { target: { files: [new File(["svg"], "bad.svg", { type: "image/svg+xml" })] } });
  expect(screen.getByRole("alert").textContent).toMatch(/JPEG|JPG/);
  const large = new File(["photo"], "large.jpg", { type: "image/jpeg" });
  Object.defineProperty(large, "size", { value: 11 * 1024 * 1024 });
  fireEvent.change(picker, { target: { files: [large] } });
  expect(screen.getByRole("alert").textContent).toMatch(/10/);
});
it("preserves a short personalized caption when sending a photo", async () => {
  Object.defineProperty(window,"Telegram",{configurable:true,value:{WebApp:{initData:"signed-telegram-fixture"}}});
  Object.defineProperty(URL,"createObjectURL",{configurable:true,value:vi.fn(()=>"blob:caption")});
  Object.defineProperty(URL,"revokeObjectURL",{configurable:true,value:vi.fn()});
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({ok:true})});vi.stubGlobal("fetch",fetch);
  render(<KontaktClient produktId={null} produktName={null} intent="sourcing"/>);
  fireEvent.change(screen.getByLabelText("Выбрать фотографии"),{target:{files:[new File(["photo"],"ref.jpg",{type:"image/jpeg"})]}});
  fireEvent.change(screen.getByRole("textbox"),{target:{value:"ваза"}});
  fireEvent.click(screen.getByRole("button",{name:"Отправить"}));
  await screen.findByText("Куратор скоро ответит");
  expect(fetch.mock.calls[0][1].body.get("text")).toBe("ваза");
});
