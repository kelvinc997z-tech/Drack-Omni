import { DEMO_TENANT } from "../tenant";
import type { DB, Order } from "../types";
import { addDays } from "./invoices";
import { quoteTotals } from "./quotes";
import { computeTax } from "./tax";
import type { Customer, Invoice, Quote, RepairTicket, SalesState } from "./types";

/**
 * Demo data for the sales features, applied at the end of buildSeed. Deterministic, keeps the stock
 * invariants (the demo quote order is already delivered, reflected in the initial stock).
 * PKP is off by default; only the demo tenant's seed turns it on, so the demo shows PPN lines.
 */
export function withSales(now: Date, db: DB, opts: { tenantId: string }): DB {
  const day = 86400000;
  const iso = (ms: number) => new Date(ms).toISOString();
  const ymd = (ms: number) => iso(ms + 7 * 3600000).slice(0, 10);
  const today = ymd(now.getTime());
  const product = (sku: string) => db.products.find((p) => p.sku === sku);

  // One spare part for the repair demo (watch battery), stocked in Jakarta only, not listed on marketplaces.
  if (!product("SPR-BAT-SR626")) {
    db.products.push({ sku: "SPR-BAT-SR626", name: "Baterai Jam SR626SW", category: "Suku cadang", cost: 6000, price: 20000, weightGram: 5, emoji: "", createdAt: iso(now.getTime() - 60 * day) });
    db.stock.push({ sku: "SPR-BAT-SR626", warehouseId: "wh_jkt", onHand: 40, reserved: 0 }, { sku: "SPR-BAT-SR626", warehouseId: "wh_sby", onHand: 0, reserved: 0 });
  }

  const pkp = opts.tenantId === DEMO_TENANT;
  const sales: SalesState = {
    pricelists: [
      {
        id: "pl_reseller",
        name: "Harga reseller",
        defaultPercent: 10,
        rules: [
          { sku: "HIJ-VOAL-MOCCA", kind: "fixed", value: 38000, minQty: 1 },
          { sku: "HIJ-VOAL-MOCCA", kind: "fixed", value: 34000, minQty: 12 },
          { sku: "GMS-RAYON-SAGE", kind: "fixed", value: 140000, minQty: 1 },
          { sku: "GMS-RAYON-SAGE", kind: "percent", value: 20, minQty: 6 },
          { sku: "KAO-BSC-HTM-L", kind: "fixed", value: 49000, minQty: 1 },
          { sku: "KAO-BSC-HTM-L", kind: "fixed", value: 45000, minQty: 24 },
        ],
      },
      { id: "pl_grosir", name: "Harga grosir", defaultPercent: 15, rules: [{ sku: "KOS-ANKLE-3P", kind: "fixed", value: 26000, minQty: 12 }] },
    ],
    groups: [
      { id: "cg_reseller", name: "Reseller", pricelistId: "pl_reseller", termsDays: 14 },
      { id: "cg_grosir", name: "Grosir", pricelistId: "pl_grosir", termsDays: 30 },
      { id: "cg_member", name: "Member", pricelistId: null, termsDays: 0 },
    ],
    loyalty: { enabled: true, rpPerPoint: 10000, pointValue: 100, maxRedeemPercent: 50 },
    tax: { pkp, npwp: pkp ? "0123456789012345" : "", rate: 11, inclusive: true },
    vouchers: [
      { id: "vc_hemat10", code: "HEMAT10", kind: "percent", value: 10, maxDiscount: 25000, minSpend: 100000, startDate: addDays(today, -20), endDate: addDays(today, 40), maxUses: 100, maxUsesPerCustomer: 1, skus: [], categories: [], stackable: false, active: true, createdAt: iso(now.getTime() - 20 * day) },
      { id: "vc_muslim", code: "MUSLIM15", kind: "amount", value: 15000, maxDiscount: 0, minSpend: 150000, startDate: "", endDate: addDays(today, 20), maxUses: 0, maxUsesPerCustomer: 0, skus: [], categories: ["Fashion Muslim"], stackable: true, active: true, createdAt: iso(now.getTime() - 10 * day) },
      { id: "vc_lebaran", code: "LEBARAN", kind: "percent", value: 20, maxDiscount: 50000, minSpend: 200000, startDate: addDays(today, -60), endDate: addDays(today, -30), maxUses: 50, maxUsesPerCustomer: 1, skus: [], categories: [], stackable: false, active: true, createdAt: iso(now.getTime() - 60 * day) },
    ],
    promos: [
      { id: "pr_kaoskaki", name: "Kaos kaki beli 2 gratis 1", active: true, startDate: "", endDate: "", kind: "bxgy", buySku: "KOS-ANKLE-3P", buyQty: 2, getSku: "KOS-ANKLE-3P", getQty: 1 },
      { id: "pr_1jt", name: "Belanja Rp1 juta hemat 5%", active: true, startDate: "", endDate: "", kind: "threshold", minSpend: 1000000, percent: 5, amount: 0 },
    ],
  };

  const addr = (id: string, recipient: string, phone: string, address: string, city: string, label = "Utama") => ({ id, label, recipient, phone, address, city });
  const customers: Customer[] = [
    { id: "cu_ratna", name: "Ratna Hidayat", phone: "6281234567781", email: "ratna.hijab@contoh.id", addresses: [addr("ad_ratna_1", "Ratna Hidayat", "6281234567781", "Jl. Kenanga No. 12, Tebet", "Jakarta Selatan"), addr("ad_ratna_2", "Gudang Ratna", "6281234567781", "Ruko Kalibata Blok B2", "Jakarta Selatan", "Gudang")], tags: ["reseller"], note: "Reseller hijab, ambil tiap 2 minggu.", groupId: "cg_reseller", createdAt: iso(now.getTime() - 120 * day) },
    { id: "cu_berkah", name: "Toko Berkah Jaya", phone: "6282199887766", email: "", addresses: [addr("ad_berkah_1", "Pak Haji Udin", "6282199887766", "Pasar Baru Lt. 2 No. 41", "Bandung")], tags: ["grosir"], note: "Bayar tempo 30 hari.", groupId: "cg_grosir", npwp: "019876543210000", createdAt: iso(now.getTime() - 200 * day) },
    { id: "cu_dimas", name: "Dimas Pratama", phone: "6285711223344", email: "dimas.p@contoh.id", addresses: [addr("ad_dimas_1", "Dimas Pratama", "6285711223344", "Perum Griya Asri Blok C3", "Depok")], tags: ["VIP"], note: "", groupId: "cg_member", createdAt: iso(now.getTime() - 45 * day) },
    { id: "cu_salsa", name: "Salsa Butik", phone: "6281390012345", email: "order@salsabutik.contoh.id", addresses: [addr("ad_salsa_1", "Salsa", "6281390012345", "Jl. Diponegoro No. 88", "Surabaya")], tags: ["reseller"], note: "", groupId: "cg_reseller", termsDays: 7, createdAt: iso(now.getTime() - 90 * day) },
    { id: "cu_wulan", name: "Wulan Sari", phone: "6287722334455", email: "", addresses: [], tags: [], note: "Pelanggan toko offline.", groupId: "cg_member", pointAdjustments: [{ id: "pt_seed_1", at: iso(now.getTime() - 150 * day), delta: 50, note: "Bonus daftar member", by: "Akun Demo" }], createdAt: iso(now.getTime() - 150 * day) },
  ];
  sales.customers = customers;

  // Link existing demo orders: manual orders by phone, a few POS sales, one marketplace buyer identity.
  const link = (o: Order | undefined, customerId: string, points = true) => {
    if (!o) return;
    const gross = o.items.reduce((a, i) => a + i.qty * i.price, 0);
    o.sales = { customerId, itemsGross: o.pos?.gross ?? gross, discounts: o.pos?.discount ? [{ kind: "manual", label: "Diskon kasir", amount: o.pos.discount }] : [], ...(points ? { pointsEarned: Math.floor(o.subtotal / 10000) } : {}) };
  };
  link(db.orders.find((o) => o.id === "od_manual_1"), "cu_ratna");
  link(db.orders.find((o) => o.id === "od_manual_2"), "cu_dimas");
  link(db.orders.find((o) => o.id === "od_manual_3"), "cu_berkah", false);
  link(db.orders.find((o) => o.id === "od_pos_2"), "cu_wulan");
  link(db.orders.find((o) => o.id === "od_pos_5"), "cu_dimas");
  const mp = db.orders.find((o) => o.storeId === "st_shopee_1" && o.status === "completed");
  if (mp) customers[2]!.marketplaceIds = [`${mp.storeId}|${mp.buyerName}`];

  // Quote → delivered order → invoice with a DP paid (Ratna); an older invoice left overdue (Salsa).
  const mkQuote = (n: number, customerId: string, daysAgo: number, lines: [string, number, number][], status: Quote["status"], extra: Partial<Quote> = {}): Quote => {
    const at = now.getTime() - daysAgo * day;
    const ql = lines.map(([sku, qty, price]) => ({ sku, name: product(sku)?.name ?? sku, qty, price }));
    const t = quoteTotals({ lines: ql, discount: extra.discount ?? 0, shippingFee: extra.shippingFee ?? 0 }, pkp ? { rate: 11, inclusive: true } : undefined);
    return { id: `qt_seed_${n}`, number: `QT-${ymd(at).slice(2, 7).replace("-", "")}-${String(n).padStart(4, "0")}`, customerId, createdAt: iso(at), validUntil: addDays(ymd(at), 14), status, lines: ql, discount: 0, shippingFee: 0, warehouseId: "wh_jkt", note: "", ...(t.tax ? { tax: t.tax } : {}), createdBy: "Akun Demo", ...extra };
  };
  const quotes: Quote[] = [
    mkQuote(1, "cu_ratna", 12, [["HIJ-VOAL-MOCCA", 24, 34000], ["GMS-RAYON-SAGE", 6, 132000]], "converted", { shippingFee: 25000, sentAt: iso(now.getTime() - 12 * day), sentVia: "whatsapp" }),
    mkQuote(2, "cu_salsa", 28, [["KAO-BSC-HTM-L", 24, 45000]], "converted", { sentAt: iso(now.getTime() - 28 * day), sentVia: "email" }),
    mkQuote(3, "cu_berkah", 2, [["KOS-ANKLE-3P", 36, 26000], ["TOP-BUCKET-HTM", 12, 41650]], "sent", { sentAt: iso(now.getTime() - 2 * day), sentVia: "whatsapp", note: "Harga grosir, ambil sendiri di gudang." }),
    mkQuote(4, "cu_salsa", 0, [["GMS-RAYON-SAGE", 4, 140000]], "draft"),
  ];
  const invoices: Invoice[] = [];
  const delivered = (q: Quote, daysAgo: number, n: number) => {
    const t = quoteTotals(q, q.tax);
    const c = customers.find((x) => x.id === q.customerId)!;
    const at = now.getTime() - daysAgo * day;
    const o: Order = {
      id: `od_quote_${n}`, storeId: "manual", source: "manual", salesChannel: "lainnya", externalOrderId: `MNL-${ymd(at).slice(2).replace(/-/g, "")}-${String(900 + n)}`,
      createdAt: iso(at), buyerName: c.name, buyerPhone: `0${c.phone.slice(2)}`, buyerAddress: c.addresses[0]?.address ?? "", buyerCity: c.addresses[0]?.city ?? "-",
      items: q.lines.map((l) => ({ listingId: "", sku: l.sku, name: l.name, qty: l.qty, price: l.price })), subtotal: t.subtotal, shippingFee: q.shippingFee, platformFee: 0, total: t.total,
      status: "completed", courier: "Kurir toko", trackingNo: null, warehouseId: "wh_jkt", stockReserved: false, stockDeducted: true, paymentStatus: "unpaid", tags: ["tg_reseller"],
      notes: [{ id: `nt_quote_${n}`, at: iso(at), author: "Sistem", text: `Dari penawaran ${q.number}` }],
      sales: { customerId: q.customerId, itemsGross: t.gross, discounts: [], ...(t.tax ? { tax: t.tax } : {}), quoteId: q.id },
    };
    db.orders.push(o);
    q.orderId = o.id;
    return o;
  };
  const o1 = delivered(quotes[0]!, 10, 1);
  const o2 = delivered(quotes[1]!, 26, 2);
  const inv = (n: number, o: Order, terms: number, daysAgo: number, paid: number): Invoice => {
    const issueDate = ymd(now.getTime() - daysAgo * day);
    const gross = o.items.reduce((a, i) => a + i.qty * i.price, 0);
    const t = o.sales?.tax ?? computeTax(gross, { rate: 0, inclusive: false });
    return {
      id: `iv_seed_${n}`, number: `INV-${issueDate.slice(2, 7).replace("-", "")}-${String(n).padStart(4, "0")}`, customerId: o.sales!.customerId!, customerName: o.buyerName, orderId: o.id,
      issueDate, dueDate: addDays(issueDate, terms), lines: o.items.map((it, i) => ({ ...it, sku: it.sku ?? "", orderLine: i })), gross, discount: 0, shippingFee: o.shippingFee,
      dpp: o.sales?.tax ? t.dpp : gross, ppn: o.sales?.tax ? t.ppn : 0, total: o.total,
      payments: paid ? [{ id: `ip_seed_${n}`, date: issueDate, amount: paid, method: "transfer", kind: "dp", reference: "BCA 0921", note: "DP 30%", createdAt: iso(now.getTime() - daysAgo * day), createdBy: "Akun Demo" }] : [],
      createdAt: iso(now.getTime() - daysAgo * day), createdBy: "Akun Demo",
    };
  };
  invoices.push(inv(1, o2, 7, 26, 0));
  invoices.push(inv(2, o1, 14, 9, Math.round((o1.total * 0.3) / 1000) * 1000));
  sales.quotes = quotes;
  sales.invoices = invoices;

  const watchOrder = db.orders.find((o) => o.status === "completed" && o.items.some((i) => i.sku === "JAM-ANLG-SLV"));
  const repairs: RepairTicket[] = [
    {
      id: "sv_seed_1", number: `SRV-${today.slice(2, 7).replace("-", "")}-0001`, customerId: "cu_dimas", customerName: "Dimas Pratama", customerPhone: "6285711223344", orderId: watchOrder?.id ?? null,
      productSku: "JAM-ANLG-SLV", productName: product("JAM-ANLG-SLV")?.name ?? "Jam Tangan Analog Silver", serial: "AN-2611-0042", complaint: "Jarum detik berhenti setelah 2 minggu dipakai.", warranty: true,
      receivedDate: ymd(now.getTime() - 3 * day), status: "waiting_parts", diagnosis: "Baterai bawaan lemah, ganti baterai dan cek ketahanan air.", parts: [{ sku: "SPR-BAT-SR626", qty: 1, price: 20000 }], serviceFee: 0, warehouseId: "wh_jkt",
      history: [
        { at: iso(now.getTime() - 3 * day), status: "received", note: "Barang diterima di toko", by: "Akun Demo" },
        { at: iso(now.getTime() - 2 * day), status: "diagnosis", note: "Cek mesin", by: "Akun Demo" },
        { at: iso(now.getTime() - day), status: "waiting_parts", note: "Menunggu baterai dari gudang", by: "Akun Demo" },
      ],
      createdAt: iso(now.getTime() - 3 * day),
    },
    {
      id: "sv_seed_2", number: `SRV-${today.slice(2, 7).replace("-", "")}-0002`, customerId: null, customerName: "Andi Wijaya", customerPhone: "6281511122233", orderId: null,
      productSku: "SPT-SNK-PTH-42", productName: product("SPT-SNK-PTH-42")?.name ?? "Sepatu Sneakers Putih - 42", serial: "", complaint: "Sol depan lepas, minta dilem ulang.", warranty: false,
      receivedDate: ymd(now.getTime() - day), status: "received", diagnosis: "", parts: [], serviceFee: 35000, warehouseId: "wh_jkt",
      history: [{ at: iso(now.getTime() - day), status: "received", note: "Barang diterima di toko", by: "Akun Demo" }],
      createdAt: iso(now.getTime() - day),
    },
  ];
  sales.repairs = repairs;
  db.sales = sales;
  return db;
}
