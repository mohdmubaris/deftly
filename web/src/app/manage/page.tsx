import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/admin-app";

export const metadata: Metadata = { title: "Manage", robots: { index: false, follow: false, nocache: true } };

export default function ManagePage() {
  return <AdminApp />;
}
