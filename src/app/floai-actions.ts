"use server";

import { db } from "@/db";
import { floaiConversations, floaiInsights, floaiMessages } from "@/db/schema";
import type { FormState } from "./actions";
import { requireUser } from "@/lib/auth";
import { and, desc, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function str(fd: FormData, key: string) {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** Starts a new conversation. */
export async function createFloaiConversation() {
  const userId = await requireUser();
  const [row] = await db
    .insert(floaiConversations)
    .values({ userId, title: "New conversation" })
    .returning({ id: floaiConversations.id });

  revalidatePath("/floai", "layout");
  redirect(`/floai?conversation=${row.id}`);
}

/** Renames a conversation. */
export async function renameFloaiConversation(conversationId: number, title: string) {
  const userId = await requireUser();
  const clean = title.replace(/\s+/g, " ").slice(0, 80);
  if (!clean) return;

  await db
    .update(floaiConversations)
    .set({ title: clean, updatedAt: new Date() })
    .where(
      and(eq(floaiConversations.id, conversationId), eq(floaiConversations.userId, userId)),
    );

  revalidatePath("/floai", "layout");
}

/** Deletes a conversation and every message inside it. */
export async function deleteFloaiConversation(conversationId: number) {
  const userId = await requireUser();

  await db
    .delete(floaiMessages)
    .where(
      and(
        eq(floaiMessages.conversationId, conversationId),
        eq(floaiMessages.userId, userId),
      ),
    );
  await db
    .delete(floaiConversations)
    .where(
      and(eq(floaiConversations.id, conversationId), eq(floaiConversations.userId, userId)),
    );

  revalidatePath("/floai", "layout");
  redirect("/floai");
}

/** Saves a piece of coaching so it stays on the page. */
export async function saveFloaiInsight(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const title = str(fd, "title").slice(0, 160);
  const body = str(fd, "body").slice(0, 2000);
  if (!title || !body) return { error: "An insight needs a title and a body." };

  const severityRaw = str(fd, "severity");
  const severity = severityRaw === "good" ? "good" : severityRaw === "fix" ? "fix" : "watch";

  await db.insert(floaiInsights).values({
    userId,
    accountId: Number(str(fd, "accountId")) || null,
    kind: str(fd, "kind").slice(0, 40) || "insight",
    title,
    body,
    severity,
  });

  revalidatePath("/floai", "layout");
  return { ok: true };
}

/** Removes a saved insight. */
export async function deleteFloaiInsight(id: number) {
  const userId = await requireUser();
  await db.delete(floaiInsights).where(and(eq(floaiInsights.id, id), eq(floaiInsights.userId, userId)));
  revalidatePath("/floai", "layout");
}

/** The most recent conversation, so the page can open on the right one. */
export async function getLatestFloaiConversationId(): Promise<number | null> {
  const userId = await requireUser();
  const [row] = await db
    .select({ id: floaiConversations.id })
    .from(floaiConversations)
    .where(eq(floaiConversations.userId, userId))
    .orderBy(desc(floaiConversations.updatedAt))
    .limit(1);
  return row?.id ?? null;
}
