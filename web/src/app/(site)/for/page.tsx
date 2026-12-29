import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Breadcrumbs } from "@/components/seo/parts";
import { ToolIcon } from "@/components/site/tool-icon";
import { USE_CASES } from "@/lib/seo/use-cases";

export const metadata: Metadata = {
  title: "Who uses Snapdeft: students, sellers, freelancers and more",
  description: "File tools picked for the job you do: students, teachers, small businesses, online sellers, freelancers and job seekers.",
  alternates: { canonical: "/for" },
};

export default function UseCasesPage() {
  return (
    <div className="wrap pt-12 sm:pt-16">
      <Breadcrumbs items={[{ href: "/", label: "Home" }]} current="Who it's for" />
      <h1 className="mt-6 max-w-3xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">The right file tools for the work you do</h1>
      <div className="reveal-children mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {USE_CASES.map((u) => (
          <Link key={u.slug} href={`/for/${u.slug}`} className="fi-host group flex flex-col rounded-[24px] border border-line bg-surface p-6 transition-colors duration-150 hover:border-accent">
            <span className="flex gap-2">
              {u.jobs.slice(0, 3).map((j) => (
                <ToolIcon key={j.tool} id={j.tool} size="sm" />
              ))}
            </span>
            <h2 className="mt-5 text-lg font-medium text-ink">{u.name}</h2>
            <p className="mt-1 text-sm leading-6 text-ink-2">{u.h1}</p>
            <ArrowRight className="mt-5 h-4 w-4 text-ink-3 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-accent rtl:-scale-x-100" strokeWidth={1.75} />
          </Link>
        ))}
      </div>
    </div>
  );
}
