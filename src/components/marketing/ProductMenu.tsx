"use client";

import { Menu } from "lucide-react";
import type { ReactNode } from "react";

export function ProductMenu({ children }: { children: ReactNode }) {
  return (
    <details
      className="product-menu"
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) {
          event.currentTarget.open = false;
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && event.currentTarget.open) {
          event.currentTarget.open = false;
          event.currentTarget.querySelector("summary")?.focus();
        }
      }}
    >
      <summary aria-label="Product menu"><Menu size={20} aria-hidden="true" /></summary>
      {children}
    </details>
  );
}
