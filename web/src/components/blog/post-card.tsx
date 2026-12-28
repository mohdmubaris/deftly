import Link from "next/link";
import { readingMinutes } from "@/content/blog";
import { BLOG_CATEGORIES, type BlogPost } from "@/content/blog/types";
import { PostCover } from "./post-cover";

export const postDate = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function PostCard({ post }: { post: BlogPost }) {
  return (
    <Link href={`/blog/${post.slug}`} className="card group flex h-full flex-col overflow-hidden transition-colors hover:border-line-strong">
      <PostCover post={post} />
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-pretty text-[17px] font-medium leading-6 text-ink">{post.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-ink-2">{post.description}</p>
        <p className="mt-auto pt-4 text-[13px] text-ink-3">
          {BLOG_CATEGORIES[post.category].label} · {readingMinutes(post)} min read
        </p>
      </div>
    </Link>
  );
}
