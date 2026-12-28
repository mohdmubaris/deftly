import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { Inline } from "@/components/tools/notes/markdown-lite";
import { inline, type ArticleBlock } from "@/lib/markdown";
import { cn } from "@/lib/utils/cn";

function render(nodes: Inline[]): ReactNode {
  return nodes.map((n, i) => {
    switch (n.t) {
      case "text":
        return <Fragment key={i}>{n.v}</Fragment>;
      case "b":
        return <strong key={i}>{render(n.c)}</strong>;
      case "i":
        return <em key={i}>{render(n.c)}</em>;
      case "code":
        return <code key={i}>{n.v}</code>;
      case "a":
        return n.href.startsWith("/") ? (
          <Link key={i} href={n.href}>
            {render(n.c)}
          </Link>
        ) : (
          <a key={i} href={n.href} target="_blank" rel="noopener noreferrer">
            {render(n.c)}
          </a>
        );
    }
  });
}

/** One line of article text (bold, links) without block structure. */
export const InlineText = ({ text }: { text: string }) => <>{render(inline(text))}</>;

export function Article({ blocks, className }: { blocks: ArticleBlock[]; className?: string }) {
  return (
    <div className={cn("article", className)}>
      {blocks.map((b, i) => {
        switch (b.t) {
          case "p":
            return <p key={i}>{render(b.c)}</p>;
          case "h":
            return b.level === 2 ? <h2 key={i} id={b.id}>{render(b.c)}</h2> : <h3 key={i} id={b.id}>{render(b.c)}</h3>;
          case "quote":
            return <blockquote key={i}>{render(b.c)}</blockquote>;
          case "list": {
            const items = b.items.map((it, j) => <li key={j}>{render(it)}</li>);
            return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
          }
          case "table":
            return (
              <div key={i} className="table-scroll" tabIndex={0} role="region" aria-label="Table">
                <table>
                  <thead>
                    <tr>{b.head.map((c, j) => <th key={j} scope="col">{render(c)}</th>)}</tr>
                  </thead>
                  <tbody>
                    {b.rows.map((r, j) => (
                      <tr key={j}>{r.map((c, k) => <td key={k}>{render(c)}</td>)}</tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
