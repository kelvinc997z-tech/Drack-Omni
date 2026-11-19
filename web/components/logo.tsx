/**
 * Drack Omni mark: three marketplace lines (Shopee, TikTok Shop, Tokopedia) feeding one "D".
 * Same artwork as public/logo.svg and app/icon.svg. Decorative: pair it with the visible name.
 */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false" className={className}>
      <defs>
        <linearGradient id="drack-logo-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#17357a" />
          <stop offset="1" stopColor="#1e4fc2" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#drack-logo-g)" />
      <g fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M27 15h6a17 17 0 0 1 0 34h-6z" />
        <path d="M12 22h15M12 32h15M12 42h15" />
      </g>
      <g fill="#fff">
        <circle cx="11" cy="22" r="3" />
        <circle cx="11" cy="32" r="3" />
        <circle cx="11" cy="42" r="3" />
      </g>
      <circle cx="35.5" cy="32" r="4.5" fill="#7fb0ff" />
    </svg>
  );
}
