"use server";

import { db } from "@/db";
import { notebookFolders, notebookNotes, notebookTemplates } from "@/db/schema";
import type { FormState } from "./actions";
import { requireUser } from "@/lib/auth";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

function str(fd: FormData, key: string) {
  const value = fd.get(key);
  return typeof value === "string" ? value.trim() : "";
}

/** The colours a folder can carry. */
const FOLDER_COLORS = ["#0781fe", "#199b78", "#e16a76", "#e0a72b", "#7a5af5", "#2699b9"];

/* --------------------------------- folders --------------------------------- */

/** Creates a folder. */
export async function createNotebookFolder(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 60);
  if (!name) return { error: "Give the folder a name." };

  const colorRaw = str(fd, "color");
  const color = FOLDER_COLORS.includes(colorRaw) ? colorRaw : FOLDER_COLORS[0];

  const [existing] = await db
    .select({ id: notebookFolders.id })
    .from(notebookFolders)
    .where(and(eq(notebookFolders.userId, userId), sql`lower(${notebookFolders.name}) = lower(${name})`))
    .limit(1);
  if (existing) return { error: "You already have a folder with that name." };

  const [row] = await db
    .select({ max: sql<number>`coalesce(max(${notebookFolders.sortOrder}), -1)::int` })
    .from(notebookFolders)
    .where(eq(notebookFolders.userId, userId));

  await db.insert(notebookFolders).values({
    userId,
    name,
    color,
    sortOrder: (row?.max ?? -1) + 1,
  });

  revalidatePath("/journal", "layout");
  return { ok: true };
}

/** Renames a folder. */
export async function renameNotebookFolder(folderId: number, name: string) {
  const userId = await requireUser();
  const clean = name.replace(/\s+/g, " ").slice(0, 60);
  if (!clean) return;

  await db
    .update(notebookFolders)
    .set({ name: clean })
    .where(and(eq(notebookFolders.id, folderId), eq(notebookFolders.userId, userId)));

  revalidatePath("/journal", "layout");
}

/** Deletes a folder. The notes inside it are kept, but unfiled. */
export async function deleteNotebookFolder(folderId: number) {
  const userId = await requireUser();
  await db
    .delete(notebookFolders)
    .where(and(eq(notebookFolders.id, folderId), eq(notebookFolders.userId, userId)));
  revalidatePath("/journal", "layout");
}

/* ---------------------------------- notes ---------------------------------- */

/** Creates a note. */
export async function createNotebookNote(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const title = str(fd, "title").slice(0, 160) || "Untitled note";
  const content = str(fd, "content").slice(0, 50_000);

  const folderRaw = Number(str(fd, "folderId"));
  const folderId = Number.isFinite(folderRaw) && folderRaw > 0 ? Math.round(folderRaw) : null;
  if (folderId !== null) {
    const [owned] = await db
      .select({ id: notebookFolders.id })
      .from(notebookFolders)
      .where(and(eq(notebookFolders.id, folderId), eq(notebookFolders.userId, userId)))
      .limit(1);
    if (!owned) return { error: "Folder not found." };
  }

  const [row] = await db
    .insert(notebookNotes)
    .values({ userId, folderId, title, content })
    .returning({ id: notebookNotes.id });

  revalidatePath("/journal", "layout");
  redirect(`/journal?view=notes&note=${row.id}`);
}

/** Saves a note. */
export async function updateNotebookNote(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const id = Number(str(fd, "id"));
  if (!Number.isFinite(id) || id <= 0) return { error: "Note not found." };

  const [owned] = await db
    .select({ id: notebookNotes.id })
    .from(notebookNotes)
    .where(and(eq(notebookNotes.id, id), eq(notebookNotes.userId, userId)))
    .limit(1);
  if (!owned) return { error: "Note not found." };

  const folderRaw = Number(str(fd, "folderId"));
  const folderId = Number.isFinite(folderRaw) && folderRaw > 0 ? Math.round(folderRaw) : null;
  if (folderId !== null) {
    const [folder] = await db
      .select({ id: notebookFolders.id })
      .from(notebookFolders)
      .where(and(eq(notebookFolders.id, folderId), eq(notebookFolders.userId, userId)))
      .limit(1);
    if (!folder) return { error: "Folder not found." };
  }

  await db
    .update(notebookNotes)
    .set({
      title: str(fd, "title").slice(0, 160) || "Untitled note",
      content: str(fd, "content").slice(0, 50_000),
      folderId,
      pinned: fd.get("pinned") === "on",
      updatedAt: new Date(),
    })
    .where(and(eq(notebookNotes.id, id), eq(notebookNotes.userId, userId)));

  revalidatePath("/journal", "layout");
  return { ok: true };
}

/** Deletes a note. */
export async function deleteNotebookNote(id: number) {
  const userId = await requireUser();
  await db.delete(notebookNotes).where(and(eq(notebookNotes.id, id), eq(notebookNotes.userId, userId)));
  revalidatePath("/journal", "layout");
  redirect("/journal?view=notes");
}

/** Pins or unpins a note. */
export async function toggleNotebookPin(id: number) {
  const userId = await requireUser();
  const [row] = await db
    .select({ pinned: notebookNotes.pinned })
    .from(notebookNotes)
    .where(and(eq(notebookNotes.id, id), eq(notebookNotes.userId, userId)))
    .limit(1);
  if (!row) return;

  await db
    .update(notebookNotes)
    .set({ pinned: !row.pinned, updatedAt: new Date() })
    .where(and(eq(notebookNotes.id, id), eq(notebookNotes.userId, userId)));

  revalidatePath("/journal", "layout");
}

/* -------------------------------- templates -------------------------------- */

/** Saves the current note as a reusable template. */
export async function createNotebookTemplate(_prev: FormState, fd: FormData): Promise<FormState> {
  const userId = await requireUser();
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 60);
  if (!name) return { error: "Give the template a name." };

  const content = str(fd, "content").slice(0, 50_000);

  const [existing] = await db
    .select({ id: notebookTemplates.id })
    .from(notebookTemplates)
    .where(and(eq(notebookTemplates.userId, userId), sql`lower(${notebookTemplates.name}) = lower(${name})`))
    .limit(1);
  if (existing) return { error: "You already have a template with that name." };

  await db.insert(notebookTemplates).values({ userId, name, content });

  revalidatePath("/journal", "layout");
  return { ok: true };
}

/** Deletes a template. */
export async function deleteNotebookTemplate(id: number) {
  const userId = await requireUser();
  await db
    .delete(notebookTemplates)
    .where(and(eq(notebookTemplates.id, id), eq(notebookTemplates.userId, userId)));
  revalidatePath("/journal", "layout");
}
