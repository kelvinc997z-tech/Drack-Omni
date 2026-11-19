# Drack Omni design system

Source of truth for the tokens is `app/globals.css` (`@theme` plus the `[data-theme="dark"]` overrides). This file is the design read, the reasons behind each decision, and the rules for anyone building a new screen, including the public landing page at `/`.

## Design read

**Who uses it.** Admin, warehouse (Gudang) and CS staff of Indonesian Shopee, TikTok Shop and Tokopedia sellers, plus the Owner who reads the numbers. Staff keep it open all day on a 1366×768 laptop, a tablet at the packing table or the POS counter, and a phone in the warehouse. They read order numbers, SKUs and resi codes and match them against parcels and printed labels.

**What the screens must do.** Show what needs doing now (Perlu diproses, Siap kirim, unmapped listings, low stock), let staff clear it in bulk, and give the Owner money figures they can trust: omzet, laba kotor, pencairan, laba rugi. Density, scan-ability and speed matter more than decoration. Copy is Bahasa Indonesia.

**Direction: institutional bento + glass.** The Owner asked for a bento grid and glassmorphism in blue and white. Executed as a bank or treasury operations console, not a marketing page: frosted white panels on a calm, static blue-white wash, a deep-navy glass sidebar, serif document headings, tabular figures and the statement rule inside every table. Report screens are bento grids whose tile sizes follow importance; list, detail and form screens keep dense tables inside glass panels.

Reading this as: operations back-office and financial report for seller staff and owners, institutional bento + glass, dial **ENERGY 2 / RHYTHM 3 / MOTION 1**.

- ENERGY 2: one soft blue wash behind everything (two blurred light sources, low contrast, static) and translucent panels. No neon, no glow, no purple, no rainbow gradients, no floating blobs. The one accent is still the working blue.
- RHYTHM 3: bento tiles of deliberately different sizes on report screens (Dashboard: large trend tile, tall work-queue tile, four figure tiles, wide top-products table, channel and low-stock tiles; P&L: 2×2 figures beside the chart; Packing: wide scan tile, tall queue, small figure tiles). One gutter (12px phone, 16px from `md`), one radius per level.
- MOTION 1: hover and press colour changes, a 200ms sheet slide on the phone menu, toasts, the bulk bar, the sidebar group chevron. No hover scale or lift. Nothing loops. All of it stops under `prefers-reduced-motion`.

**Focal point per screen.** Dashboard: the figure row, then Antrian kerja. Orders: the table. Packing and POS: the scan field. Finance: the figure row and the statement table.

**Identity motif.** The statement rule, kept inside the glass: every table header sits on a dark 1px rule (`--color-rule`), with hairlines between rows and a dark rule over a totals row, like a printed financial statement. Second motif: every marketplace identifier (order no., SKU, resi, shop ID) is set in Atkinson Hyperlegible Mono through `.code`.

### AI-slop patterns removed from the earlier UI (audit of the "Dashboard V29" version)

The 2026-11 bento + glass restyle brings back panels, soft shadows and translucency because the Owner asked for them; items 2 and 3 below describe the generic version that was removed (identical cards, icon tiles, lift on hover), which stays removed.

1. Floating dark icon rail with hover flyouts: navigation labels hidden behind hover, a 28px-radius pill column with a glowing blue active circle (`shadow-[0_6px_16px_-4px_rgb(37_99_235/0.6)]`). Replaced by a labeled navy sidebar with collapsible groups.
2. Everything as the same white 18px-radius card with a soft shadow on a grey canvas. Now: white page, ruled sections on the Dashboard, 4px hairline panels elsewhere, no shadows except layers that cover content.
3. Icon-in-tinted-circle stat tiles (`Stat` with a Wallet/Chart/TrendingUp icon in a `bg-primary-soft` circle) and lift-on-hover (`card-lift` translate + blue shadow). Now a ruled figure row (`StatRow`), no icons, no lift.
4. Hero card: the blue-filled "Perlu diproses" tile among five equal tiles with chevron-in-circle buttons. Now a compact ruled work-queue list with counts.
5. Pill everything: pill buttons, pill segmented tabs, pill search fields, pill selects, pill status badges, round icon buttons, pill bulk bar, pill POS total bar. Now rectangles: 2px tags, 3px controls, 4px panels, 6px dialogs.
6. Oversized light titles (34px regular, -0.02em) that took vertical space from the table. Now a 28px serif semibold title with a one-line subtitle.
7. Rainbow stacked bar chart (four brand colours per bar) for a question about total daily revenue. Now one blue series, a dashed average line and an outlined "today" bar; channel colours only where channels are compared (channel table and share bar).
8. An implausible delta shown as decoration ("naik 37229%") without saying the comparison period had almost no data. The delta component now names the period and says when no comparison data exists.
9. Coloured count bubbles with rings everywhere (rail, bottom bar), a decorative red dot on the bell. Now a square count tag with the number, and the bell shows the actual count.
10. Whole-row danger tint on every "Selisih" payout row. The status tag and the red figure carry the state.
11. Landing: icon-in-circle feature headings, a rounded tinted final CTA band, a hand-built HTML replica of the orders screen and of the report used as "product shots". Now plain serif headings, a ruled closing row, and real screenshots of the app in demo mode (`public/landing/*.png`), labelled as such.
12. Login: a 28px-radius navy panel with icon circles. Now a square navy column with a ruled list.
13. "D" letter logo with a blue status dot that marked nothing. No logo was supplied, so the product name is a serif wordmark (R-23).

### Glass and bento rules (2026-11 restyle)

- **Glass recipe** (`glass` utility): `--color-glass` (white 80% light, navy `rgb(16 28 50 / .8)` dark) + `backdrop-filter: blur(16px) saturate(140%)` (10px on phones) + 1px `--color-glass-line` border + `--color-glass-edge` 1px ring + soft blue-tinted `--shadow-sm`. `glass-strong` (90–92%) is for layers over scrolling content: top bar, bottom bar, popovers, command palette, phone menu sheet, toasts, bulk bar. `rail-glass` is the navy sidebar (94% light, 90% dark).
- **Glass never stacks.** A `.card`/`.tile` inside another tile or panel turns into a plain white surface with a hairline (rule in `globals.css`), so each region has one blurred layer. Table rows never blur; row hover is a `primary-soft` tint.
- **Wash**: `body::before`, fixed, static radial gradients in blue tones from `#f1f5fb` to `#d0dcf1` (dark: `#060c18` to `#10244b`). Darkest tone is the one used for every contrast check below.
- **Fallbacks**: `@supports not (backdrop-filter)` and `@media (prefers-reduced-transparency: reduce)` swap every glass token for the solid `surface`/`rail` colours (the reduced-transparency branch also removes the wash and the filter). Print drops the wash, glass, blur and shadows: black on white with grey hairlines.
- **Bento**: `.bento` = 1 column on phones, 6 from `md`, 12 from `lg`, gap 12/16px. `.tile` = padded glass panel (16/20px). `Section` renders as a tile; `Stat` takes `className="tile md:col-span-3 ..."` to be a bento cell and `size="lg"` for the headline figure; `StatRow` is a row of figure tiles (1 column below 420px, 2 up to `lg`, one row from `lg`; `stat-grid` keeps 2×2 beside a chart).

## Color tokens

Use these as Tailwind utilities (`bg-surface`, `text-muted`, `border-rule`, `text-ch-shopee`...). Do not use Tailwind's built-in palette (`slate-*`, `amber-*`...) in new code: it ignores dark mode. Do not hard-code hex in components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `bg` / `surface` | #edf2f9 / #ffffff | #070e1c / #0f1a2c | solid page colour under the wash / opaque surfaces (inputs, nested panels, fallbacks) |
| `glass` / `glass-strong` / `glass-solid` | white 80% / white 90% / #f6f8fc | navy 80% / navy 92% / #101e37 | tiles and panels / bars and popovers / opaque equivalent for sticky table headers |
| `glass-line` / `glass-edge` | white 85% / rgb(22 50 110 / .12) | rgb(160 185 230 / .14) / black 35% | panel border / outer 1px ring |
| `surface-2` | #eff3f9 | #16243d | quiet fills, subtotal rows |
| `surface-3` | #e7ebf1 | #1d2c47 | pressed, neutral tag, skeleton, bar tracks |
| `fg` | #0e1b2e | #e4e9f2 | body text |
| `muted` | #4f5b6d | #9aa7bd | captions, column labels, notes |
| `neutral-strong` | #2c3a50 | #c5cedd | secondary text that must read stronger than muted |
| `border` | #d3dbe7 | #24324d | hairlines between rows and around panels |
| `border-strong` | #7a8496 | #66748e | control outlines (3:1 non-text) |
| `rule` | #0e1b2e | #8996ad | statement rule: top of report sections, under table headers, above totals |
| `primary` / `-hover` / `-soft` / `on-primary` | #1a47b8 / #133a99 / #ebf0fa / #fff | #7fa6ff / #a3c0ff / #172a52 / #0a1220 | actions, links, current tab, focus ring (`ring`), chart (`chart-1`) |
| `rail` / `rail-glass` / `rail-fg` / `rail-dim` / `rail-hover` / `rail-active` / `rail-line` | #0b2350 / navy 94% / #c3cee3 / #8fa2c7 / #143168 / #1f3f80 / #1d3a72 | #07142e / rgb(5 14 34 / .9) / same / same / #10224a / #17306a / #142a58 | navy glass sidebar (`rail` is its solid fallback) |
| `success` / `-soft` / `on-success` | #12704a / #e6f4ec / #fff | #4cc587 / #10301f / #0a1220 | done, settled, positive change |
| `warning` / `-soft` / `on-warning` | #8a5300 / #fcf0db / #fff | #edb052 / #382a0f / #0a1220 | needs action now (Perlu diproses, low stock) |
| `danger` / `-soft` / `on-danger` | #b42318 / #fcebe9 / #fff | #f28b80 / #3d1815 / #0a1220 | destructive, out of stock, unmapped, negative change |
| `info` / `-soft` | #0d6a8a / #e3f2f8 | #5bc0e3 / #0e2c38 | in transit |
| `ch-shopee` / `ch-tiktok` / `ch-tokopedia` / `ch-manual` | #ee4d2d / #111827 / #06a015 / #64748b | #ff6a4a / #e6e8ec / #2ec23d / #94a3b8 | channel marks, and bars only where channels are compared |

**Why these colours.** The owner asked for blue and white, in an institutional register. Navy (#0b2350) is the brand surface: it carries the sidebar and the avatar tile, so the product reads as blue at a glance while the work area stays white glass on a pale blue wash. One working blue (#1a47b8) does everything interactive; it sits apart from the three channel hues and from the status colours. Colour beyond that is reserved for status (success, warning, danger, info) and channel identity, never for decoration. Neutrals are cool greys tinted toward the navy.

**Order status tones** (`STATUS_TONE` in `components/ui-client.tsx`): Belum Bayar neutral, Perlu Diproses warning, Siap Kirim primary, Dalam Pengiriman info, Selesai success, Dibatalkan danger. Every status keeps its text label.

### Contrast (checked with `.claude/skills/antislop-human/contrast-check.py`)

Glass is checked against the composited colour over the darkest wash tone (`#d0dcf1` light, `#10244b` dark):
Light glass `#f6f8fc`: fg 16.3, muted 6.5, primary 7.5, warning 6.0, danger 6.2, success 5.7, info 5.7, border-strong 3.6 (non-text). Muted directly on the wash 5.0. Bars at 90% (`#fafcfe`): muted 6.7. Row hover (`#f0f4fb`): muted 6.2, primary 7.2. Navy rail glass (`#172e5a`): rail-fg 8.4, rail-dim 5.2.
Dark glass `#101e37`: fg 13.7, muted 6.8, primary 7.0, warning 8.7, danger 7.0, success 7.6, info 8.0, border-strong 3.5 (non-text). Muted on the dark wash 6.3. Dark rail glass (`#061026`): rail-fg 12.0, rail-dim 7.4.
Solid-surface pairs (fallback and nested panels) as before:

Light: fg/white 17.3, muted/white 6.9, muted/surface-2 6.3, muted/surface-3 5.8, white/primary 8.0, white/primary-hover 10.0, primary/primary-soft 7.0, primary/surface-2 7.3, warning/soft 5.6, danger/soft 5.7, success/soft 5.4, info/soft 5.3, white/success 6.1, white/danger 6.6, border-strong/white 3.8 and /surface-2 3.5 (non-text).
Sidebar: rail-fg/rail 9.7, rail-dim/rail 6.0, white/rail-active 10.1, rail-fg/rail-active (dark) 8.0.
Dark: fg/surface 14.3, muted/surface 7.2, muted/surface-3 5.7, muted/bg 7.7, on-primary/primary 7.9, primary/surface 7.3, primary/primary-soft 5.9, on-success/success 8.6, warning/soft 7.3, border-strong/surface 3.7 and /surface-2 3.4 (non-text), rule/surface 5.8.
All text pairs pass WCAG AA (4.5:1); control outlines and the rule pass 3:1.

## Typography

Three families through `next/font/google`, self-hosted at build (no request to Google at runtime):

- `font-sans`: **Atkinson Hyperlegible Next** (variable 200–800). Made by the Braille Institute so 0/O, 1/l/I, 5/S and 8/B never look alike. Staff match codes on screen against parcels and labels; a misread is a wrong parcel. It has tabular figures (`tnum`), which every table and figure uses. The zero is slashed; that is the point of the face, and it is the convention of financial terminals.
- `font-mono` / `.code`: **Atkinson Hyperlegible Mono** for identifiers only (order no., SKU, resi, shop ID, env var names). Never for headings.
- `font-serif`: **Source Serif 4** (variable, optical size) for page titles (`h1`) and report section headings (`.h-section`) only. A transitional serif gives the report register the owner asked for; everything interactive stays in the sans.

Scale: page title 24px (phone) / 28px serif semibold; report section heading 19px serif; panel title 15px sans semibold; body and tables 14px; column labels and figure labels 11px semibold uppercase with 0.06em tracking (`.eyebrow`, `thead th`), used only where staff scan across wide tables and figure rows; captions 12px. Figures in the figure row 24px semibold tabular. Inputs are 16px below `md` (no iOS zoom), 14px from `md`.

Numbers: `tabular-nums` everywhere, right-aligned (`.num`), unit in the column header where the column is money ("Omzet (Rp)") so cells can show bare figures; money elsewhere goes through `rupiah()`, counts through `number()` from `lib/format`.

## Shape, elevation, spacing

- Radius: `sm` 4px (tags, count tags), `md` 8px (buttons, inputs, segmented control, list items), `lg` 14px (tiles, panels), `xl` 16px (dialogs, popovers, sheets, bulk bar, toasts, screenshot frames). No pills. The only round shapes are the auto-sync switch and timeline dots.
- Elevation: tiles sit just above the wash (`shadow-sm`: 1px contact + soft blue-tinted 28px blur, low opacity). `shadow-lg` only for layers that cover content.
- Spacing: 4px grid. Inside components 4/8/12; bento gutter 12px (phone) / 16px; tile padding 16/20px. Table rows 10px vertical padding.
- Layout: navy glass sidebar 240px from `lg`, 64px icon column from `md` to `lg`, glass bottom bar below `md`. The top bar is a 56px frosted strip (`glass-strong`) with a hairline, sticky, so content scrolls under it. Content max 1600px with 16/24/32px gutters.

## Component classes (`@layer components`)

| Class | Purpose |
|---|---|
| `glass`, `glass-strong`, `rail-glass` | utilities: frosted surfaces (see Glass rules) |
| `.card` | glass panel, 14px radius (forms, lists, tables) |
| `.card-lift` | panel or figure that is a link: blue 1px ring on hover, no lift |
| `.tile` | padded glass panel: a bento cell (`Section`, figure tiles) |
| `.bento` | 1 / 6 / 12-column bento grid with one gutter |
| `.section-rule`, `.h-section` | heading row and serif heading inside a tile (used by `Section`) |
| `.eyebrow` | small uppercase column or figure label |
| `.stat-row`, `.stat-grid` | row of figure tiles (used by `StatRow`); 2×2 variant |
| `.btn-primary` | one per view: the main action ("Tarik pesanan terbaru", "Simpan & sinkronkan") |
| `.btn` | secondary action, outlined |
| `.btn-soft` | quiet blue outlined action next to a filter (Filter, Terapkan) |
| `.btn-danger` | destructive (Batalkan, Reset data demo) |
| `.btn-ghost` | low emphasis (Reset, close) |
| `.btn-sm`, `.btn-icon` | compact row action; square icon button (add `aria-label`) |
| `.icon-btn` | top bar icon button (add `aria-label`) |
| `.seg`, `.seg-item`, `.seg-count` | segmented control: joined rectangles, current one filled blue, count beside the label |
| `.input`, `.label`, `.hint` | fields (44px on touch layouts, 36px from `md`), visible label, helper text |
| `.table`, `.table-hover`, `.table-flush`, `.num` | statement-style table; `table-flush` drops the side padding inside tiles; `tfoot` gets the dark totals rule |
| `.tag` | status or label tag (square-cornered, tinted, always text) |
| `.code` | identifier text |

React building blocks: `Sidebar` (labeled navy column, collapsible groups), `SectionNav` (underlined section tabs), `MobileNav` (bottom bar and menu sheet), `TopBar` and `CommandPalette` (`components/top-bar.tsx`), `PageHeader`, `Section` (report block as a bento tile), `StatRow` + `Stat` (figure tiles; with `href` the whole figure is a link), `Card` (panel), `CardLink` (text link with chevron), `ProductThumb`/`ProductCell`, `ChannelBadge`, `StatusBadge`, `Empty`, `ActionForm`/`SubmitButton`, `ThemeToggle`, `ThemeCycleButton`, `toast()`, `RevenueChart`.

## Icons

`lucide-react`, chosen for what the action does, not as decoration: Truck = atur pengiriman, PackageCheck = diserahkan ke kurir, Printer = cetak label, ClipboardList = picking list, RefreshCw = tarik/sinkron, Warehouse = stok, Store = listing, Plug = toko terhubung. 16px in buttons and the sidebar, 18px in the top bar, 20px in the bottom bar. Always `aria-hidden`; the text label does the work. No icon tiles, no decorative glyphs, no emoji. Report sections, figure rows and section tabs carry no icons at all.

## Interaction and accessibility rules

- Focus: one global `:focus-visible` outline (2px `ring`, 2px offset); white on the navy sidebar. Never removed.
- Base layer sets `cursor: pointer` on enabled controls, `not-allowed` on disabled ones.
- Touch targets: 44px below `md` (buttons, inputs, nav rows, checkbox cells, bottom bar), and at every width on the touch stations (POS, packing, wave pick list).
- Theme: Terang / Gelap / Sistem, stored in `localStorage["drack-omni-theme"]`, applied before paint by `components/theme-script.ts`. Print always uses the light palette.
- Navigation is one model, `NAV_HUBS` in `components/sidebar.tsx`: seven hubs. Pages a role cannot open are filtered with `canSeePath` (same map the server enforces); empty hubs disappear.
  - Sidebar (`lg`): single-page hubs are rows; multi-page hubs are groups whose header button (`aria-expanded`) collapses them. The group holding the current page starts open, so the list fits a 768px-tall laptop. Collapsed groups show their pending count. Current page: white text, deeper navy fill, white bar on the left edge. Search (Ctrl K) and theme at the bottom.
  - Icon column (`md` to `lg`): one icon per hub with a tooltip on hover and focus; the same left-bar marker.
  - Section tabs above the page title on a hub's list pages (underlined text tabs). Detail pages show a back link instead. A create form opts out with `tab: false`.
  - Top bar: hub › page breadcrumb, "Mode demo" tag in demo mode, date (Asia/Jakarta, from `xl`), search field opening the Ctrl/Cmd+K palette, notifications popover with the work queue counts, Pengaturan, account popover (theme, mode, Keluar).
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
- Do keep glass opacity at 80%+ and re-run the contrast check against the darkest wash tone when a token changes.
- Don't stack glass (nested panels become solid automatically), blur table rows, or add more wash shapes. Don't add glows, neon, purple, hover scale, pills or icon tiles.
- Don't use channel colours outside channel marks and channel comparisons.
- Don't put Tailwind palette colours or hex in components. Add a token.
- Don't render `Product.emoji` as a visual. It stays a form field.
- Landing page and login: same wash, glass tiles and fonts. The landing features are a bento of glass tiles (flagship feature full width, smaller features in half tiles), screenshots sit in a glass frame; the login form is a glass tile beside the navy glass column. Tone stays sober. Product visuals are real screenshots (regenerate `public/landing/*.png` from the demo when the UI changes) or the explanatory diagrams in `components/landing/mocks.tsx`.
