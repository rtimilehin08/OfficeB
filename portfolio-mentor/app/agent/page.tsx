import type { Metadata } from "next";
import { ComingSoon } from "@/components/ComingSoon";

export const metadata: Metadata = { title: "Agent · Portfolio Mentor" };

export default function AgentPage() {
  return <ComingSoon href="/agent" />;
}
