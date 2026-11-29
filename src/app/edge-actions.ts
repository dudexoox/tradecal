"use server";

import { db } from "@/db";
import { strategies, strategyReviews } from "@/db/schema";
import type { FormState } from "./actions";
import { requireUser } from "@/lib/auth";
import { findPreset } from "@/lib/edge-presets";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function str(fd: FormData, key: string) {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** One checkable item per line, without the bullet the user may have typed. */
function lines(value: string, max = 6000) {
  return value
    .split("\n")
    .map((line) => line.replace(/^\s*[-*]\s+/, "").trimEnd())
    .join("\n")
    .slice(0, max);
}

function validDate(raw: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [year, month, day] = raw.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

/* -------------------------------- create ---------------------------------- */

/** Starts a plan from one of the bundled presets. */
export async function createPlanFromPreset(presetKey: string) {
  const userId = await requireUser();
  const preset = findPreset(presetKey);
  if (!preset) return;

  const [row] = await db
    .insert(strategies)
    .values({
      userId,
      name: preset.name,
      market: preset.market,
      timeframe: preset.timeframe,
      session: preset.session,
      direction: preset.direction,
      status: preset.status,
      risk: preset.risk,
      description: preset.description,
      howItWorks: preset.howItWorks,
      chartingProcess: preset.chartingProcess,
      entryWhere: preset.entryWhere,
      entryWhy: preset.entryWhy,
      entryCriteria: preset.entryCriteria,
      avoidCriteria: preset.avoidCriteria,
      skipReasons: preset.skipReasons,
      invalidation: preset.invalidation,
      target: preset.target,
      managementRules: preset.managementRules,
      exitCriteria: preset.exitCriteria,
      tradingNotes: preset.tradingNotes,
      presetKey: preset.key,
    })
    .returning({ id: strategies.id });

  revalidatePath("/", "layout");
  redirect(`/edge/${row.id}`);
}

/** Starts an empty plan. */
export async function createBlankPlan() {
  const userId = await requireUser();
  const [row] = await db
    .insert(strategies)
    .values({
      userId,
      name: "New trade plan",
      market: "FX",
      direction: "both",
      status: "testing",
      entryCriteria: "",
      avoidCriteria: "",
    })
    .returning({ id: strategies.id });

  revalidatePath("/", "layout");
  redirect(`/edge/${row.id}`);
}

/* --------------------------------- update --------------------------------- */

/** Saves the plan's own fields. The playbook form keeps the descriptive ones. */
export async function savePlan(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const id = Number(str(fd, "id"));
  if (!Number.isFinite(id) || id <= 0) return { error: "Plan not found." };

  const [owned] = await db
    .select({ id: strategies.id })
    .from(strategies)
    .where(and(eq(strategies.id, id), eq(strategies.userId, userId)))
    .limit(1);
  if (!owned) return { error: "Plan not found." };

  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 80);
  if (!name) return { error: "Give the plan a name." };

  await db
    .update(strategies)
    .set({
      name,
      timeframe: str(fd, "timeframe").slice(0, 20) || null,
      session: str(fd, "session").slice(0, 40) || null,
      risk: str(fd, "risk").slice(0, 120) || null,
      chartingProcess: lines(str(fd, "chartingProcess")),
      entryCriteria: lines(str(fd, "entryCriteria")),
      managementRules: lines(str(fd, "managementRules")),
      exitCriteria: lines(str(fd, "exitCriteria")),
      tradingNotes: lines(str(fd, "tradingNotes")),
      updatedAt: new Date(),
    })
    .where(and(eq(strategies.id, id), eq(strategies.userId, userId)));

  revalidatePath("/", "layout");
  redirect(`/edge/${id}?saved=1`);
}

/* --------------------------------- review --------------------------------- */

/** Marks a plan as reviewed for a trading day. */
export async function markPlanReviewed(strategyId: number, reviewDate: string) {
  const userId = await requireUser();
  if (!validDate(reviewDate)) return { ok: false, error: "Pick a valid date." };

  const [owned] = await db
    .select({ id: strategies.id })
    .from(strategies)
    .where(and(eq(strategies.id, strategyId), eq(strategies.userId, userId)))
    .limit(1);
  if (!owned) return { ok: false, error: "Plan not found." };

  await db
    .insert(strategyReviews)
    .values({ userId, strategyId, reviewDate })
    .onConflictDoNothing();

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Removes the review mark for a trading day. */
export async function unmarkPlanReviewed(strategyId: number, reviewDate: string) {
  const userId = await requireUser();
  if (!validDate(reviewDate)) return { ok: false, error: "Pick a valid date." };

  await db
    .delete(strategyReviews)
    .where(
      and(
        eq(strategyReviews.strategyId, strategyId),
        eq(strategyReviews.reviewDate, reviewDate),
        eq(strategyReviews.userId, userId),
      ),
    );

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Deletes a plan. The trades taken with it are kept, but unlinked. */
export async function deletePlan(id: number) {
  const userId = await requireUser();
  await db.delete(strategies).where(and(eq(strategies.id, id), eq(strategies.userId, userId)));
  revalidatePath("/", "layout");
  redirect("/edge");
}
