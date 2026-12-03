"use client";

import { useState } from "react";
import { matchBarcode, parseGs1 } from "@/lib/inventory/barcodes";

type Item = { sku: string; barcode?: string };

/**
 * Scan field on the receive form: a GS1-128 label (AI 01 GTIN, 10 lot, 17 expiry, 30 count) fills the lot,
 * expiry and quantity of the matching line; a plain barcode adds one unit. Nothing is saved until
 * "Terima barang" is pressed.
 */
export function Gs1ReceiveScan({ formId, items }: { formId: string; items: Item[] }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [code, setCode] = useState("");

  function apply(raw: string) {
    const form = document.getElementById(formId) as HTMLFormElement | null;
    if (!form || !raw.trim()) return;
    const gs1 = parseGs1(raw);
    const p = matchBarcode(items, raw) ?? items.find((i) => i.sku.toUpperCase() === raw.trim().toUpperCase()) ?? null;
    if (!p) return setMsg({ ok: false, text: `Kode ${raw.trim()} tidak cocok dengan barang di PO ini` });
    const field = (name: string) => form.elements.namedItem(name) as HTMLInputElement | null;
    const qty = field(`rcv:${p.sku}`);
    const filled: string[] = [];
    if (gs1?.lot && field(`lot:${p.sku}`)) {
      field(`lot:${p.sku}`)!.value = gs1.lot;
      filled.push(`lot ${gs1.lot}`);
    }
    if (gs1?.expiry && field(`exp:${p.sku}`)) {
      field(`exp:${p.sku}`)!.value = gs1.expiry;
      filled.push(`kedaluwarsa ${gs1.expiry}`);
    }
    if (qty && !qty.disabled) {
      // A count (AI 30) sets the loose units; a plain scan adds one.
      const packs = field(`rcvu:${p.sku}`);
      if (packs && !gs1?.count) packs.value = "0";
      qty.value = String(gs1?.count ?? (packs ? Number(qty.value || 0) + 1 : Number(qty.value || 0) + 1));
      filled.push(`jumlah ${qty.value}`);
    }
    setMsg({ ok: true, text: `${p.sku}: ${filled.join(", ") || "ditemukan"}` });
  }

  return (
    <div className="border-b border-border p-4 md:p-5">
      <label htmlFor="gs1-scan" className="label">Scan label pemasok (GS1-128 atau barcode)</label>
      <div className="flex flex-wrap gap-2">
        <input
          id="gs1-scan"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            apply(code);
            setCode("");
          }}
          autoComplete="off"
          className="input min-w-56 flex-1 font-mono"
          placeholder="(01)…(17)…(10)…"
          aria-describedby="gs1-scan-msg"
        />
        <button type="button" className="btn" onClick={() => { apply(code); setCode(""); }}>Isi dari scan</button>
      </div>
      <p id="gs1-scan-msg" aria-live="polite" className={`mt-1 text-xs ${msg ? (msg.ok ? "text-success" : "text-danger") : "text-muted"}`}>
        {msg?.text ?? "Lot, tanggal kedaluwarsa, dan jumlah terisi otomatis dari label. Periksa lalu tekan Terima barang."}
      </p>
    </div>
  );
}
