import { LensLoader } from "@/components/ui/lens-loader";

/** Route loading state: a thin progress bar plus a skeleton of the page shell. */
export default function Loading() {
  return (
    <div aria-busy className="wrap pb-24 pt-[120px]">
      <div className="fixed inset-x-0 top-0 z-50 h-0.5 overflow-hidden" aria-hidden>
        <div className="h-full w-1/3 bg-accent [animation:route-bar_1.1s_cubic-bezier(0.45,0,0.55,1)_infinite]" />
      </div>
      <div className="flex items-center gap-3">
        <LensLoader size={28} />
        <span className="text-sm text-ink-3">Loading</span>
      </div>
      <div className="skeleton mt-8 h-10 w-2/3 max-w-xl" />
      <div className="skeleton mt-4 h-5 w-1/2 max-w-md" />
      <div className="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="skeleton h-40 !rounded-[16px]" />
        ))}
      </div>
    </div>
  );
}
