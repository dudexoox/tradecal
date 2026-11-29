"use server";

import { db } from "@/db";
import { sanctuarySessions } from "@/db/schema";
import type { FormState } from "./actions";
import { requireUser } from "@/lib/auth";
import { findSession } from "@/lib/sanctuary";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";

function str(fd: FormData, key: string) {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Records a finished session. */
export async function logSanctuarySession(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const sessionKey = str(fd, "sessionKey");
  const session = findSession(sessionKey);
  if (!session) return { error: "Unknown session." };

  const minutesRaw = Number(str(fd, "minutes"));
  const minutes = Number.isFinite(minutesRaw) && minutesRaw > 0 ? Math.round(minutesRaw) : session.minutes;

  const moodBefore = str(fd, "moodBefore").slice(0, 30) || null;
  const moodAfter = str(fd, "moodAfter").slice(0, 30) || null;
  const note = str(fd, "note").slice(0, 1000) || null;

  await db.insert(sanctuarySessions).values({
    userId,
    sessionKey,
    minutes,
    moodBefore,
    moodAfter,
    note,
    completedAt: new Date(),
  });

  revalidatePath("/", "layout");
  return { ok: true };
}

/** The sessions the trader has completed, newest first. Ownership-checked. */
export async function getSanctuarySessions(userId: string) {
  return db
    .select()
    .from(sanctuarySessions)
    .where(eq(sanctuarySessions.userId, userId))
    .orderBy(desc(sanctuarySessions.completedAt))
    .limit(30);
}

export async function deleteSanctuarySession(id: number) {
  const userId = await requireUser();
  await db
    .delete(sanctuarySessions)
    .where(and(eq(sanctuarySessions.id, id), eq(sanctuarySessions.userId, userId)));
  revalidatePath("/", "layout");
}
