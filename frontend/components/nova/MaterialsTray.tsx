"use client";

import { samplePacks } from "@/data/learning";
import { fallbackExcerpt, useStudy } from "@/lib/study";

export function MaterialsTray() {
  const { course, chapter, courseMaterials, addMaterial, addPack, removeMaterial } = useStudy();
  const packs = samplePacks.filter((pack) => pack.courseId === course.id && !courseMaterials.some((file) => file.id === pack.id));

  async function onFiles(list: FileList | null) {
    if (!list) return;
    for (const file of Array.from(list)) {
      const textLike = file.type.startsWith("text") || /\.(txt|md|csv|json)$/i.test(file.name);
      const excerpt = textLike ? (await file.text()).slice(0, 4000) : fallbackExcerpt(file.name, chapter);
      addMaterial({
        id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2, 7)}`,
        courseId: course.id,
        name: file.name,
        excerpt: excerpt || fallbackExcerpt(file.name, chapter),
      });
    }
  }

  return (
    <section className="panel stack-gap">
      <div>
        <h2>Course materials</h2>
        <p className="muted">Upload the slides, notes, or a text export. Alex will talk about those pages with you. Files stay in this browser.</p>
      </div>
      <div className="row-actions">
        <label className="primary">
          Upload files
          <input
            type="file"
            multiple
            accept=".pdf,.ppt,.pptx,.txt,.md,.doc,.docx,.csv,.json"
            hidden
            onChange={(event) => {
              void onFiles(event.target.files);
              event.target.value = "";
            }}
          />
        </label>
        {packs.map((pack) => (
          <button key={pack.id} type="button" className="ghost" onClick={() => addPack(pack.id)}>
            Add {pack.name}
          </button>
        ))}
      </div>
      {courseMaterials.length ? (
        <ul className="file-list">
          {courseMaterials.map((file) => (
            <li key={file.id}>
              <span>{file.name}</span>
              <button type="button" className="remove" onClick={() => removeMaterial(file.id)}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Nothing uploaded for this course yet.</p>
      )}
    </section>
  );
}
