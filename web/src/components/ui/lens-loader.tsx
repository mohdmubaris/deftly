import { D_PATH, sparklePath } from "@/components/site/logo";
import { cn } from "@/lib/utils/cn";

/** The Snapdeft loader: a red → dark-red arc orbits the D while the AI sparkle twinkles (loops). */
export function LensLoader({ size = 40, className, label = "Loading" }: { size?: number; className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className={cn("relative inline-block", className)} style={{ width: size, height: size }}>
      <svg viewBox="0 0 40 40" className="absolute inset-0 animate-orbit" aria-hidden>
        <defs>
          <linearGradient id="snapdeft-arc" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style={{ stopColor: "var(--accent)" }} />
            <stop offset="1" style={{ stopColor: "var(--accent-deep)", stopOpacity: 0.2 }} />
          </linearGradient>
        </defs>
        <circle cx="20" cy="20" r="17" fill="none" stroke="url(#snapdeft-arc)" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="80 107" />
      </svg>
      <svg viewBox="0 0 1024 1024" className="absolute inset-[22%]" aria-hidden>
        <path style={{ fill: "var(--accent)" }} fillRule="evenodd" d={D_PATH} transform="translate(-28 40)" />
        <path style={{ fill: "var(--accent)" }} d={sparklePath(772, 246, 142)} className="origin-[772px_246px] animate-twinkle" />
      </svg>
    </span>
  );
}
