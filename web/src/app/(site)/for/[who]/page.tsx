import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Breadcrumbs, FaqList, LinkList } from "@/components/seo/parts";
import { ToolIcon } from "@/components/site/tool-icon";
import { ButtonLink } from "@/components/ui/button";
import { USE_CASES, findUseCase } from "@/lib/seo/use-cases";
import { TOOLS } from "@/lib/tools";

type Props = { params: Promise<{ who: string }> };

export const instant = false;
export const generateStaticParams = () => USE_CASES.map((u) => ({ who: u.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const u = findUseCase((await params).who);
  if (!u) return {};
  return { title: u.title, description: u.description, alternates: { canonical: `/for/${u.slug}` } };
}

export default async function UseCasePage({ params }: Props) {
  const u = findUseCase((await params).who);
  if (!u) notFound();
  return (
    <div className="wrap pt-12 sm:pt-16">
      <Breadcrumbs items={[{ href: "/", label: "Home" }, { href: "/for", label: "Who it's for" }]} current={u.name} />
      <h1 className="mt-6 max-w-3xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">{u.h1}</h1>
      <p className="mt-5 max-w-2xl text-pretty text-[17px] leading-7 text-ink-2">{u.intro}</p>
      <div className="reveal-children mt-12 grid gap-4 sm:grid-cols-2">
        {u.jobs.map((j) => {
          const tool = TOOLS.find((t) => t.id === j.tool)!;
          return (
            <section key={j.title} className="fi-host card flex flex-col items-start p-6">
              <ToolIcon id={tool.id} />
              <h2 className="mt-4 text-lg font-medium text-ink">{j.title}</h2>
              <p className="mb-5 mt-1 text-sm leading-6 text-ink-2">{j.text}</p>
              <ButtonLink href={`/tools/${tool.slug}`} size="sm" variant="secondary" className="mt-auto">
                Open {tool.name}
              </ButtonLink>
            </section>
          );
        })}
      </div>
      <div className="mt-16 grid gap-12 lg:grid-cols-[1.6fr_1fr]">
        <FaqList faqs={u.faqs} />
        <div className="space-y-10">
          <LinkList title="Guides" links={u.links} />
          <p className="text-sm text-ink-2">
            Also for{" "}
            {USE_CASES.filter((x) => x.slug !== u.slug).map((x, i) => (
              <span key={x.slug}>
                {i > 0 && ", "}
                <Link href={`/for/${x.slug}`} className="text-ink underline decoration-accent underline-offset-4">
                  {x.name.toLowerCase()}
                </Link>
              </span>
            ))}
          </p>
        </div>
      </div>
    </div>
  );
}
