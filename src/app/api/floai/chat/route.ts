import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { floaiConversations, floaiMessages } from "@/db/schema";
import { getUser } from "@/lib/auth";
import { coachReply } from "@/lib/floai";
import { buildFloaiContext } from "@/lib/floai-context";

export const dynamic = "force-dynamic";

/** How many messages of history go to the model provider. */
const HISTORY_LIMIT = 12;

type ChatBody = {
  conversationId?: number;
  message?: string;
};

export async function POST(request: Request) {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });

  let body: ChatBody;
  try {
    body = (await request.json()) as ChatBody;
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim().slice(0, 2000) : "";
  if (!message) return Response.json({ error: "Write something first." }, { status: 400 });

  const built = await buildFloaiContext();
  if (!built) {
    return Response.json(
      { error: "Add an account first — FloAI reads your own trades and guardrails." },
      { status: 400 },
    );
  }

  /* ------------------------------ the conversation ----------------------------- */
  let conversationId = typeof body.conversationId === "number" ? body.conversationId : null;

  if (conversationId !== null) {
    const [owned] = await db
      .select({ id: floaiConversations.id })
      .from(floaiConversations)
      .where(
        and(eq(floaiConversations.id, conversationId), eq(floaiConversations.userId, user.id)),
      )
      .limit(1);
    if (!owned) conversationId = null;
  }

  if (conversationId === null) {
    const [created] = await db
      .insert(floaiConversations)
      .values({ userId: user.id, title: message.slice(0, 60) })
      .returning({ id: floaiConversations.id });
    conversationId = created.id;
  }

  /* --------------------------------- the history ------------------------------- */
  const history = await db
    .select({
      role: floaiMessages.role,
      content: floaiMessages.content,
    })
    .from(floaiMessages)
    .where(
      and(
        eq(floaiMessages.conversationId, conversationId),
        eq(floaiMessages.userId, user.id),
      ),
    )
    .orderBy(desc(floaiMessages.id))
    .limit(HISTORY_LIMIT);

  const previous = history
    .slice()
    .reverse()
    .map((row) => ({ role: row.role, content: row.content }));

  await db.insert(floaiMessages).values({
    userId: user.id,
    conversationId,
    role: "user",
    content: message,
  });

  const { reply, source } = await coachReply(message, previous, built.context);

  await db.insert(floaiMessages).values({
    userId: user.id,
    conversationId,
    role: "assistant",
    content: reply,
  });

  await db
    .update(floaiConversations)
    .set({ updatedAt: new Date() })
    .where(
      and(eq(floaiConversations.id, conversationId), eq(floaiConversations.userId, user.id)),
    );

  return Response.json({
    conversationId,
    reply,
    source,
    role: "assistant" as const,
    createdAt: new Date().toISOString(),
  });
}
