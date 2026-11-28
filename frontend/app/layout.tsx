import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible, Fraunces, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppFrame } from "@/components/AppFrame";
import { PeerQuestProvider } from "@/lib/peerquest";
import { SessionProvider } from "@/lib/session";
import "./globals.css";
import "./nova.css";

const display = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  display: "swap",
});

const sans = Atkinson_Hyperlegible({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-sans",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "600"],
  variable: "--font-mono",
  display: "swap",
});

const nova = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-nova",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PeerQuest · Escape the Glitch Vault",
  description: "TUM IN0007 algorithms adventure with deterministic Python verification, AI peer Alex, and Dreamer memory consolidation.",
};

export const viewport: Viewport = {
  themeColor: "#07060f",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable} ${nova.variable}`}>
      <body className="is-nova">
        <a className="skip" href="#content">
          Skip to content
        </a>
        <SessionProvider>
          <PeerQuestProvider>
            <AppFrame>{children}</AppFrame>
          </PeerQuestProvider>
        </SessionProvider>
      </body>
    </html>
  );
}
