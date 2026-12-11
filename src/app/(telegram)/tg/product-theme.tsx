"use client";

import type { ReactNode } from "react";
import { useCatalogTheme } from "./catalog-theme";
import "./catalog-ui.css";

export function ProductTheme({ children }: { children: ReactNode }) {
  const theme = useCatalogTheme();
  return <main className="tg-product pb-32" data-catalog-theme={theme}>{children}</main>;
}
