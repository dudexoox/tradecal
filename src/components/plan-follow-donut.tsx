"use client";

import { fmtPct } from "@/lib/format";

export type FollowCounts = {
  followed: number;
  broke: number;
  notJudged: number;
};

/**
 * The plan-follow rate as a donut: followed, broke the plan, and not judged.
 */
export function PlanFollowDonut({
  counts,
  size = 132,
}: {
  counts: FollowCounts;
  size?: number;
}) {
  const total = counts.followed + counts.broke + counts.notJudged;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const judged = counts.followed + counts.broke;

  if (total === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-full border border-dashed border-line-2 text-center text-[10px] text-dim"
        style={{ width: size, height: size }}
      >
        No reviews yet
      </div>
    );
  }

  const followedShare = (counts.followed / total) * circumference;
  const brokeShare = (counts.broke / total) * circumference;
  const notJudgedShare = (counts.notJudged / total) * circumference;

  const followedOffset = 0;
  const brokeOffset = -followedShare;
  const notJudgedOffset = -(followedShare + brokeShare);

  const rate = judged ? (counts.followed / judged) * 100 : null;

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90" role="img" aria-label="Plan follow rate">
        <circle cx="66" cy="66" r={radius} fill="none" stroke="#f1f4f8" strokeWidth="13" />
        {counts.followed > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#199b78"
            strokeWidth="13"
            strokeDasharray={`${followedShare} ${circumference - followedShare}`}
            strokeDashoffset={followedOffset}
            strokeLinecap="butt"
          />
        )}
        {counts.broke > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#e16a76"
            strokeWidth="13"
            strokeDasharray={`${brokeShare} ${circumference - brokeShare}`}
            strokeDashoffset={brokeOffset}
            strokeLinecap="butt"
          />
        )}
        {counts.notJudged > 0 && (
          <circle
            cx="66"
            cy="66"
            r={radius}
            fill="none"
            stroke="#d9e0e9"
            strokeWidth="13"
            strokeDasharray={`${notJudgedShare} ${circumference - notJudgedShare}`}
            strokeDashoffset={notJudgedOffset}
            strokeLinecap="butt"
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="num text-[22px] font-semibold leading-none tracking-[-0.8px] text-fg">
          {rate === null ? "—" : fmtPct(rate, 0)}
        </span>
        <span className="mt-1 text-[9px] uppercase tracking-[0.08em] text-dim">followed</span>
      </div>
    </div>
  );
}
