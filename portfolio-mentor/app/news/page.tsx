import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "News · Portfolio Mentor" };

export default function NewsPage() {
  return <ComingSoon href="/news" />;
}
