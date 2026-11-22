"use client";

import { Mail, MessageCircle, Printer } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { markPoSentAction } from "@/app/inventory-actions";
import { toast } from "@/components/toaster";

/**
 * Send a PO: WhatsApp (wa.me) and email (mailto:) open on the user's own device with the text filled in;
 * nothing is sent from the server. Using either marks the PO as sent.
 */
export function PoSendButtons({ poId, wa, mail, printHref, supplierHref }: { poId: string; wa: string | null; mail: string | null; printHref: string; supplierHref: string }) {
  const [, start] = useTransition();
  const mark = (via: "whatsapp" | "email") =>
    start(async () => {
      const f = new FormData();
      f.set("id", poId);
      f.set("via", via);
      const r = await markPoSentAction(null, f);
      if (r && !r.ok) toast(false, r.message);
    });
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={printHref} className="btn">
        <Printer aria-hidden className="size-4" />
        Cetak / Unduh PDF
      </Link>
      {wa ? (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn" onClick={() => mark("whatsapp")}>
          <MessageCircle aria-hidden className="size-4" />
          Kirim via WhatsApp
        </a>
      ) : (
        <Link href={supplierHref} className="btn-ghost">
          <MessageCircle aria-hidden className="size-4" />
          Isi nomor WhatsApp pemasok
        </Link>
      )}
      {mail ? (
        <a href={mail} className="btn" onClick={() => mark("email")}>
          <Mail aria-hidden className="size-4" />
          Kirim via email
        </a>
      ) : (
        <Link href={supplierHref} className="btn-ghost">
          <Mail aria-hidden className="size-4" />
          Isi email pemasok
        </Link>
      )}
    </div>
  );
}
