"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { track } from "@/lib/track";

/** 화면이 바뀔 때마다 체류시간을 새로 재요 (lib/track.ts) */
export default function VisitCounter() {
  const path = usePathname() ?? "/";
  useEffect(() => { track.screen(path); track.start(); }, [path]);
  return null;
}
