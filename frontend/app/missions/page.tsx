"use client";

import { MissionMap } from "@/components/MissionMap";
import { useSession } from "@/lib/session";

export default function MissionsPage() {
  const { ready } = useSession();
  return (
    <div className="wrap stack page-gap">
      <div className="stack">
        <p className="kicker">Adventure</p>
        <h1 className="display">Three rooms. One flawed classmate.</h1>
        <p className="lede">
          Teaching Alex is the game. The vault is open. The other rooms wait for the dream cycle, and they open on different paths.
        </p>
      </div>
      {ready ? <MissionMap /> : <p className="wait">Lighting the desk…</p>}
    </div>
  );
}
