import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";
import { TodaySummaryCard } from "@/components/tools/notes/today-card";

export const metadata: Metadata = { title: "My files", description: "Files kept in this browser only.", robots: { index: false } };

export default function LibraryPage() {
  return (
    <>
      <LibraryView />
      <div className="wrap pb-4">
        <TodaySummaryCard className="max-w-xl" />
      </div>
    </>
  );
}
