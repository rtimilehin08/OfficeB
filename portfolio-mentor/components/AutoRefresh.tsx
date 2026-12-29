"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Reloads the page's numbers while it is on screen. The chat and open sections stay as they are. */
export function AutoRefresh({ seconds }: { seconds: number }) {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < seconds * 1000) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(check, 5000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [router, seconds]);
  return null;
}
