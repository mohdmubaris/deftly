import type { Metadata } from "next";
import { LibraryView } from "@/components/library/library-view";

export const metadata: Metadata = { title: "My files", description: "Files kept in this browser only.", robots: { index: false } };

export default function LibraryPage() {
  return <LibraryView />;
}
