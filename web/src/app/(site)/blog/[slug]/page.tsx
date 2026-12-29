import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Article } from "@/components/blog/article";
import { PostCard, postDate } from "@/components/blog/post-card";
import { PostCover } from "@/components/blog/post-cover";
import { JsonLd } from "@/components/seo/json-ld";
import { Breadcrumbs, FaqList, ToolCta } from "@/components/seo/parts";
import { NewsletterForm } from "@/components/site/newsletter-form";
import { POSTS, postBySlug, readingMinutes, relatedPosts } from "@/content/blog";
import { BLOG_CATEGORIES } from "@/content/blog/types";
import { parseArticle } from "@/lib/markdown";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };

// Every page is prerendered, so block instead of streaming a shell (keeps real 404 status codes).
export const instant = false;

export const generateStaticParams = () => POSTS.map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = postBySlug((await params).slug);
  if (!post) return { title: "Article not found", robots: { index: false } };
  const path = `/blog/${post.slug}`;
  return {
    title: post.title,
    description: post.description,
    keywords: post.tags,
    alternates: { canonical: path },
    openGraph: { type: "article", url: path, title: post.title, description: post.description, publishedTime: post.published, modifiedTime: post.updated ?? post.published, images: ["/og-image.png"] },
  };
}

export default async function PostPage({ params }: Props) {
  const post = postBySlug((await params).slug);
  if (!post) notFound();
  const blocks = parseArticle(post.body);
  const toc = blocks.flatMap((b) => (b.t === "h" && b.level === 2 ? [b] : []));
  const org = { "@type": "Organization", name: site.name, url: site.url, logo: `${site.url}/icon-512.png` };
  return (
    <article className="wrap pt-10">
      <JsonLd
        data={{
          "@type": "BlogPosting",
          headline: post.title,
          description: post.description,
          datePublished: post.published,
          dateModified: post.updated ?? post.published,
          mainEntityOfPage: `${site.url}/blog/${post.slug}`,
          image: `${site.url}/og-image.png`,
          keywords: post.tags.join(", "),
          author: org,
          publisher: org,
        }}
      />
      <Breadcrumbs items={[{ href: "/blog", label: "Blog" }, { href: `/blog#${post.category}`, label: BLOG_CATEGORIES[post.category].label }]} current={post.title} />
      <header className="mt-6 max-w-4xl">
        <h1 className="text-balance text-4xl font-medium leading-[1.12] tracking-[-0.025em] text-ink sm:text-[48px]">{post.title}</h1>
        <p className="mt-4 text-sm text-ink-3">
          <time dateTime={post.published}>{postDate(post.published)}</time> · {readingMinutes(post)} min read
        </p>
      </header>
      <PostCover post={post} size="lg" className="mt-8 rounded-[28px]" />
      <div className="mt-12 grid gap-12 lg:grid-cols-[minmax(0,1fr)_300px] xl:gap-20">
        <div className="max-w-[720px]">
          <Article blocks={blocks} />
          {post.faq && post.faq.length > 0 && (
            <div className="mt-16">
              <FaqList faqs={post.faq} />
            </div>
          )}
        </div>
        <aside className="space-y-8 lg:sticky lg:top-24 lg:self-start">
          <ToolCta slug={post.tools[0]} />
          {toc.length > 2 && (
            <nav aria-label="On this page" className="hidden lg:block">
              <p className="text-sm text-ink-3">On this page</p>
              <ul className="mt-2 space-y-1.5">
                {toc.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className="text-sm leading-5 text-ink-2 transition-colors hover:text-ink">
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <div>
            <p className="mb-3 text-sm text-ink">Get the next one by email</p>
            <NewsletterForm source="blog" />
          </div>
        </aside>
      </div>
      <section aria-labelledby="more" className="mt-20 border-t border-line pt-12">
        <h2 id="more" className="text-[26px] font-medium tracking-[-0.015em] text-ink">
          Read next
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {relatedPosts(post).map((p) => (
            <li key={p.slug}>
              <PostCard post={p} />
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
