# Drack Omni design system

Source of truth for the tokens is `app/globals.css` (`@theme` plus the `[data-theme="dark"]` overrides). This file explains them and sets the rules for anyone building new screens, including the public landing page at `/`.

## Design read

Drack Omni is an operations console for Indonesian marketplace sellers and their admin staff. They keep it open all day to clear an order queue, fix stock and map listings. The style is a calm blue-and-white console: a slim dark icon rail, large white cards with generous radius on a pale blue-grey canvas, and color kept for meaning. Layout follows the "Dashboard V29" reference: floating rail, top bar with date line and search pill, large light page titles, segmented pill tabs.

Dials: **ENERGY 2 / RHYTHM 2 / MOTION 1**. Mostly hover and press feedback. Interactive cards (`.card-lift`: queue tiles, stat tiles that link, store cards) lift 2px on hover. Other movement: a short slide-in for the mobile menu sheet, toasts and the bulk action bar, rail tooltips fading in, plus a pulse on the loading skeleton. All of it stops under `prefers-reduced-motion`.

Identity motif: every marketplace identifier (order no., SKU, resi, shop ID) uses `.code` (IBM Plex Mono). Each channel is a small square brand mark next to its name, never a pill.

## Color tokens

Use these as Tailwind utilities (`bg-surface`, `text-muted`, `border-border`, `bg-primary-soft`, `text-ch-shopee`...). Do not use Tailwind's built-in palette (`slate-*`, `amber-*`, `rose-*`...) in new code: it ignores dark mode. Do not hard-code hex in components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` | #f5f7fb | #0b1120 | app canvas |
| `surface` | #ffffff | #111a2e | cards, sheets, inputs |
| `surface-2` | #f0f3f9 | #172238 | table header, hover, quiet fills |
| `surface-3` | #e6ebf3 | #1f2b44 | pressed state, neutral badge, skeleton |
| `fg` | #0f172a | #e6ebf5 | body text |
| `muted` | #556274 | #9aa6bc | secondary text, captions, axis labels |
| `neutral-strong` | #334155 | #c5cedd | nav labels, neutral badge text |
| `border` | #e3e8f0 | #24304a | hairlines (decorative only) |
| `border-strong` | #8a94a6 | #5b6882 | input and control outlines (3:1 non-text) |
| `primary` / `-hover` / `-soft` / `on-primary` | #1d4ed8 / #1e40af / #eff4ff / #fff | #6ea0ff / #93b8ff / #172a54 / #0b1120 | primary action, active tab, focus ring (`ring`) |
| `rail` / `rail-fg` / `rail-hover` / `rail-active` / `rail-line` | #0f172a / #94a3b8 / #1e293b / #2563eb / #1e293b | #070c18 / #94a3b8 / #16203a / #2563eb / #1a2540 | dark navigation rail and phone bottom bar; active icon sits in a `rail-active` circle with white glyph |
| `success` / `-soft` | #12784a / #e7f6ee | #4cc587 / #10301f | done, connected, positive delta |
| `warning` / `-soft` / `on-warning` | #8a5300 / #fdf1dc / #fff | #edb052 / #382a0f / #0b1120 | needs action now (Perlu diproses, low stock) |
| `danger` / `-soft` / `on-danger` | #b42318 / #fdecea / #fff | #f28b80 / #3d1815 / #0b1120 | destructive, out of stock, unmapped |
| `info` / `-soft` | #0d6a8a / #e3f2f8 | #5bc0e3 / #0e2c38 | in transit |
| `ch-shopee` / `ch-tiktok` / `ch-tokopedia` | #ee4d2d / #111827 / #06a015 | #ff6a4a / #e6e8ec / #2ec23d | channel marks, chart bars, legend swatches only |
| `ch-manual` | #64748b | #94a3b8 | mark for orders created in the ERP (WhatsApp, Instagram, offline); neutral slate, not a brand (4.8:1 / 6.8:1) |

`brand-50..700` are kept as legacy aliases of the primary so markup written before the redesign still renders on-brand.

**Why these colors.** The owner asked for blue and white. Blue-700 (#1d4ed8) carries white text at AA and sits apart from all three channel hues (Shopee orange-red, TikTok black, Tokopedia green), so channel identity stays readable and the primary never reads as one marketplace. It is also distinct from the success green and the warning amber. Neutrals are slate tinted toward the primary; the rail is navy so the white content area stays the brightest thing on screen. Each semantic color has a solid text value and a `-soft` tint, and the text passes AA on both.

**Order status tones** (`STATUS_TONE` in `components/ui-client.tsx`) follow the fulfilment flow: Belum Bayar = neutral, Perlu Diproses = warning, Siap Kirim = primary, Dalam Pengiriman = info, Selesai = success, Dibatalkan = danger. Every status keeps its text label, so color is never the only cue.

### Contrast (checked with `.claude/skills/antislop-human/contrast-check.py`)

Light: fg/surface 17.9, muted/surface 6.2, muted/bg 5.8, muted/surface-3 5.2, on-primary/primary 6.7, on-primary/primary-hover 8.7, primary/primary-soft 6.1, primary/bg 6.3, success/soft 4.9, warning/soft 5.7, danger/soft 5.8, info/soft 5.3, on-warning/warning 6.3, on-danger/danger 6.6, border-strong/surface 3.1, channel marks/surface 3.5 or more.
Rail: rail-fg/rail 7.0 (light) and 7.3 (dark), white/rail-active 5.2.
Dark: fg/surface 14.5, muted/surface 7.1, muted/surface-3 5.8, on-primary/primary 7.3, primary/surface 6.7, primary/primary-soft 5.4, on-warning/warning 9.8, on-danger/danger 7.9, every semantic/soft pair 7.7 or more, border-strong/surface 3.1.
All body-text pairs pass WCAG 2.1 AA (4.5:1). Control outlines and channel marks pass 3:1 non-text contrast.

## Typography

- `font-sans`: **IBM Plex Sans** (400/500/600/700) through `next/font/google`, self-hosted at build. It was made for enterprise software, has tabular figures, and keeps 0/O and 1/l/I distinct, which matters when staff read order numbers and resi codes all day.
- `font-mono` / `.code`: **IBM Plex Mono** (400/500) for identifiers only. Never for headings.
- Scale: page title 28px (mobile) / 34px regular weight with -0.02em tracking (large and light, as in the reference); top bar date line 12px muted over a 14px semibold page label; card title 15px semibold; body and table 14px; captions and hints 12px; nav group labels 11px semibold in sentence case (no wide-tracked uppercase).
- Inputs are 16px below `md`, so iOS does not zoom on focus, and 14px from `md` up.
- Numbers: tables set `tabular-nums`. Use `.num` on numeric cells (right-aligned, no wrap). Money always goes through `rupiah()` and counts through `number()` from `lib/format`.

## Shape, elevation, spacing

- Radius: `sm` 6px (chips), `md` 10px (inputs, selects), `lg` 18px (cards), `xl` 24px (sheets, popovers). Pills (`rounded-full`) for buttons, status badges, segmented tabs, search fields and round icon buttons; the rail is a 28px-radius column. Cards are never pills.
- Elevation: cards sit on a 1px `border` with the soft `shadow-sm`. `shadow-md` (blue-tinted) is the hover lift of `.card-lift`. `shadow-lg` is for things that float: the rail, phone bottom bar, popovers, command palette, sheets, toasts, bulk action bar.
- Spacing follows Tailwind's 4px grid. Rhythm: 4/8/12 inside components, 16 between cards, 24 to 28 between page sections. Table rows use `py-2.5`.
- Layout: from `md` the rail is a 72px floating column 16px from the viewport edges; content starts at 104px and is capped at 1600px with 16/24/32px gutters. Rhythm between cards is 16px on phones, 20px from `md`.

## Component classes (`@layer components`)

| Class | Purpose |
|---|---|
| `.card` | surface + hairline + radius-lg + soft shadow (has `min-w-0` so it can shrink inside grids) |
| `.card-lift` | add to a card that is a link: 2px hover lift and blue-tinted shadow, off under reduced motion |
| `.btn-soft` | soft blue pill for secondary actions next to a filter or in a card header (Filter, Cari, Sesuaikan stok) |
| `.icon-btn` | round 40/44px icon button for the top bar (always add `aria-label`) |
| `.seg`, `.seg-item`, `.seg-count` | segmented pill tabs: a rounded track of links with `aria-current="page"` on the filled one, optional count pill |
| `.btn-primary` | one per view: the main action ("Tarik pesanan terbaru", "Simpan & sinkronkan") |
| `.btn` | secondary actions |
| `.btn-danger` | destructive actions (Batalkan, Reset data demo) |
| `.btn-ghost` | low-emphasis (Reset filter, close, Putuskan) |
| `.btn-sm`, `.btn-icon` | modifiers: compact row actions, square icon button (always add `aria-label`) |
| `.input` | text, number, date and select fields. 44px tall on touch layouts, 36px from `md` |
| `.label`, `.hint` | visible field label (always tied with `htmlFor`) and helper text |
| `.table`, `.table-hover`, `.num` | data table, row hover, numeric cell |
| `.code` | identifier text (Plex Mono 12.5px) |

React building blocks: `Sidebar` (rail), `MobileNav` (bottom bar and sheet), `TopBar` and `CommandPalette` (`components/top-bar.tsx`), `PageHeader` (title, subtitle, actions, optional back link and leading thumb), `Card` (title, description, actions), `Stat` (optional `icon` and `href`; with `href` it lifts), `CardLink`, `ProductThumb`/`ProductCell` (neutral initials tile, never the product emoji), `ChannelBadge`, `StatusBadge`, `Empty` (`components/ui*.tsx`), `ActionForm`/`SubmitButton` (server action plus toast, with a spinner on the pressed button), `ThemeToggle`, `ThemeCycleButton` (rail), `toast()`.

## Icons

`lucide-react`, 16px in buttons (`size-4`), 18-19px in the rail and top bar, 20px in the bottom bar. Always `aria-hidden`. The text label does the work. An icon-only control gets an `aria-label`. Icons are picked for what the action does: Truck = atur pengiriman, PackageCheck = diserahkan ke kurir, Printer = cetak label, ClipboardList = picking list, RefreshCw = tarik/sinkron, Warehouse = stok, Store = listing, Plug = toko terhubung. Do not use emoji as icons. Do not use decorative glyphs (sparkle, star, lightning).

## Interaction and accessibility rules

- Focus: one global `:focus-visible` outline (2px `ring`, 2px offset). Never remove it.
- Base layer sets `cursor: pointer` on enabled controls and `not-allowed` on disabled ones.
- Touch targets are 44px or more below `md` (buttons, inputs, nav rows, checkbox cells, bottom bar).
- Theme: Terang / Gelap / Sistem, stored in `localStorage["drack-omni-theme"]`. It is applied before paint by `components/theme-script.ts`. Print always uses the light palette.
- Navigation: from `md`, a dark floating icon rail with the logo on top, groups (Harian, Katalog, Analisis, Sistem) separated by short dividers, and search, theme and Keluar at the bottom. Every rail link has an `aria-label` (including its live count) and a tooltip on hover and keyboard focus. The top bar shows the date (Asia/Jakarta), the current page with its icon, a search pill that opens the Ctrl/Cmd+K palette (pages plus keyword search into Pesanan, Produk, Listing), a notifications popover listing the work queue, Pengaturan and an account popover (theme, mode, Keluar). On phones: the same top bar without the pill, a floating dark bottom bar (Dashboard, Pesanan, Stok, Produk, Menu) and a native `<dialog>` sheet for the rest, which closes on Escape and returns focus. `main` has bottom padding so the bar never covers content.
- Orders: status tabs are segmented pills (links with `aria-current` and counts) right of the result count; search and store filter sit at the top of the table card. Selecting rows opens a floating bulk action bar. The desktop table header is sticky. Below `md`, each row reflows into a card (same markup, CSS grid areas), so there is no duplicate DOM.
- Every data view needs an empty state that says why it is empty and gives the next action. `app/(app)/loading.tsx` (skeleton) and `error.tsx` (retry) cover loading and failure.
- Copy is Bahasa Indonesia, plain and specific. No em dashes. No invented numbers: every figure on screen comes from the database.

## Do / don't

- Do give each screen one primary button. Put destructive actions last, separated by a divider.
- Do put the deciding field early in tables, right-align money, and use `.code` for IDs.
- Don't add gradients, glows or glass. Cards keep the soft shadow; only floating layers get `shadow-lg`.
- Don't put Tailwind palette colors or hex values in components. Add a token if something is missing.
- Don't render `Product.emoji` as a visual. It stays a form field only.
- Landing page: reuse these tokens, fonts, radius and button classes. Marketing sections can use more whitespace, but keep the blue primary, the navy rail look in product mocks, and the channel marks.
