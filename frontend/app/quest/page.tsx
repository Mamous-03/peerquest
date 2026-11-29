"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { usePeerQuest } from "@/lib/peerquest";
import { canEnterMission, missionDestination, missionStory, questOpening } from "@/lib/quest-story";

function QuestStory() {
  const searchParams = useSearchParams();
  const { roadmap, loading, backendOnline } = usePeerQuest();
  const requestedWeek = Number(searchParams.get("week"));
  const quests = roadmap?.weeks.filter((week) => week.missions.length > 0) ?? [];
  const weeks = quests.filter((week) => !week.locked);
  const current = weeks.find((week) => week.status === "unlocked") ?? weeks.at(-1);
  const week = quests.find((quest) => quest.week_number === requestedWeek) ?? current;

  if (loading && !roadmap) return <p className="panel">Loading your story…</p>;

  if (!roadmap && !backendOnline) {
    return (
      <div className="panel stack-gap">
        <h1>Couldn’t load your quests</h1>
        <p className="muted">Use Reconnect above to try again.</p>
      </div>
    );
  }

  if (!week) {
    return (
      <div className="panel stack-gap">
        <h1>No quests available yet</h1>
        <Link className="primary" href="/">Back to My Quest</Link>
      </div>
    );
  }

  if (week.locked) {
    return (
      <div className="panel stack-gap">
        <h1>This quest is still locked</h1>
        <p className="muted">Clear the previous quest’s final door to continue.</p>
        <Link className="primary" href={current ? `/quest?week=${current.week_number}` : "/"}>
          Return to your current quest
        </Link>
      </div>
    );
  }

  const finishedDoor = week.missions.find((mission) =>
    mission.mission_number === Number(searchParams.get("after")) && mission.status === "completed",
  );
  if (finishedDoor) {
    const story = missionStory(week, finishedDoor);
    return (
      <section className="quest-scene" data-mission={finishedDoor.mission_type} aria-labelledby="quest-scene-title">
        <div className="quest-scene-copy">
          <p className="quest-kicker">After Door {finishedDoor.mission_number}</p>
          <h1 id="quest-scene-title">{story.title}</h1>
          <p>{finishedDoor.practice?.outcome === "walkthrough" ? story.assisted : story.cleared}</p>
          <div className="exam-recall">
            <h2>Exam review</h2>
            <p>{story.recall.question}</p>
            <details>
              <summary>Reveal the answer</summary>
              <p>{story.recall.answer}</p>
            </details>
          </div>
          <div className="row">
            <Link className="primary" href={`/quest?week=${week.week_number}`}>Follow the trail →</Link>
            <Link className="chip-btn" href={missionDestination(week, finishedDoor)}>
              {finishedDoor.practice?.outcome ? "See worked solution" : "Revisit this door"}
            </Link>
          </div>
        </div>
        <div className="quest-scene-art" aria-hidden="true" />
      </section>
    );
  }

  const next = week.missions.find((mission) => mission.status === "unlocked" && canEnterMission(week, mission));
  const completed = week.missions.filter((mission) => mission.status === "completed");
  const story = next ? missionStory(week, next) : null;
  const finale = completed.find((mission) => mission.mission_type === "dreamer_boss");
  const allCleared = completed.length === week.missions.length;
  const nextQuest = weeks.find((quest) => quest.week_number > week.week_number);

  return (
    <div className="missions-hud">
      <header className="missions-topbar">
        <div>
          <Link className="quest-breadcrumb" href="/">My Quest</Link>
          <h1 className="journey-title">{week.title.replace(/^Week \d+:\s*/, "")}</h1>
        </div>
        {weeks.length > 1 ? (
          <nav className="week-tabs" aria-label="Choose a quest">
            {weeks.map((item) => (
              <Link
                key={item.week_number}
                href={`/quest?week=${item.week_number}`}
                className={item === week ? "week-tab is-active" : "week-tab"}
                aria-current={item === week ? "page" : undefined}
              >
                Week {item.week_number}
              </Link>
            ))}
          </nav>
        ) : null}
      </header>

      <section className="quest-scene" data-mission={next?.mission_type ?? "dreamer_boss"} aria-labelledby="quest-scene-title">
        <div className="quest-scene-copy">
          {next && story ? (
            <>
              <p className="quest-kicker">Door {next.mission_number} of {week.missions.length}</p>
              <h2 id="quest-scene-title">{story.title}</h2>
              {week.week_number !== 1 && !completed.length ? <p className="quest-scene-recap">{questOpening(week)}</p> : null}
              <p>{story.scene}</p>
              <p className="quest-scene-recap">{story.application}</p>
              {story.task ? <p className="quest-scene-task">{story.task}</p> : null}
              <Link className="primary" href={missionDestination(week, next)}>
                {completed.length === 0 && next.mission_number === 1 ? "Enter the first door" : `Enter Door ${next.mission_number}`}
                <span aria-hidden="true"> →</span>
              </Link>
            </>
          ) : (
            <>
              <h2 id="quest-scene-title">{allCleared ? "The vault is open" : "The next door is still sealed"}</h2>
              <p>{allCleared && finale ? missionStory(week, finale).cleared || "You cleared every door in this quest." : "Open a completed door below to revisit what you learned."}</p>
              {allCleared && nextQuest ? (
                <Link className="primary" href={`/quest?week=${nextQuest.week_number}`}>Begin the next quest →</Link>
              ) : (
                <Link className="primary" href="/">Return to My Quest</Link>
              )}
            </>
          )}
        </div>
        <div className="quest-scene-art" aria-hidden="true" />
      </section>

      <div className="quest-story-progress">
        <span>{completed.length} of {week.missions.length} doors cleared</span>
        <progress aria-label="Doors cleared" value={completed.length} max={week.missions.length} />
      </div>

      {completed.length > 0 ? (
        <details className="panel quest-journal">
          <summary>Review completed doors</summary>
          <ul>
            {completed.map((mission) => (
              <li key={mission.mission_id}>
                <Link href={`/quest?week=${week.week_number}&after=${mission.mission_number}`}>
                  Door {mission.mission_number} · {missionStory(week, mission).title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

    </div>
  );
}

export default function QuestPage() {
  return (
    <Suspense fallback={<p className="panel">Loading your story…</p>}>
      <QuestStory />
    </Suspense>
  );
}
