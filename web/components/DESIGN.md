# Drack Omni design system

Source of truth for the tokens is `app/globals.css` (`@theme` plus the `[data-theme="dark"]` overrides). This file explains them and sets the rules for anyone building new screens, including the public landing page at `/`.

## Design read

Drack Omni is an operations console for Indonesian marketplace sellers and their admin staff. They keep it open all day to clear an order queue, fix stock and map listings. The style is calm and Swiss-utilitarian: dense but readable, with color kept for meaning.

Dials: **ENERGY 1 / RHYTHM 2 / MOTION 1**. Mostly hover and press feedback. The only movement is a short slide-in for the mobile menu sheet, toasts and the bulk action bar, plus a pulse on the loading skeleton. All of it stops under `prefers-reduced-motion`.

Identity motif: every marketplace identifier (order no., SKU, resi, shop ID) uses `.code` (IBM Plex Mono). Each channel is a small square brand mark next to its name, never a pill.

## Color tokens

Use these as Tailwind utilities (`bg-surface`, `text-muted`, `border-border`, `bg-primary-soft`, `text-ch-shopee`...). Do not use Tailwind's built-in palette (`slate-*`, `amber-*`, `rose-*`...) in new code: it ignores dark mode. Do not hard-code hex in components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #f4f5f7 | #0f131a | app canvas |
| `surface` | #ffffff | #161b24 | cards, sheets, inputs |
| `surface-2` | #eef0f4 | #1c2230 | table header, hover, quiet fills |
| `surface-3` | #e6e9ef | #252c3b | pressed state, neutral badge, skeleton |
| `fg` | #151a23 | #e6e9ef | body text |
| `muted` | #515b6b | #a0a9b8 | secondary text, captions, axis labels |
| `neutral-strong` | #3a4352 | #c9cfd9 | nav labels, neutral badge text |
| `border` | #dce0e6 | #2a3242 | hairlines (decorative only) |
| `border-strong` | #868fa0 | #5f6a7e | input and control outlines (3:1 non-text) |
| `primary` / `-hover` / `-soft` / `on-primary` | #2b44a8 / #22388c / #e8ecfa / #fff | #8ea1f0 / #abbaf5 / #1f2a52 / #0f131a | primary action, current nav item, focus ring (`ring`) |
| `success` / `-soft` | #12784a / #e2f3e9 | #4cc587 / #10301f | done, connected, positive delta |
| `warning` / `-soft` | #8a5300 / #fcefd8 | #edb052 / #382a0f | needs action now (Perlu diproses, low stock) |
| `danger` / `-soft` / `on-danger` | #b42318 / #fcebe9 / #fff | #f28b80 / #3d1815 / #0f131a | destructive, out of stock, unmapped |
| `info` / `-soft` | #0d6a8a / #e1f1f7 | #5bc0e3 / #0e2c38 | in transit |
| `ch-shopee` / `ch-tiktok` / `ch-tokopedia` | #ee4d2d / #111827 / #06a015 | #ff6a4a / #e6e8ec / #2ec23d | channel marks, chart bars, legend swatches only |

`brand-50..700` are kept as legacy aliases of the primary so markup written before the redesign still renders on-brand.

**Why these colors.** The primary is indigo ("nila", the traditional Indonesian textile dye). It sits apart from all three channel hues (Shopee orange-red, TikTok black, Tokopedia green), so channel identity stays readable and the primary never reads as one marketplace. It is also distinct from the success green and the warning amber. Neutrals are cool grey tinted toward the primary. Each semantic color has a solid text value and a `-soft` tint, and the text passes AA on both.

**Order status tones** (`STATUS_TONE` in `components/ui-client.tsx`) follow the fulfilment flow: Belum Bayar = neutral, Perlu Diproses = warning, Siap Kirim = primary, Dalam Pengiriman = info, Selesai = success, Dibatalkan = danger. Every status keeps its text label, so color is never the only cue.

### Contrast (checked with `.claude/skills/antislop-human/contrast-check.py`)

Light: fg/surface 17.4, muted/surface 6.9, muted/surface-3 5.7, on-primary/primary 8.4, primary/primary-soft 7.1, success/soft 4.8, warning/soft 5.6, danger/soft 5.7, info/soft 5.3, border-strong/surface 3.3, channel marks/surface 3.5 or more.
Dark: fg/surface 14.2, muted/surface-3 5.9, on-primary/primary 7.5, primary/primary-soft 7.2, every semantic/soft pair 7.7 or more, border-strong/surface 3.2.
All body-text pairs pass WCAG 2.1 AA (4.5:1). Control outlines and channel marks pass 3:1 non-text contrast.

## Typography

- `font-sans`: **IBM Plex Sans** (400/500/600/700) through `next/font/google`, self-hosted at build. It was made for enterprise software, has tabular figures, and keeps 0/O and 1/l/I distinct, which matters when staff read order numbers and resi codes all day.
- `font-mono` / `.code`: **IBM Plex Mono** (400/500) for identifiers only. Never for headings.
- Scale: page title 22px (mobile) / 24px semibold; card title 14px semibold; body and table 14px; captions and hints 12px; nav group labels 11px semibold in sentence case (no wide-tracked uppercase).
- Inputs are 16px below `md`, so iOS does not zoom on focus, and 14px from `md` up.
- Numbers: tables set `tabular-nums`. Use `.num` on numeric cells (right-aligned, no wrap). Money always goes through `rupiah()` and counts through `number()` from `lib/format`.

## Shape, elevation, spacing

- Radius: `sm` 4px (badges, chips, channel marks), `md` 6px (buttons, inputs), `lg` 10px (cards), `xl` 14px (sheets, bulk bar). Never pill-shape buttons or cards.
- Elevation: cards sit flat on a 1px `border` with `shadow-xs`. `shadow-lg` is reserved for things that float over content (mobile menu sheet, toasts, bulk action bar).
- Spacing follows Tailwind's 4px grid. Rhythm: 4/8/12 inside components, 16 between cards, 24 to 28 between page sections. Table rows use `py-2.5`.
- Layout: desktop rail is 256px. Content is capped at 1600px with 16/24/32px gutters (base/md/lg).

## Component classes (`@layer components`)

| Class | Purpose |
|---|---|
| `.card` | surface + hairline + radius-lg (has `min-w-0` so it can shrink inside grids) |
| `.btn-primary` | one per view: the main action ("Tarik pesanan terbaru", "Simpan & sinkronkan") |
| `.btn` | secondary actions |
| `.btn-danger` | destructive actions (Batalkan, Reset data demo) |
| `.btn-ghost` | low-emphasis (Reset filter, close, Putuskan) |
| `.btn-sm`, `.btn-icon` | modifiers: compact row actions, square icon button (always add `aria-label`) |
| `.input` | text, number, date and select fields. 44px tall on touch layouts, 36px from `md` |
| `.label`, `.hint` | visible field label (always tied with `htmlFor`) and helper text |
| `.table`, `.table-hover`, `.num` | data table, row hover, numeric cell |
| `.code` | identifier text (Plex Mono 12.5px) |

React building blocks: `PageHeader` (title, subtitle, actions, optional back link and leading thumb), `Card` (title, description, actions), `Stat`, `CardLink`, `ProductThumb`/`ProductCell` (neutral initials tile, never the product emoji), `ChannelBadge`, `StatusBadge`, `Empty` (`components/ui*.tsx`), `ActionForm`/`SubmitButton` (server action plus toast, with a spinner on the pressed button), `ThemeToggle`, `toast()`.

## Icons

`lucide-react`, 16px in buttons (`size-4`), 18px in the desktop nav, 20px in the bottom bar. Always `aria-hidden`. The text label does the work. An icon-only control gets an `aria-label`. Icons are picked for what the action does: Truck = atur pengiriman, PackageCheck = diserahkan ke kurir, Printer = cetak label, ClipboardList = picking list, RefreshCw = tarik/sinkron, Warehouse = stok, Store = listing, Plug = toko terhubung. Do not use emoji as icons. Do not use decorative glyphs (sparkle, star, lightning).

## Interaction and accessibility rules

- Focus: one global `:focus-visible` outline (2px `ring`, 2px offset). Never remove it.
- Base layer sets `cursor: pointer` on enabled controls and `not-allowed` on disabled ones.
- Touch targets are 44px or more below `md` (buttons, inputs, nav rows, checkbox cells, bottom bar).
- Theme: Terang / Gelap / Sistem, stored in `localStorage["drack-omni-theme"]`. It is applied before paint by `components/theme-script.ts`. Print always uses the light palette.
- Navigation: grouped desktop rail (Harian, Katalog, Analisis, Sistem) with live counts (orders to process, unmapped listings). On phones: a compact top bar, a fixed bottom bar (Dashboard, Pesanan, Stok, Produk, Menu) and a native `<dialog>` sheet for the rest, which closes on Escape and returns focus. `main` has bottom padding so the bar never covers content.
- Orders: status tabs are links with `aria-current` and counts. Selecting rows opens a floating bulk action bar. The desktop table header is sticky. Below `md`, each row reflows into a card (same markup, CSS grid areas), so there is no duplicate DOM.
- Every data view needs an empty state that says why it is empty and gives the next action. `app/(app)/loading.tsx` (skeleton) and `error.tsx` (retry) cover loading and failure.
- Copy is Bahasa Indonesia, plain and specific. No em dashes. No invented numbers: every figure on screen comes from the database.

## Do / don't

- Do give each screen one primary button. Put destructive actions last, separated by a divider.
- Do put the deciding field early in tables, right-align money, and use `.code` for IDs.
- Don't add gradients, glows, glass, or big shadows on cards.
- Don't put Tailwind palette colors or hex values in components. Add a token if something is missing.
- Don't render `Product.emoji` as a visual. It stays a form field only.
- Landing page: reuse these tokens, fonts, radius and button classes. Marketing sections can use more whitespace, but keep the indigo primary and the channel marks.
