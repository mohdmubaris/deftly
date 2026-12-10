import { ButtonLink } from "@/components/ui/button";
import { Aurora } from "@/components/site/aurora";
import { LogoMark } from "@/components/site/logo";

export default function NotFound() {
  return (
    <main className="relative grid min-h-dvh place-items-center px-5 text-center">
      <Aurora />
      <div className="animate-rise">
        <LogoMark size={64} className="mx-auto animate-float" />
        <p className="text-grad mt-6 text-7xl font-extrabold tracking-tighter">404</p>
        <h1 className="mt-2 text-2xl font-bold text-ink">This page wandered off.</h1>
        <p className="mt-1 text-ink-2">The link may be old or mistyped.</p>
        <div className="mt-6 flex justify-center gap-2">
          <ButtonLink href="/">Home</ButtonLink>
          <ButtonLink href="/tools" variant="secondary">
            All tools
          </ButtonLink>
        </div>
      </div>
    </main>
  );
}
