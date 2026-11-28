"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect } from "react";
import { DeskExperience } from "@/components/DeskExperience";
import { NeedStudent } from "@/components/NeedStudent";
import { getChapter, roomCopy } from "@/lib/content";
import { isUnlocked } from "@/lib/engine";
import { useSession } from "@/lib/session";

export default function DeskPage() {
  const params = useParams<{ slug: string }>();
  const slug = typeof params.slug === "string" ? params.slug : "";
  const room = getChapter(slug);
  const { ready, learner, state, dispatch } = useSession();
  const open = room ? isUnlocked(state, room.slug) : false;

  useEffect(() => {
    if (!ready || !learner || !room || !open) return;
    if (state.chapterSlug !== room.slug) dispatch({ type: "openChapter", slug: room.slug });
  }, [ready, learner, room, open, state.chapterSlug, dispatch]);

  if (!room) {
    return (
      <section className="narrow">
        <div className="card stack">
          <h1>This room is not on the map.</h1>
          <Link className="btn btn-primary" href="/missions">
            Back to missions
          </Link>
        </div>
      </section>
    );
  }

  return (
    <NeedStudent>
      <div className="wrap stack page-gap">
        {!ready ? <p className="wait">Lighting the desk…</p> : null}
        {ready && !open ? (
          <section className="card stack">
            <p className="kicker">Closed</p>
            <h1>{room.room_name}</h1>
            <p>{roomCopy(room.slug)?.locked}</p>
            <Link className="btn btn-primary" href="/missions">
              Back to missions
            </Link>
          </section>
        ) : null}
        {ready && open && state.chapterSlug !== room.slug ? <p className="wait">Opening the room…</p> : null}
        {ready && open && state.chapterSlug === room.slug ? <DeskExperience /> : null}
      </div>
    </NeedStudent>
  );
}
