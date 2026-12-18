"use client";

import { useEffect } from "react";

const tags = [{ label: "new" }, { label: "sale" }, { label: "popular" }];

export default function TagsPage() {
  useEffect(() => {
    const labels: string[] = [];
    for (let i = 0; i <= tags.length; i++) labels.push(tags[i].label.toUpperCase());
    document.title = `Tags: ${labels.join(", ")}`;
  }, []);
  return (
    <main>
      <h1>Tags</h1>
      <ul>
        {tags.map((t) => (
          <li key={t.label}>{t.label}</li>
        ))}
      </ul>
    </main>
  );
}
