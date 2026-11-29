"use client";

import { useState, useTransition } from "react";
import { markPlanReviewed, unmarkPlanReviewed } from "@/app/edge-actions";
import { Icon } from "./icons";

/**
 * The daily "Mark as reviewed" step: the plan is only useful once you have
 * been through it and said whether you stuck to it.
 */
export function EdgeReviewButton({
  strategyId,
  reviewDate,
  reviewed,
}: {
  strategyId: number;
  reviewDate: string;
  reviewed: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [done, setDone] = useState(reviewed);
  const [error, setError] = useState("");

  const toggle = () => {
    setError("");
    startTransition(async () => {
      const result = done
        ? await unmarkPlanReviewed(strategyId, reviewDate)
        : await markPlanReviewed(strategyId, reviewDate);
      if (result.ok) setDone(!done);
      else setError(result.error ?? "Could not save the review.");
    });
  };

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className={done ? "btn-ghost" : "btn-primary"}
        aria-pressed={done}
      >
        <Icon name={done ? "checkCircle" : "check"} size={15} />
        {pending ? "Saving…" : done ? "Reviewed today" : "Mark as reviewed"}
      </button>
      {error && (
        <p role="alert" className="mt-2 text-[10px] text-down">
          {error}
        </p>
      )}
    </div>
  );
}
