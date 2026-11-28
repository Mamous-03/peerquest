"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { AppHeader } from "@/components/AppHeader";
import { NovaShell } from "@/components/nova/NovaShell";
import { StudyProvider } from "@/lib/study";

const legacyPrefixes = ["/tonight", "/missions", "/desk", "/dream", "/mastery", "/review"];

export function AppFrame({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const legacy = legacyPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));

  useEffect(() => {
    document.body.classList.toggle("is-nova", !legacy);
    return () => document.body.classList.remove("is-nova");
  }, [legacy]);

  return (
    <StudyProvider>
      {legacy ? (
        <>
          <AppHeader />
          <main id="content">{children}</main>
          <footer className="footer">
            <div className="wrap">PeerQuest · team11 · Reply AI on Campus. This demo uses the chapter script. It does not call Bedrock.</div>
          </footer>
        </>
      ) : (
        <NovaShell>{children}</NovaShell>
      )}
    </StudyProvider>
  );
}
