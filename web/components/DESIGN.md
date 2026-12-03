# Drack Omni design system

Source of truth for the tokens is `app/globals.css` (`@theme` plus the `[data-theme="dark"]` overrides). This file is the design read, the reasons behind each decision, and the rules for anyone building a new screen, including the public landing page at `/`.

## Design read

**Who uses it.** Admin, warehouse (Gudang) and CS staff of Indonesian Shopee, TikTok Shop and Tokopedia sellers, plus the Owner who reads the numbers. Staff keep it open all day on a 1366×768 laptop, a tablet at the packing table or the POS counter, and a phone in the warehouse. They read order numbers, SKUs and resi codes and match them against parcels and printed labels.

**What the screens must do.** Show what needs doing now (Perlu diproses, Siap kirim, unmapped listings, low stock), let staff clear it in bulk, and give the Owner money figures they can trust: omzet, laba kotor, pencairan, laba rugi. Density, scan-ability and speed matter more than decoration. Copy is Bahasa Indonesia.

**Direction: institutional bento + soft UI (neumorphism).** The Owner asked for a bento grid in Neumorphism / Soft UI, blue and white. Executed as a bank or treasury operations console: one cool blue-grey base (`#ecf0f7`) for the page and every tile, tiles extruded by a light shadow top-left and a dark one bottom-right, wells (inputs, search, selected tabs, progress tracks, icon chips) pressed in with inner shadows, a top navigation bar on the same surface whose current hub tab is pressed in with blue text, Titillium Web headings, tabular figures and the statement rule inside every table. One accent tile per report screen is a navy-to-blue gradient (`#17357a` → `#1e4fc2`) with white text; the same gradient carries the login column. List, detail and form screens keep dense flat tables inside raised panels.

Reading this as: operations back-office and financial report for seller staff and owners, institutional bento + soft UI, dial **ENERGY 2 / RHYTHM 3 / MOTION 1**.

- ENERGY 2: depth from paired shadows on one base colour, one solid blue accent tile. No gradients, glows, glass, neon, purple or blobs.
- RHYTHM 3: bento tiles of deliberately different sizes (Dashboard: large blue revenue tile, tall work-queue tile, four figure tiles, wide top-products table, channel and low-stock tiles; P&L: 2×2 figures beside the chart; Packing: wide scan tile, tall queue, small figure tiles). 20/24px gutters so shadows have room.
- MOTION 1: hover outlines, press = inset (150ms), the phone menu sheet, toasts, bulk bar, hub-tab dropdown chevron. No scale or lift. All of it stops under `prefers-reduced-motion`.

**Focal point per screen.** Dashboard: the figure row, then Antrian kerja. Orders: the table. Packing and POS: the scan field. Finance: the figure row and the statement table.

**Identity motif.** The statement rule, kept inside the soft tiles: every table header sits on a dark 1px rule (`--color-rule`), with hairlines between rows and a dark rule over a totals row, like a printed financial statement. Second motif: every marketplace identifier (order no., SKU, resi, shop ID) is set in Atkinson Hyperlegible Mono through `.code`.

### AI-slop patterns removed from the earlier UI (audit of the "Dashboard V29" version)

The 2026-11 bento + soft UI restyle brings back raised panels and shadows because the Owner asked for them; items 2 and 3 below describe the generic version that was removed (identical cards, icon tiles, lift on hover), which stays removed.

1. Floating dark icon rail with hover flyouts: navigation labels hidden behind hover, a 28px-radius pill column with a glowing blue active circle (`shadow-[0_6px_16px_-4px_rgb(37_99_235/0.6)]`). Replaced by a labeled navy sidebar with collapsible groups.
2. Everything as the same white 18px-radius card with a soft shadow on a grey canvas. Now: white page, ruled sections on the Dashboard, 4px hairline panels elsewhere, no shadows except layers that cover content.
3. Icon-in-tinted-circle stat tiles (`Stat` with a Wallet/Chart/TrendingUp icon in a `bg-primary-soft` circle) and lift-on-hover (`card-lift` translate + blue shadow). Now a ruled figure row (`StatRow`), no icons, no lift.
4. Hero card: the blue-filled "Perlu diproses" tile among five equal tiles with chevron-in-circle buttons. Now a compact ruled work-queue list with counts.
5. Pill everything: pill buttons, pill segmented tabs, pill search fields, pill selects, pill status badges, round icon buttons, pill bulk bar, pill POS total bar. Now rectangles: 2px tags, 3px controls, 4px panels, 6px dialogs.
6. Oversized light titles (34px regular, -0.02em) that took vertical space from the table. Then a 28px serif semibold (now 32px Titillium bold) title with a one-line subtitle.
7. Rainbow stacked bar chart (four brand colours per bar) for a question about total daily revenue. Now one blue series, a dashed average line and an outlined "today" bar; channel colours only where channels are compared (channel table and share bar).
8. An implausible delta shown as decoration ("naik 37229%") without saying the comparison period had almost no data. The delta component now names the period and says when no comparison data exists.
9. Coloured count bubbles with rings everywhere (rail, bottom bar), a decorative red dot on the bell. Now a square count tag with the number, and the bell shows the actual count.
10. Whole-row danger tint on every "Selisih" payout row. The status tag and the red figure carry the state.
11. Landing: icon-in-circle feature headings, a rounded tinted final CTA band, a hand-built HTML replica of the orders screen and of the report used as "product shots". Now plain serif headings, a ruled closing row, and real screenshots of the app in demo mode (`public/landing/*.png`), labelled as such.
12. Login: a 28px-radius navy panel with icon circles. Now a square navy column with a ruled list.
13. "D" letter logo with a blue status dot that marked nothing. No logo was supplied, so the product name is a wordmark (R-23).

### Soft UI and bento rules (2026-11 restyle)

- **One base**: page, tiles, panels, bars and menus share `surface` (`#ecf0f7`; dark `#1c2538`). Depth is only shadow: `--shadow-raise` (`-8px -8px 16px` white 95% + `8px 8px 16px` `#c5cfdf`; 5px offsets on phones), `--shadow-raise-sm` for buttons, `--shadow-inset`/`-inset-sm` for wells. Dark mode pairs `rgb(46 59 86 / .6)` with `rgb(10 14 24 / .75)`.
- **Utilities**: `soft` (raised surface + faint light edge), `soft-inset` (well: `--color-inset` fill + inner shadows), `soft-bar` (base colour for bars, popovers, dialogs, toasts).
- **Neumorphism's failures, fixed on purpose**: text stays dark (AA on base and inset, below); the primary button is solid blue with a blue-tinted shadow, never same-colour extruded; inputs, secondary buttons and the segmented control keep a 1px `border-strong` outline (3.9:1 on base, 3.6:1 on inset) so they read without the shadow (WCAG 1.4.11); focus is a 3px ring with 2px offset; status keeps colour plus text; tables inside tiles stay flat and dense, no shadow per row.
- **Soft UI never stacks**: a `.card`/`.tile` inside another tile becomes flat with a hairline.
- **Accent tile** (`.tile-accent`): navy-to-primary gradient `#17357a` → `#1e4fc2` (dark `#1d3d8f` → `#2a58c8`), white text, navy-tinted shadow; it re-points the colour tokens inside it so charts, links, tables and chips follow (chart bars `#c6d8ff`). One per screen (Dashboard revenue, landing step 4).
- **Icon chips** (`.chip`): a lucide icon in a 40px inset circle in tile and panel headers (`Section`, `Card`, `Stat` and landing `FeatureText` take `icon`).
- **Fallbacks**: `prefers-contrast: more` drops every shadow for a 1px `border-strong` outline. Print: white surfaces, black text, grey hairlines, no shadows, accent tile reset to black on white.
- **Bento**: `.bento` = 1 column on phones, 6 from `md`, 12 from `lg`, gap 20/24px. `.tile` = raised panel, 24px radius, 20/24px padding. `Section` renders as a tile; `Stat` takes `className="tile md:col-span-3 ..."` for a bento cell and `size="lg"` for the headline figure (44px); `StatRow` is a row of figure tiles (1 column below 420px, 2 up to `lg`, one row from `lg`; `stat-grid` keeps 2×2 beside a chart).

## Color tokens

Use these as Tailwind utilities (`bg-surface`, `text-muted`, `border-rule`, `text-ch-shopee`...). Do not use Tailwind's built-in palette (`slate-*`, `amber-*`...) in new code: it ignores dark mode. Do not hard-code hex in components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` / `surface` | #ecf0f7 / #ecf0f7 | #1c2538 / #1c2538 | the one soft base: page, tiles, panels, bars |
| `inset` | #e1e7f1 | #171f30 | wells: inputs, search, selected tabs, tracks, chips |
| `soft-line` / `soft-edge` | white 55% / rgb(163 177 198 / .55) | white 4% / black 40% | faint light edge on raised surfaces / bar shadow |
| `accent-tile` / `accent-gradient` | #1e4fc2 / #17357a→#1e4fc2 | #2a58c8 / #1d3d8f→#2a58c8 | accent tile, login column |
| `surface-2` | #e3e9f3 | #222c42 | quiet fills, row hover, subtotal rows |
| `surface-3` | #d8e0ec | #161e2f | pressed, neutral tag, skeleton, bar tracks |
| `fg` | #0f1d33 | #e6ebf3 | body text |
| `muted` | #46526a | #aab6ca | captions, column labels, notes |
| `neutral-strong` | #2c3a50 | #c5cedd | secondary text that must read stronger than muted |
| `border` | #cbd4e2 | #24324d | hairlines between rows and around panels |
| `border-strong` | #66718a | #7a88a3 | control outlines (3:1 non-text) |
| `rule` | #0e1b2e | #8996ad | statement rule: top of report sections, under table headers, above totals |
| `primary` / `-hover` / `-soft` / `on-primary` | #1e4fc2 / #17357a / #d8e2f6 / #fff | #8aaeff / #a3c0ff / #22345c / #0a1220 | actions, links, current tab, focus ring (`ring`), chart (`chart-1`) |
| `rail*` | (unused since 2026-11) | | navigation is the top bar on `surface`; the current hub is a pressed-in `inset` tab with `primary` text |
| `success` / `-soft` / `on-success` | #0f6e47 / #e6f4ec / #fff | #4cc587 / #10301f / #0a1220 | done, settled, positive change |
| `warning` / `-soft` / `on-warning` | #8a5300 / #fcf0db / #fff | #edb052 / #382a0f / #0a1220 | needs action now (Perlu diproses, low stock) |
| `danger` / `-soft` / `on-danger` | #b3261e / #fcebe9 / #fff | #f28b80 / #3d1815 / #0a1220 | destructive, out of stock, unmapped, negative change |
| `info` / `-soft` | #0d6a8a / #e3f2f8 | #5bc0e3 / #0e2c38 | in transit |
| `ch-shopee` / `ch-tiktok` / `ch-tokopedia` / `ch-manual` | #d94e2c / #1b2333 / #178a33 / #6b7a90 (toned to sit on the base; all ≥3.6:1 as marks) | #ff6a4a / #e6e8ec / #2ec23d / #94a3b8 | channel marks, and bars only where channels are compared |

**Why these colours.** The owner asked for blue and white, in an institutional register. Navy (#0b2350) is the brand surface: it carries the sidebar and the avatar tile, so the product reads as blue at a glance while the work area is one soft blue-grey surface. One working blue (#1a47b8) does everything interactive; it sits apart from the three channel hues and from the status colours. Colour beyond that is reserved for status (success, warning, danger, info) and channel identity, never for decoration. Neutrals are cool greys tinted toward the navy.

**Order status tones** (`STATUS_TONE` in `components/ui-client.tsx`): Belum Bayar neutral, Perlu Diproses warning, Siap Kirim primary, Dalam Pengiriman info, Selesai success, Dibatalkan danger. Every status keeps its text label.

### Contrast (checked with `.claude/skills/antislop-human/contrast-check.py`)

Soft UI, refined palette (2026-11), all text on the base and on wells:
Light base `#ecf0f7`: fg 14.8, muted 6.9, neutral-strong 10.1, primary 6.2, warning 5.5, danger 5.7, success 5.5, info 5.3, border-strong 4.3 (non-text). Inset `#e1e7f1`: fg 13.6, muted 6.3, primary 5.7, warning 5.1, danger 5.3, success 5.1, info 4.9, border-strong 3.9. surface-2 `#e3e9f3`: muted 6.4, primary 5.8. primary on primary-soft 5.5. Channel marks on base: Shopee 3.6, TikTok 13.8, Tokopedia 3.9, Manual 3.8 (graphics, 3:1).
Accent gradient: white 11.5 (navy end) / 7.1 (blue end); light text `#dbe6ff` 5.7 at the blue end; chart bars `#c6d8ff` 5.0. Dark gradient `#1d3d8f`→`#2a58c8`: white 6.3, `#dbe6ff` 5.0 at the light end.
Dark base `#1c2538`: fg 12.8, muted 7.5, primary 7.0, warning 8.3, danger 6.7, success 7.6, info 7.7, border-strong 4.3; inset `#171f30`: muted 8.0, primary 7.5, border-strong 4.6.
Earlier pairs, for reference:

Light: fg/white 17.3, muted/white 6.9, muted/surface-2 6.3, muted/surface-3 5.8, white/primary 8.0, white/primary-hover 10.0, primary/primary-soft 7.0, primary/surface-2 7.3, warning/soft 5.6, danger/soft 5.7, success/soft 5.4, info/soft 5.3, white/success 6.1, white/danger 6.6, border-strong/white 3.8 and /surface-2 3.5 (non-text).
Sidebar: rail-fg/rail 9.7, rail-dim/rail 6.0, white/rail-active 10.1, rail-fg/rail-active (dark) 8.0.
Dark: fg/surface 14.3, muted/surface 7.2, muted/surface-3 5.7, muted/bg 7.7, on-primary/primary 7.9, primary/surface 7.3, primary/primary-soft 5.9, on-success/success 8.6, warning/soft 7.3, border-strong/surface 3.7 and /surface-2 3.4 (non-text), rule/surface 5.8.
All text pairs pass WCAG AA (4.5:1); control outlines and the rule pass 3:1.

## Typography

Two families through `next/font/google`, self-hosted at build (no request to Google at runtime):

- `font-sans` (and `font-serif`, kept as an alias so headings need no markup change): **Titillium Web** 300/400/600/700, the Owner's choice, for all UI and headings. It has no 500: `--font-weight-medium` maps to 600, so every `font-medium` renders semibold. Its default digits share one advance width (checked in the font file: 0–9 all 560 units), so figures in tiles and tables are tabular without a feature switch. Because the face is narrow with a small x-height, small sizes went up one step: `text-xs` 13px, `text-sm` 15px, labels and column heads 12px.
- `font-mono` / `.code`: **Atkinson Hyperlegible Mono** for identifiers only (order no., SKU, resi, shop ID, env var names), so 0/O, 1/l/I, 5/S and 8/B never look alike when staff match codes against parcels. Never for headings.

Scale: page title 26px (phone) / 32px bold, 1.1 line height, -0.015em; tile heading 20px semibold; panel title 15px semibold; body and tables 15px; column labels and figure labels 12px semibold uppercase with 0.07em tracking (`.eyebrow`, `thead th`); captions 13px; landing hero 34/46/56px bold, -0.02em. Figures: headline 44px, figure tiles 26–28px semibold. Inputs are 16px below `md` (no iOS zoom), 15px from `md`.

Numbers: `tabular-nums` everywhere, right-aligned (`.num`), unit in the column header where the column is money ("Omzet (Rp)") so cells can show bare figures; money elsewhere goes through `rupiah()`, counts through `number()` from `lib/format`.

## Shape, elevation, spacing

- Radius: `sm` 6px (tags, count tags), `md` 12px (buttons, inputs, segmented control, list items), `lg` 20px (panels), `xl` 24px (bento tiles, dialogs, popovers, sheets, bulk bar, toasts, screenshot frames). Icon chips, the top-bar search and icon buttons are round. No pills. The only round shapes are the auto-sync switch and timeline dots.
- Elevation: soft UI pairs (see rules above); `shadow-lg` for layers that cover content.
- Panel alignment: everything inside a `Card` shares one text edge, 16px on phones and 20px from `md`: the header (`px-4 md:px-5`), bodies (`p-4 md:p-5`), the first and last table column, and `Empty`. A summary strip or `<details>` inside a card uses the same padding, never the tile's 20/24px.
- Icon chips are all or nothing per view: either every `Card` (and every figure in a `StatRow`) on a screen has its chip, or none does.
- Money columns put the unit in the header ("Total (Rp)", "Harga beli (Rp)") and show bare figures through `number()`; `rupiah()` is for figures outside tables.
- Spacing: 4px grid. Inside components 4/8/12; bento gutter 20px (phone) / 24px; tile padding 20/24px. Table rows 10px vertical padding.
- Layout: no sidebar. A 64px sticky soft top bar with hub tabs from `lg`, menu button + sheet from `md` to `lg`, soft bottom bar below `md`. Content uses the full width up to 1520px, centred, with 16/24/32px gutters.

## Component classes (`@layer components`)

| Class | Purpose |
|---|---|
| `soft`, `soft-inset`, `soft-bar` | utilities: raised surface, inset well, bar/popover surface |
| `.card` | raised panel, 20px radius (forms, lists, tables) |
| `.card-lift` | panel or figure that is a link: blue 2px ring on hover, inset while pressed |
| `.tile`, `.tile-accent` | padded raised panel (bento cell); the blue accent tile |
| `.chip` | icon in a small inset circle (tile headers) |
| `.bento` | 1 / 6 / 12-column bento grid, 20/24px gutters |
| `.section-rule`, `.h-section` | heading row and tile heading (20px semibold) (used by `Section`) |
| `.eyebrow` | small uppercase column or figure label |
| `.stat-row`, `.stat-grid` | row of figure tiles (used by `StatRow`); 2×2 variant |
| `.btn-primary` | one per view: the main action ("Tarik pesanan terbaru", "Simpan & sinkronkan") |
| `.btn` | secondary action, outlined |
| `.btn-soft` | quiet blue outlined action next to a filter (Filter, Terapkan) |
| `.btn-danger` | destructive (Batalkan, Reset data demo) |
| `.btn-ghost` | low emphasis (Reset, close) |
| `.btn-sm`, `.btn-icon` | compact row action; square icon button (add `aria-label`) |
| `.icon-btn` | top bar icon button (add `aria-label`) |
| `.seg`, `.seg-item`, `.seg-count` | segmented control: raised bar with border, current item pressed in, blue and bold, count beside the label |
| `.input`, `.label`, `.hint` | fields (44px on touch layouts, 36px from `md`), visible label, helper text |
| `.table`, `.table-hover`, `.table-flush`, `.num` | statement-style table; `table-flush` drops the side padding inside tiles; `tfoot` gets the dark totals rule |
| `.tag` | status or label tag (square-cornered, tinted, always text) |
| `.stepper`, `.stepper-item`, `.stepper-dot`, `.stepper-label` | step progress (used by `Stepper`): dots on a rail, done = check on success tint, current = solid blue, later = pressed-in number |
| `.how-it-works`, `.how-it-works-summary` | "Cara kerja" disclosure (used by `HowItWorks`): quiet inset well, 44px summary row |
| `.empty` | empty state block (used by `Empty`): card-body padding; inside a `.tile` it drops the side padding so it starts at the heading's edge |
| `.code` | identifier text |

React building blocks: `HubTabs` (top-bar hub tabs with dropdowns, `components/top-nav.tsx`), `SectionNav` (section tabs, current one inset), `MobileNav` (bottom bar and menu sheet), `TopBar` and `CommandPalette` (`components/top-bar.tsx`), `PageHeader`, `Section` (report block as a bento tile), `StatRow` + `Stat` (figure tiles; with `href` the whole figure is a link), `Card` (panel), `CardLink` (text link with chevron), `ProductThumb`/`ProductCell`, `ChannelBadge`, `StatusBadge`, `Empty`, `ActionForm`/`SubmitButton`, `FormAlert` (error, warning or confirmation under a form: tinted box, icon plus text; `ActionForm inlineError`, login and the account flows all use it), `ThemeToggle` (a `.seg` radio group, current option pressed in like every other segmented control), `ThemeCycleButton`, `toast()`, `RevenueChart`, `Stepper` (`components/stepper.tsx`), `HowItWorks` (`components/how-it-works.tsx`).

### Guided flows (AI tools, 2026-11)

Every AI page follows one pattern so a first-time user knows what to do and what will happen:

1. `PageHeader` with the tool's icon chip as `leading` (`AiToolChip`), a plain title ("Agent pesanan", "Mapping SKU") and one sentence on what it does.
2. A flow panel (`id="langkah"`): `Stepper` with 3–4 short verb labels, the approval line (`AiApprovalNote`: "AI hanya mengusulkan. Tidak ada yang berubah sampai Anda menyetujuinya.") and a closed `HowItWorks` that says what data the AI reads, what each term means, and what never happens.
3. Numbered cards that match the stepper ("1. Analisis antrean", "2. Tinjau usulan", "4. Hasil"). Each primary button names its action and the wait ("Biasanya 10–40 detik."); while it runs, `AiPending` lists what the AI is reading and `StepSignal` moves the stepper to that step (`LiveStepper` listens).
4. Terms in plain words: "Yakin 92%", "Habis dalam ±5 hari", "Saran sistem". Results say what changed and link the next step ("Stok kurang: buat PO", "Mapping listing dulu", "Analisis lagi").
5. Anything that changes data asks first in a modal `<dialog>` (focus stays inside, Escape closes, focus returns to the opener) that lists what will happen and what will not ("AI tidak membatalkan pesanan, tidak mengubah harga"). Bulk selection shows a sticky bar with the count and the action ("3 pesanan dipilih · Jalankan").
6. The AI hub (`/ai`) opens with `AiToolsIntro` ("Apa yang bisa dibantu AI"): one card per tool with what, when and one action; open on a first visit, folded to a line once there is work to review; on phones each tool is one tappable row.
7. Without `GEMINI_API_KEY`, `AiDisabledNotice` tells the Owner the three steps to switch it on and tells other roles to ask the Owner. Entry points on other pages say what clicking does ("Minta AI mengusulkan proses", "Minta AI mencarikan SKU").

`Stepper` is not interactive (steps are not links); its line under the dots ("Langkah 2 dari 4: Tinjau usulan. …") is `aria-live` so the change is announced.

## Icons

`lucide-react`, chosen for what the action does or what the tile holds: Truck = atur pengiriman, PackageCheck = diserahkan ke kurir, Printer = cetak label, ClipboardList = picking list, RefreshCw = tarik/sinkron, Warehouse = stok, Store = listing, Plug = toko terhubung. 16px in buttons and the sidebar, 18px in the top bar, 20px in the bottom bar. Always `aria-hidden`; the text label does the work. Tile and panel headers carry one icon in an inset chip (`.chip`); section tabs carry none. No decorative glyphs, no emoji.

## Interaction and accessibility rules

- Focus: one global `:focus-visible` outline (3px `ring`, 2px offset). Never removed.
- Base layer sets `cursor: pointer` on enabled controls, `not-allowed` on disabled ones.
- Touch targets: 44px below `md` (buttons, inputs, nav rows, checkbox cells, bottom bar), and at every width on the touch stations (POS, packing, wave pick list).
- Theme: Terang / Gelap / Sistem, stored in `localStorage["drack-omni-theme"]`, applied before paint by `components/theme-script.ts`. Print always uses the light palette.
- Navigation is one model, `NAV_HUBS` in `components/sidebar.tsx`: nine hubs (Penjualan, the sales and customer hub, sits after Pesanan). Pages a role cannot open are filtered with `canSeePath` (same map the server enforces); empty hubs disappear.
  - Top navigation (`lg` and up, since 2026-11 the only desktop navigation; the left sidebar is gone): a 64px sticky soft bar with the wordmark, the demo tag and the hub tabs (`HubTabs` in `components/top-nav.tsx`). Single-page hubs (Dashboard, Kasir) are links; hubs with several pages are buttons that open a dropdown of their pages (`aria-expanded`/`aria-controls`; Enter/Space toggle, ArrowDown opens and focuses the first link, arrows/Home/End move, Escape closes and returns focus, focus leaving or a click outside closes, mouse hover opens after 120ms). The current hub tab is pressed in (inset, blue, bold); pending counts stay on the tabs (Pesanan, Katalog). From `lg` to `xl` (1024–1279px) the hubs from Stok on fold into a "Lainnya" menu; from `xl` to 1479px only Laporan & keuangan, AI and Admin stay folded; from 1480px all nine show. The bar never scrolls and never runs under the right-hand icons (checked at 1024, 1280, 1440, 1480, 1520 and 1920).
  - Tablet (`md` to `lg`): a menu button at the left of the top bar opens the same `<dialog>` sheet as the phone Menu (`openMenu()`), and the bar shows the current page name.
  - Section tabs above the page title on a hub's list pages (text tabs; the current one is pressed in, blue and bold). Detail pages show a back link instead. A create form opts out with `tab: false`.
  - Right side of the top bar: search icon at every width (opens the Ctrl/Cmd+K palette, which replaced the sidebar's Cari entry; the search field and the date were dropped from the bar when the ninth hub arrived, the date now heads the notifications popover), notifications popover with the work queue counts, Pengaturan, account popover (theme toggle, mode, Keluar).
  - Phones: white bottom bar (Dashboard, Pesanan, Stok, Produk, Menu), active item blue with a top bar marker, and a native `<dialog>` sheet with every hub and page; Escape closes it and focus returns to Menu. `main` has bottom padding so the bar never covers content.
- Dashboard is a report in a bento grid: dated subtitle ("Per Kamis, 19 November 2026 pukul 08.02 WIB"), trend tile with the 30-day headline figure, work-queue tile, figure tiles with change against a named period (▲/▼ plus colour for direction only, "Belum ada data …" when there is no comparison), definitions under the row, work queue list, chart with legend and source line, statement tables with totals rows.
- Orders: segmented status control with counts, filters at the top of the table panel, floating bulk action bar on selection, sticky table header on desktop; below `md` each row reflows into a card (same markup, grid areas).
- Forms: every field has a visible `.label` (search boxes may use an sr-only label plus placeholder). Forms that collect input use `<ActionForm inlineError>`.
- Every data view says why it is empty and what fills it. `app/(app)/loading.tsx` (skeleton in the page's shape) and `error.tsx` (retry) cover loading and failure.
- Print: `.no-print` hides app chrome. Invoices A4/A5, POS receipts 58/80mm, labels and pick lists stay black on white with the rule in pure black.
- Copy: Bahasa Indonesia, plain and specific. No em dashes. No invented numbers: every figure on screen comes from the database; landing screenshots are labelled as demo data.

## Do / don't

- Do give each screen one primary button. Destructive actions last, after a divider.
- Do put the deciding field early in tables, right-align numbers, put units in headers, add a totals row where a column sums.
- Do use `.bento` + `Section`/`Stat` tiles for report-like screens and `Card` for forms and lists. Size tiles by importance, not to fill space.
- Do keep text dark on the base, the primary button solid blue, and a 1px border on every control; re-run the contrast check when a token changes.
- Don't extrude table rows, stack raised panels (nested ones go flat automatically), use same-colour extruded primary buttons, or rely on shadow alone for a boundary. Don't add gradients, glows, glass, neon, purple, hover scale or pills.
- Don't use channel colours outside channel marks and channel comparisons.
- Don't put Tailwind palette colours or hex in components. Add a token.
- Don't render `Product.emoji` as a visual. It stays a form field.
- Landing page and login: same soft base, raised tiles, icon chips and fonts. The landing features are a bento of raised tiles (flagship feature full width, smaller features in half tiles, step 4 as the blue accent tile), screenshots sit in a raised frame with an inset bezel; the login form is a raised tile with inset fields beside the navy column. Tone stays sober. Product visuals are real screenshots (regenerate `public/landing/*.png` from the demo when the UI changes) or the explanatory diagrams in `components/landing/mocks.tsx`.
