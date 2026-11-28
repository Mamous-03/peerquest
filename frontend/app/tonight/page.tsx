"use client";

import { useRouter } from "next/navigation";
import { narrative, profileCopy } from "@/lib/content";
import { useSession } from "@/lib/session";

export default function TonightPage() {
  const router = useRouter();
  const { state, dispatch, ready } = useSession();

  function choose(id: string) {
    dispatch({ type: "chooseLearner", learnerId: id });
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
      <section className="stack">
        <h2 className="section-title">Who is at the desk?</h2>
        {state.learnerId ? (
          <p className="muted">Choosing the other student clears this night and starts again.</p>
        ) : null}
        <div className="grid-2">
          {narrative.profiles.map((profile) => {
            const selected = state.learnerId === profile.learner_id;
            const stored = profileCopy(profile.learner_id);
            return (
              <article key={profile.learner_id} className={selected ? "card profile is-on stack" : "card profile stack"}>
                <p className="kicker">{profile.role}</p>
                <h2>{stored?.short ?? profile.short}</h2>
                <p>{profile.blurb}</p>
                <button type="button" className="btn btn-primary" onClick={() => choose(profile.learner_id)} disabled={!ready}>
                  {selected ? `Continue as ${profile.short}` : `Study as ${profile.short}`}
                </button>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
