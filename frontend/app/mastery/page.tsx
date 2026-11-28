"use client";

import { MasteryBoard } from "@/components/MasteryBoard";
import { NeedStudent } from "@/components/NeedStudent";

export default function MasteryPage() {
  return (
    <NeedStudent>
      <div className="wrap stack page-gap">
        <div className="stack">
          <p className="kicker">Monitor</p>
          <h1 className="display">Learning parameters</h1>
          <p className="lede">
            Each student starts in a different place. The monitor only moves a parameter when the proof bench or the pushback step earns it.
          </p>
        </div>
        <MasteryBoard />
      </div>
    </NeedStudent>
  );
}
