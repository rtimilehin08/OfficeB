import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Reports · Portfolio Mentor" };

export default function ReportsPage() {
  return <ComingSoon href="/reports" />;
}
