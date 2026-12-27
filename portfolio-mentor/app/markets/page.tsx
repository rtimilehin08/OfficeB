import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Markets · Portfolio Mentor" };

export default function MarketsPage() {
  return <ComingSoon href="/markets" />;
}
