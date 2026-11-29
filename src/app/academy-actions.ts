"use server";

import { db } from "@/db";
import { academyProgress } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ACADEMY_COURSES, findLesson } from "@/lib/academy";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

/** The lesson keys the trader has completed. Ownership-checked. */
export async function getAcademyProgress(userId: string): Promise<Set<string>> {
  const rows = await db
    .select({ lessonKey: academyProgress.lessonKey })
    .from(academyProgress)
    .where(eq(academyProgress.userId, userId));
  return new Set(rows.map((row) => row.lessonKey));
}

/** Marks a lesson as done. Ownership-checked. */
export async function completeLesson(courseKey: string, lessonKey: string) {
  const userId = await requireUser();
  const course = ACADEMY_COURSES.find((entry) => entry.key === courseKey);
  if (!course || !findLesson(course, lessonKey)) return { ok: false, error: "Lesson not found." };

  await db
    .insert(academyProgress)
    .values({ userId, courseKey, lessonKey })
    .onConflictDoNothing();

  revalidatePath("/", "layout");
  return { ok: true };
}

/** Clears the mark on a lesson. Ownership-checked. */
export async function uncompleteLesson(courseKey: string, lessonKey: string) {
  const userId = await requireUser();
  await db
    .delete(academyProgress)
    .where(
      and(
        eq(academyProgress.userId, userId),
        eq(academyProgress.courseKey, courseKey),
        eq(academyProgress.lessonKey, lessonKey),
      ),
    );
  revalidatePath("/", "layout");
  return { ok: true };
}
