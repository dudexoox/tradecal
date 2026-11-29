"use client";

import { useState, useTransition } from "react";
import { completeLesson, uncompleteLesson } from "@/app/academy-actions";
import { Icon } from "./icons";

/** Marks a lesson as done — and unmarks it again with one click. */
export function AcademyLessonToggle({
  courseKey,
  lessonKey,
  done,
  label,
}: {
  courseKey: string;
  lessonKey: string;
  done: boolean;
  /** When given, a labelled button is rendered instead of the small icon. */
  label?: string;
}) {
  const [pending, startTransition] = useTransition();
  const [complete, setComplete] = useState(done);

  const toggle = () => {
    startTransition(async () => {
      const result = complete
        ? await uncompleteLesson(courseKey, lessonKey)
        : await completeLesson(courseKey, lessonKey);
      if (result.ok) setComplete(!complete);
    });
  };

  if (label) {
    return (
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        aria-pressed={complete}
        className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium transition-colors ${
          complete
            ? "border-up/25 bg-up/8 text-up"
            : "border-line-2 bg-white text-muted hover:border-brand/30 hover:text-brand"
        }`}
      >
        <Icon name={complete ? "checkCircle" : "check"} size={14} />
        {complete ? "Marked as done" : label}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={complete}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
        complete
          ? "border-up/25 bg-up/8 text-up"
          : "border-line-2 bg-white text-dim hover:border-brand/30 hover:text-brand"
      }`}
      title={complete ? "Mark as not done" : "Mark as done"}
    >
      <Icon name="check" size={14} />
    </button>
  );
}
