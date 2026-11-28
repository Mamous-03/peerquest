"use client";

import { useParams } from "next/navigation";
import { LiveBossDesk } from "@/components/nova/LiveBossDesk";

export default function DeskPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "chapter_1_binary_search";
  return <LiveBossDesk chapterSlug={slug} />;
}
