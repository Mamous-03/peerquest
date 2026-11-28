import type { ChapterIcon } from "@/data/learning";

type Props = { name?: string; size?: number };

export function Icon({ name = "spark", size = 18 }: Props) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, "aria-hidden": true as const };
  if (name === "home") return <svg {...common}><path d="M4 10.5 12 4l8 6.5V20H4z" /><path d="M9 20v-6h6v6" /></svg>;
  if (name === "peer") return <svg {...common}><path d="M12 3l1.6 4.2L18 9l-4.4 1.8L12 15l-1.6-4.2L6 9l4.4-1.8z" /></svg>;
  if (name === "challenge") return <svg {...common}><path d="M8 4h8v3a4 4 0 0 1-8 0z" /><path d="M8 6H6a3 3 0 0 0 3 3M16 6h2a3 3 0 0 1-3 3M12 13v3M9 20h6" /></svg>;
  if (name === "progress") return <svg {...common}><path d="M5 19V10M12 19V5M19 19v-7" /></svg>;
  if (name === "trophy") return <svg {...common}><path d="M8 4h8v3a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 3M16 6h3a3 3 0 0 1-3 3M10 20h4M12 13v7" /></svg>;
  if (name === "bell") return <svg {...common}><path d="M6 16V10a6 6 0 1 1 12 0v6l1.5 2h-15zM10 19a2 2 0 0 0 4 0" /></svg>;
  if (name === "user") return <svg {...common}><circle cx="12" cy="8" r="3" /><path d="M5 19c1.4-3 3.8-4.5 7-4.5S17.6 16 19 19" /></svg>;
  if (name === "flame") return <svg {...common} stroke="#ffb020"><path d="M12 3s4 4 4 8a4 4 0 1 1-8 0c0-1.5.8-2.8 1.4-3.6C8.5 10 10 11 10 13a2 2 0 0 0 4 0c0-3-2-6-2-10z" /></svg>;
  if (name === "bolt") return <svg {...common}><path d="M13 2 5 14h7l-1 8 8-12h-7z" /></svg>;
  if (name === "lock") return <svg {...common}><rect x="6" y="11" width="12" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
  if (name === "stacks") return <svg {...common}><path d="M12 4 4 8l8 4 8-4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4" /></svg>;
  if (name === "nodes") return <svg {...common}><circle cx="6" cy="12" r="2" /><circle cx="18" cy="7" r="2" /><circle cx="18" cy="17" r="2" /><path d="M8 12h8M8 12l8-4M8 12l8 4" /></svg>;
  if (name === "table") return <svg {...common}><ellipse cx="12" cy="7" rx="7" ry="3" /><path d="M5 7v10c0 1.7 3.1 3 7 3s7-1.3 7-3V7" /></svg>;
  if (name === "sort") return <svg {...common}><path d="M8 6v12M8 18l-3-3M8 18l3-3M16 18V6M16 6l-3 3M16 6l3 3" /></svg>;
  if (name === "search") return <svg {...common}><circle cx="11" cy="11" r="6" /><path d="m16 16 4 4" /></svg>;
  if (name === "complexity") return <svg {...common}><path d="M5 17c4-10 10-10 14 0" /><path d="M8 8h.01M12 5h.01" /></svg>;
  if (name === "loop") return <svg {...common}><path d="M7 8a5 5 0 0 1 8-2l2 2M17 16a5 5 0 0 1-8 2l-2-2" /><path d="M17 4v4h-4M7 20v-4h4" /></svg>;
  if (name === "hash") return <svg {...common}><path d="M9 4 7 20M17 4l-2 16M5 9h15M4 15h15" /></svg>;
  if (name === "graph") return <svg {...common}><circle cx="6" cy="16" r="2" /><circle cx="12" cy="6" r="2" /><circle cx="18" cy="16" r="2" /><path d="m7.5 14.5 3.2-6.8M14.2 7.6 16.6 14" /></svg>;
  if (name === "choice") return <svg {...common}><path d="M12 4v8M12 12l-5 6M12 12l5 6" /></svg>;
  if (name === "flag") return <svg {...common}><path d="M6 20V4M6 5h11l-2 4 2 4H6" /></svg>;
  if (name === "target") return <svg {...common}><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>;
  if (name === "chat") return <svg {...common}><path d="M6 16.5 4 20l4.2-1.6A8 8 0 1 0 6 16.5z" /><path d="M9 11h.01M12 11h.01M15 11h.01" /></svg>;
  if (name === "gamepad") return <svg {...common}><rect x="3" y="8" width="18" height="10" rx="5" /><path d="M8 13H6M7 12v2M16 12h.01M18 14h.01" /></svg>;
  return <svg {...common}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></svg>;
}

export function ChapterGlyph({ icon }: { icon: ChapterIcon }) {
  return (
    <span className="chapter-icon">
      <Icon name={icon} />
    </span>
  );
}
