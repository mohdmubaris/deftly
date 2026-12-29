import type { Metadata } from "next";
import { Suspense } from "react";
import { Boards } from "@/components/boards/boards";
import { BoardsIntro } from "@/components/boards/intro";

export const metadata: Metadata = {
  title: "Boards: notes, photos, files and links on one free canvas",
  description: "Plan client work on a drag-and-drop board. Add notes, photos, files, links, tables and to-do lists on your phone or computer. Saved on your device and in your own Google Drive.",
  alternates: { canonical: "/boards" },
};

export default function BoardsPage() {
  return (
    <Suspense fallback={<BoardsIntro />}>
      <Boards />
    </Suspense>
  );
}
