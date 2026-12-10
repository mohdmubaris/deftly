import { cn } from "@/lib/utils/cn";

export const D_PATH = "M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272ZM418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z";

/** 4-point AI sparkle as an SVG path (concave star), centred on cx/cy with radius r. */
export const sparklePath = (cx: number, cy: number, r: number, k = 0.14) => {
  const q = r * k;
  return `M${cx} ${cy - r}Q${cx + q} ${cy - q} ${cx + r} ${cy}Q${cx + q} ${cy + q} ${cx} ${cy + r}Q${cx - q} ${cy + q} ${cx - r} ${cy}Q${cx - q} ${cy - q} ${cx} ${cy - r}Z`;
};

/** Logo v2: red → dark-red tile, white D, white AI sparkle. `themed` follows the user's colour. */
export function LogoMark({ size = 32, className, themed = true, animated = false }: { size?: number; className?: string; themed?: boolean; animated?: boolean }) {
  const id = themed ? "deftly-logo-t" : "deftly-logo";
  const a = themed ? "var(--accent)" : "#E5243B";
  const b = themed ? "var(--accent-deep)" : "#7A0A16";
  return (
    <svg viewBox="0 0 1024 1024" width={size} height={size} className={cn("shrink-0", className)} aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          {/* CSS variables only resolve via style, not presentation attributes */}
          <stop offset="0" style={{ stopColor: a }} />
          <stop offset="1" style={{ stopColor: b }} />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill={`url(#${id})`} />
      <path fill="#FFFFFF" fillRule="evenodd" d={D_PATH} transform="translate(-28 40)" />
      <g className={animated ? "origin-[772px_246px] animate-twinkle" : undefined}>
        <path fill="#FFFFFF" d={sparklePath(772, 246, 142)} />
      </g>
      <g className={animated ? "origin-[884px_420px] animate-twinkle [animation-delay:-1.2s]" : undefined}>
        <path fill="#FFFFFF" fillOpacity="0.85" d={sparklePath(884, 420, 56)} />
      </g>
    </svg>
  );
}

export function Logo({ className, animated = true }: { className?: string; animated?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={30} animated={animated} className="rounded-[7px] shadow-[0_6px_16px_-8px_var(--accent)]" />
      <span className="text-[21px] font-extrabold tracking-[-0.04em] text-ink">deftly</span>
    </span>
  );
}
