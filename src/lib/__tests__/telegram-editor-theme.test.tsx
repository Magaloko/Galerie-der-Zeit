import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const source = (path: string) => readFileSync(resolve(process.cwd(), path), "utf8");

function cssRule(css: string, selector: string) {
  const match = css.match(new RegExp(`\\${selector}\\s*\\{([\\s\\S]*?)\\n\\}`, "m"));
  expect(match, `${selector} must be available to Telegram product editors`).not.toBeNull();
  return match![1];
}

function colorValue(rule: string, token: string) {
  const match = rule.match(new RegExp(`${token}:\\s*(#[0-9a-f]{6})`, "i"));
  expect(match, `${token} must have an explicit hexadecimal fallback`).not.toBeNull();
  return match![1];
}

function contrastRatio(foreground: string, background: string) {
  const luminance = (hex: string) => {
    const channels = hex.slice(1).match(/.{2}/g)!.map(channel => parseInt(channel, 16) / 255);
    const linear = channels.map(channel => channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4);
    return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
  };
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (light + 0.05) / (dark + 0.05);
}

it("gives Telegram editor controls coherent semantic surface and foreground tokens", () => {
  const layout = source("src/app/(telegram)/layout.tsx");
  const css = source("src/app/globals.css");
  const control = cssRule(css, ".tg-editor-control");

  for (const token of [
    "--tg-app-bg",
    "--tg-app-surface",
    "--tg-app-control",
    "--tg-app-text",
    "--tg-app-hint",
    "--tg-app-border",
  ]) {
    expect(layout).toContain(token);
  }

  expect(control).toMatch(/background:\s*var\(--tg-app-control\)/);
  expect(control).toMatch(/color:\s*var\(--tg-app-text\)/);
  expect(control).toMatch(/border:\s*1px solid var\(--tg-app-border\)/);
  expect(control).not.toContain("--color-bone");
  expect(control).not.toContain("--tg-theme-text-color");
});

it("keeps Telegram editor fallback text states at WCAG AA contrast in light and dark themes", () => {
  const css = source("src/app/globals.css");
  const light = cssRule(css, ":root");
  const dark = cssRule(css, '[data-tg-theme="dark"]');

  expect(contrastRatio(colorValue(light, "--tg-app-on-accent"), "#E8703A")).toBeGreaterThanOrEqual(4.5);

  for (const token of ["--tg-app-label", "--tg-app-error", "--tg-app-success"]) {
    expect(contrastRatio(colorValue(light, token), "#FAF7F1")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colorValue(dark, token), "#1F2024")).toBeGreaterThanOrEqual(4.5);
  }

  expect(cssRule(css, ".tg-editor-label")).toMatch(/color:\s*var\(--tg-app-label\)/);
  expect(cssRule(css, ".tg-editor-chip--active")).toMatch(/color:\s*var\(--tg-app-on-accent\)/);
  expect(cssRule(css, ".tg-editor-feedback--error")).toMatch(/color:\s*var\(--tg-app-error\)/);
  expect(cssRule(css, ".tg-editor-feedback--success")).toMatch(/color:\s*var\(--tg-app-success\)/);
});
