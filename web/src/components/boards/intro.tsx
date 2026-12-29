"use client";
import { Check, FileText, ImageIcon, Link2 } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { useBoardOptions } from "@/lib/client/config";
import { cn } from "@/lib/utils/cn";

const POINTS = [
  ["A space for every client", "Keep each company apart, with its own boards, notes and files."],
  ["Drag anything, on any screen", "Notes, photos, files, links, tables and to-do lists. It works with one finger on a phone."],
  ["Work on it together", "Share a board with a link or an email. See who is there, where they point and what they change."],
  ["Your files stay yours", "Photos and files are saved on your device and, if you like, in your own Google Drive. We don't keep a copy."],
  ["Reminders on everything", "Set one on a task or a card. It rings on your computer and in the app on your phone."],
  ["Bring your old board", "Give AI a screenshot or an export from Notion, Trello or any other app and it builds the same board here."],
] as const;

/** What people see before they sign in. */
export function BoardsIntro({ board }: { board?: string }) {
  const { title, subtitle } = useBoardOptions();
  const next = board ? encodeURIComponent(`/boards?b=${board}`) : "/boards";
  return (
    <div className="wrap pb-16 pt-2 md:pt-8" data-testid="boards-intro">
      <div className="grid items-center gap-10 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div>
          <h1 className="text-[36px] font-medium leading-[1.08] tracking-[-0.03em] text-ink sm:text-[52px]">{board ? "Someone shared a board with you" : title}</h1>
          <p className="mt-5 max-w-md text-[17px] leading-7 text-ink-2">{board ? "Sign in or create a free account to open it. You can work on it together and see each other's changes as they happen." : subtitle}</p>
          <div className="mt-7 flex flex-wrap gap-2">
            <ButtonLink href={`/sign-up?next=${next}`} size="lg">Create a free account</ButtonLink>
            <ButtonLink href={`/sign-in?next=${next}`} size="lg" variant="secondary">Sign in</ButtonLink>
          </div>
          <p className="mt-4 text-sm text-ink-2">Free. You need an account so your boards stay private to you.</p>
        </div>
        <Preview />
      </div>
      <dl className="mt-16 grid gap-x-10 gap-y-8 border-t border-line pt-10 sm:grid-cols-2 lg:grid-cols-5">
        {POINTS.map(([t, d]) => (
          <div key={t}>
            <dt className="text-base font-medium text-ink">{t}</dt>
            <dd className="mt-2 text-[15px] leading-6 text-ink-2">{d}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Home page section. */
export function BoardsTeaser() {
  const { enabled } = useBoardOptions();
  if (!enabled) return null;
  return (
    <section className="lazy-section border-y border-line bg-surface">
      <div className="wrap grid items-center gap-8 py-14 sm:py-24 lg:grid-cols-[5fr_7fr] lg:gap-16">
        <div>
          <h2 className="text-[28px] font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[40px]">Boards for everything you are working on</h2>
          <p className="mt-4 max-w-md text-[15px] leading-6 text-ink-2 sm:text-[17px] sm:leading-7">One space for each client. Drag notes, photos, files and links onto a board, on your phone or computer.</p>
          <ButtonLink href="/boards" size="lg" className="mt-6">Open boards</ButtonLink>
        </div>
        <Preview />
      </div>
    </section>
  );
}

function Preview() {
  const card = "bd absolute rounded-[16px] text-ink";
  return (
    <div aria-hidden className="bd-canvas !touch-auto relative aspect-[4/5] overflow-hidden rounded-[28px] border border-line sm:aspect-[7/5]" style={{ backgroundSize: "22px 22px" }}>
      <div className="bd bd-group bd-blue absolute left-[4%] top-[5%] h-[90%] w-[58%] rounded-[24px] sm:w-[45%]">
        <p className="flex items-center gap-2 p-4 text-[15px] font-semibold text-ink"><span className="bd-dot h-2.5 w-2.5 rounded-full" /> Café Noor</p>
      </div>
      <div className={cn(card, "bd-yellow left-[8%] top-[17%] w-[50%] p-3.5 text-[14px] leading-5 sm:w-[37%]")}>New menu and window sign. Opening on 14 March.</div>
      <div className={cn(card, "left-[8%] top-[38%] w-[50%] p-3.5 text-[14px] sm:w-[37%]")}>
        <p className="font-semibold">To do</p>
        {[["Send the offer", true], ["First menu draft", true], ["Print the sign", false]].map(([t, d]) => (
          <p key={String(t)} className={cn("mt-2.5 flex items-center gap-2", d && "text-ink-3 line-through")}>
            <span className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-[6px] border", d ? "border-accent bg-accent text-accent-ink" : "border-line-strong")}>{d && <Check className="h-3 w-3" strokeWidth={3} />}</span> {t}
          </p>
        ))}
      </div>
      <div className={cn(card, "left-[8%] top-[78%] flex w-[50%] items-center gap-2.5 p-3 text-[13px] sm:w-[37%]")}><FileText className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} /> <span className="truncate">Menu-v2.pdf</span></div>
      <svg className="absolute inset-0 hidden h-full w-full sm:block" viewBox="0 0 100 100" preserveAspectRatio="none">
        <path d="M46 26 C53 26 52 22 58 22" fill="none" stroke="var(--ink-3)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className={cn(card, "right-[4%] top-[8%] grid h-[34%] w-[30%] place-items-center overflow-hidden !bg-[#d9a441] sm:w-[38%]")}><ImageIcon className="h-9 w-9 text-white" strokeWidth={1.5} /></div>
      <div className={cn(card, "right-[4%] top-[48%] flex w-[30%] items-center gap-2.5 p-3 text-[13px] sm:w-[38%]")}><Link2 className="h-5 w-5 shrink-0 text-accent" strokeWidth={1.75} /> <span className="truncate">Colour ideas</span></div>
      <div className={cn(card, "bd-green right-[4%] top-[63%] w-[30%] p-3.5 text-[13px] leading-5 sm:w-[38%] sm:text-[14px]")}>Owner likes warm yellow and handwriting.</div>
    </div>
  );
}
