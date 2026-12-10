import { cn } from "@/lib/utils/cn";

export const D_PATH = "M322 272H502A240 240 0 0 1 502 752H322Q282 752 282 712V312Q282 272 322 272ZM418 392H502A120 120 0 0 1 502 632H418Q402 632 402 616V408Q402 392 418 392Z";

/** 4-point AI sparkle as an SVG path (concave star), centred on cx/cy with radius r. */
export const sparklePath = (cx: number, cy: number, r: number, k = 0.14) => {
  const q = r * k;
  return `M${cx} ${cy - r}Q${cx + q} ${cy - q} ${cx + r} ${cy}Q${cx + q} ${cy + q} ${cx} ${cy + r}Q${cx - q} ${cy + q} ${cx - r} ${cy}Q${cx - q} ${cy - q} ${cx} ${cy - r}Z`;
};

/**
 * Logo v2: red → dark-red tile, white D, white AI sparkle. `themed` follows the user's colour.
 * The tile is a CSS gradient (not an SVG gradient) so it never depends on a shared <defs> id —
 * a hidden copy (e.g. the splash) would otherwise blank every other logo on the page.
 */
export function LogoMark({ size = 32, className, themed = true, animated = false }: { size?: number; className?: string; themed?: boolean; animated?: boolean }) {
  const bg = themed ? "linear-gradient(135deg, var(--accent), var(--accent-deep))" : "linear-gradient(135deg, #E5243B, #7A0A16)";
  return (
    <span aria-hidden className={cn("inline-block shrink-0 overflow-hidden rounded-[22.5%]", className)} style={{ width: size, height: size, background: bg }}>
      <svg viewBox="0 0 1024 1024" width={size} height={size} className="block">
        <path fill="#FFFFFF" fillRule="evenodd" d={D_PATH} transform="translate(-28 40)" />
        <g className={animated ? "origin-[772px_246px] animate-twinkle" : undefined}>
          <path fill="#FFFFFF" d={sparklePath(772, 246, 142)} />
        </g>
        <g className={animated ? "origin-[884px_420px] animate-twinkle [animation-delay:-1.2s]" : undefined}>
          <path fill="#FFFFFF" fillOpacity="0.85" d={sparklePath(884, 420, 56)} />
        </g>
      </svg>
    </span>
  );
}

export function Logo({ className, animated = true }: { className?: string; animated?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark size={30} animated={animated} className="shadow-[0_6px_16px_-6px_var(--accent)] ring-1 ring-black/5" />
      <span className="text-[21px] font-extrabold tracking-[-0.04em] text-ink">deftly</span>
    </span>
  );
}
