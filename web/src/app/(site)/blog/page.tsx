import type { Metadata } from "next";
import Link from "next/link";
import { PostCard, postDate } from "@/components/blog/post-card";
import { PostCover } from "@/components/blog/post-cover";
import { JsonLd } from "@/components/seo/json-ld";
import { POSTS, readingMinutes } from "@/content/blog";
import { BLOG_CATEGORIES, type BlogCategory } from "@/content/blog/types";
import { copyrightLd } from "@/lib/legal";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "Blog: photos, PDFs, video and voice notes explained",
  description: "Plain guides to image formats, PDF size, scanning, QR codes, passport photos and turning recordings into notes, written for people with a file to send.",
  alternates: { canonical: "/blog" },
};

export default function BlogPage() {
  const [lead, ...rest] = POSTS;
  const categories = (Object.keys(BLOG_CATEGORIES) as BlogCategory[]).map((id) => ({ id, label: BLOG_CATEGORIES[id].label, posts: rest.filter((p) => p.category === id) })).filter((c) => c.posts.length);
  return (
    <div className="wrap pt-12 sm:pt-16">
      <JsonLd data={{ "@type": "Blog", name: `${site.name} blog`, url: `${site.url}/blog`, ...copyrightLd, blogPost: POSTS.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${site.url}/blog/${p.slug}`, datePublished: p.published })) }} />
      <h1 className="max-w-3xl text-balance text-4xl font-medium leading-[1.1] tracking-[-0.025em] text-ink sm:text-[52px]">Get any file into the shape you need</h1>
      <nav aria-label="Topics" className="no-scrollbar -mx-5 mt-7 flex gap-1.5 overflow-x-auto px-5 sm:mx-0 sm:px-0">
        {categories.map((c) => (
          <a key={c.id} href={`#${c.id}`} className="shrink-0 rounded-[12px] border border-line bg-surface px-3 py-1.5 text-sm text-ink-2 transition-colors hover:border-line-strong hover:text-ink">
            {c.label}
          </a>
        ))}
      </nav>

      <Link href={`/blog/${lead.slug}`} className="card group mt-8 grid overflow-hidden transition-colors hover:border-line-strong lg:grid-cols-[1.3fr_1fr]">
        <PostCover post={lead} size="lg" />
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <p className="text-sm text-ink-3">
            {postDate(lead.published)} · {readingMinutes(lead)} min read
          </p>
          <h2 className="mt-3 text-balance text-2xl font-medium leading-tight tracking-[-0.02em] text-ink sm:text-[32px]">{lead.title}</h2>
          <p className="mt-3 leading-7 text-ink-2">{lead.description}</p>
        </div>
      </Link>

      {categories.map((c) => (
        <section key={c.id} id={c.id} aria-labelledby={`${c.id}-h`} className="scroll-mt-24 pt-16">
          <h2 id={`${c.id}-h`} className="text-[26px] font-medium tracking-[-0.015em] text-ink">
            {c.label}
          </h2>
          <ul className="reveal-children mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {c.posts.map((p) => (
              <li key={p.slug}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
