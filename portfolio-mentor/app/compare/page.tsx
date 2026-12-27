import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Compare · Portfolio Mentor" };

export default function ComparePage() {
  return <ComingSoon href="/compare" />;
}
