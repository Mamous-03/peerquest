"use client";

import { useEffect } from "react";
import { NovaShell } from "@/components/nova/NovaShell";
import { StudyProvider } from "@/lib/study";

export function AppFrame({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.body.classList.add("is-nova");
    return () => document.body.classList.remove("is-nova");
  }, []);

  return (
    <StudyProvider>
      <NovaShell>{children}</NovaShell>
    </StudyProvider>
  );
}
