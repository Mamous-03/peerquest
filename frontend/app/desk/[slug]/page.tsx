"use client";

import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

export default function DeskRedirectPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const slug = typeof params.slug === "string" ? params.slug : "";

  useEffect(() => {
    const weekId =
      slug.includes("heap")
        ? "week_6"
        : slug.includes("bst")
          ? "week_7"
          : slug.includes("probing") || slug.includes("hash")
            ? "week_8"
            : slug.includes("insertion")
              ? "week_2"
              : slug.includes("pushback")
                ? "week_3"
                : slug.startsWith("gen-")
                  ? `week_${slug}`
                  : "week_6";
    router.replace(`/week/${weekId}/mission/2`);
  }, [router, slug]);

  return (
    <div className="card">
      <p className="muted">Opening mission...</p>
    </div>
  );
}
