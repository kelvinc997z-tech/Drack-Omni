"use client";

import { Mail, MessageCircle, Printer } from "lucide-react";
import Link from "next/link";
import { useTransition } from "react";
import { markQuoteSentAction } from "@/app/sales-actions";
import { toast } from "@/components/toaster";

/** Send a quote: WhatsApp and email open on the user's device with the text filled in; using either marks it sent. */
export function QuoteSendButtons({ quoteId, wa, mail, printHref, customerHref, canMark }: { quoteId: string; wa: string | null; mail: string | null; printHref: string; customerHref: string; canMark: boolean }) {
  const [, start] = useTransition();
  const mark = (via: "whatsapp" | "email") =>
    canMark &&
    start(async () => {
      const f = new FormData();
      f.set("id", quoteId);
      f.set("via", via);
      const r = await markQuoteSentAction(null, f);
      if (r && !r.ok) toast(false, r.message);
    });
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={printHref} className="btn"><Printer aria-hidden className="size-4" /> Cetak / Unduh PDF</Link>
      {wa ? (
        <a href={wa} target="_blank" rel="noopener noreferrer" className="btn" onClick={() => mark("whatsapp")}><MessageCircle aria-hidden className="size-4" /> Kirim via WhatsApp</a>
      ) : (
        <Link href={customerHref} className="btn-ghost"><MessageCircle aria-hidden className="size-4" /> Isi nomor HP pelanggan</Link>
      )}
      {mail ? (
        <a href={mail} className="btn" onClick={() => mark("email")}><Mail aria-hidden className="size-4" /> Kirim via email</a>
      ) : (
        <Link href={customerHref} className="btn-ghost"><Mail aria-hidden className="size-4" /> Isi email pelanggan</Link>
      )}
    </div>
  );
}
