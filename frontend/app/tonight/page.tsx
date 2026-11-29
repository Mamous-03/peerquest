"use client";

import { useRouter } from "next/navigation";
import { narrative } from "@/lib/content";
import { useSession } from "@/lib/session";

export default function TonightPage() {
  const router = useRouter();
  const { state, dispatch, ready } = useSession();

  function start() {
    dispatch({ type: "chooseLearner", learnerId: "student_a" });
    router.push("/missions");
  }

  return (
    <div className="wrap stack page-gap">
      <section className="narrow stack">
        <p className="kicker">{narrative.scenario.kicker}</p>
        <h1 className="display">{narrative.scenario.title}</h1>
        <p className="lede">{narrative.scenario.body}</p>
        <details className="example">
          <summary>Example night, if you want the pitch version</summary>
          <p>{narrative.exampleNight}</p>
        </details>
      </section>
      <div>
        <button type="button" className="btn btn-primary" onClick={start} disabled={!ready}>
          {state.learnerId === "student_a" ? "Continue the story" : "Start the story"}
        </button>
      </div>
    </div>
  );
}
