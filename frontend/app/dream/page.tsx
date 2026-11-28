"use client";

import { DreamPanel } from "@/components/DreamPanel";
import { NeedStudent } from "@/components/NeedStudent";

export default function DreamPage() {
  return (
    <NeedStudent>
      <div className="wrap stack page-gap">
        <div className="stack">
          <p className="kicker">Memory</p>
          <h1 className="display">Keep what mattered. Drop the rest.</h1>
          <p className="lede">
            The dream cycle is the pause between rooms. It will not open a gate until you have answered Alex.
          </p>
        </div>
        <DreamPanel />
      </div>
    </NeedStudent>
  );
}
