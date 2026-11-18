"use client";

import { Printer } from "lucide-react";

export function PrintButton({ className = "btn-primary", label = "Cetak" }: { className?: string; label?: string }) {
  return (
    <button type="button" className={className} onClick={() => window.print()}>
      <Printer aria-hidden className="size-4" />
      {label}
    </button>
  );
}
