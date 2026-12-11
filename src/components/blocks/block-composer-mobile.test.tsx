// @vitest-environment jsdom
import React, { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { BlockComposer } from "./block-composer";
import type { LandingBlock } from "@/types/landing";

vi.mock("@/components/ui/toast-provider", () => ({ useToast: () => ({ error: vi.fn() }) }));
afterEach(cleanup);

it("edits the selected block beside its preview without changing other blocks", () => {
  function Editor() {
    const [blocks, setBlocks] = useState<LandingBlock[]>([{ type: "text", text: { ru: "Первый фрагмент" } }, { type: "text", text: { ru: "Второй фрагмент" } }]);
    return <BlockComposer blocks={blocks} onChange={setBlocks} uploadAction={async () => ({ ok: false })} mobileInlineEditing produktQuelleErlaubt={false} />;
  }
  render(<Editor />);
  fireEvent.click(screen.getByText("Второй фрагмент"));
  const editor = screen.getByText("Редактирование блока").parentElement!;
  fireEvent.change(within(editor).getByPlaceholderText(/Текст/), { target: { value: "Исправленный фрагмент" } });
  expect(screen.getByText("Первый фрагмент")).toBeTruthy();
  expect(screen.getByText("Исправленный фрагмент", { selector: "p" })).toBeTruthy();
});
