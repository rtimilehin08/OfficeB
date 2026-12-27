import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Earnings · Portfolio Mentor" };

export default function EarningsPage() {
  return <ComingSoon href="/earnings" />;
}
