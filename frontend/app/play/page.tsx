"use client";

import { Suspense } from "react";
import { MissionArena } from "@/components/nova/MissionArena";

export default function PlayMissionPage() {
  return (
    <Suspense fallback={<div className="panel">Loading Glitch Vault arena...</div>}>
      <MissionArena />
    </Suspense>
  );
}
