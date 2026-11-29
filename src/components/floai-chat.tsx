"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createFloaiConversation, deleteFloaiConversation } from "@/app/floai-actions";
import { Icon } from "./icons";

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
};

export type ChatConversation = {
  id: number;
  title: string;
};

const SUGGESTIONS = [
  "How is my account actually doing?",
  "What is my biggest weakness?",
  "Am I risking too much per trade?",
  "Which setup should I stop trading?",
  "How consistent am I?",
];

/**
 * The FloAI chat. Messages are posted to the server, which reads the trader's
 * own journal and answers — with a model when one is configured, and with the
 * built-in analyst otherwise.
 */
export function FloaiChat({
  conversations,
  activeId,
  initialMessages,
  providerLabel,
  edgeScore,
}: {
  conversations: ChatConversation[];
  activeId: number | null;
  initialMessages: ChatMessage[];
  providerLabel: string;
  edgeScore: number;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, sending]);

  const send = async (question: string) => {
    const text = question.trim();
    if (!text || sending) return;

    setError("");
    setDraft("");
    setSending(true);
    setMessages((current) => [
      ...current,
      { id: `pending-${current.length}`, role: "user", content: text },
    ]);

    try {
      const response = await fetch("/api/floai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversationId: activeId, message: text }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload?.error ?? "FloAI could not answer that.");
        setMessages((current) => current.filter((m) => m.id !== `pending-${current.length - 1}`));
        return;
      }
      setMessages((current) => [
        ...current.filter((m) => !m.id.startsWith("pending-")),
        {
          id: `reply-${current.length}-${Date.now()}`,
          role: "assistant",
          content: String(payload.reply ?? ""),
        },
      ]);
    } catch {
      setError("FloAI could not be reached. Check your connection and try again.");
      setMessages((current) => current.filter((m) => !m.id.startsWith("pending-")));
    } finally {
      setSending(false);
    }
  };

  const active = conversations.find((c) => c.id === activeId) ?? null;

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[240px_minmax(0,1fr)]">
      {/* ------------------------------- conversations ------------------------------ */}
      <aside className="card overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <form action={createFloaiConversation}>
            <button type="submit" className="btn-primary w-full">
              <Icon name="plus" size={14} />
              New conversation
            </button>
          </form>
        </div>

        <ul className="max-h-[420px] divide-y divide-line overflow-y-auto">
          {conversations.length === 0 && (
            <li className="px-4 py-6 text-center text-[10px] text-muted">
              No conversations yet.
            </li>
          )}
          {conversations.map((conversation) => (
            <li key={conversation.id} className="flex items-center gap-1">
              <Link
                href={`/floai?conversation=${conversation.id}`}
                className={`min-w-0 flex-1 truncate px-4 py-2.5 text-[11px] transition-colors hover:bg-panel-2 ${
                  conversation.id === activeId ? "font-medium text-brand" : "text-fg/80"
                }`}
              >
                {conversation.title}
              </Link>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("Delete this conversation?")) return;
                  void deleteFloaiConversation(conversation.id);
                }}
                aria-label={`Delete ${conversation.title}`}
                className="shrink-0 px-2 py-2 text-dim transition-colors hover:text-down"
              >
                <Icon name="trash" size={12} />
              </button>
            </li>
          ))}
        </ul>

        <div className="border-t border-line px-4 py-3">
          <p className="text-[9px] uppercase tracking-[0.08em] text-dim">Coach</p>
          <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{providerLabel}</p>
          <div className="mt-2 flex items-center justify-between text-[10px]">
            <span className="text-dim">Edge score</span>
            <span className="num font-medium text-fg">{edgeScore}/100</span>
          </div>
        </div>
      </aside>

      {/* ---------------------------------- the chat -------------------------------- */}
      <section className="card flex min-h-[520px] flex-col overflow-hidden">
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="truncate text-xs font-semibold">
            {active?.title ?? "Ask FloAI about your trading"}
          </h2>
          {sending && (
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
              Thinking
            </span>
          )}
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.length === 0 && (
            <div className="mx-auto max-w-md py-8 text-center">
              <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-brand/7 text-brand">
                <Icon name="bot" size={20} />
              </span>
              <h3 className="mt-3.5 text-[14px] font-semibold tracking-[-0.25px]">
                What do you want to know?
              </h3>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                FloAI reads your trades, your guardrails and your routine — and answers from your own numbers.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-1.5">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="rounded-lg border border-line-2 bg-white px-2.5 py-1.5 text-[10px] text-muted transition-colors hover:border-brand/30 hover:text-brand"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) =>
            message.role === "user" ? (
              <div key={message.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-xl rounded-br-sm bg-brand/8 px-3.5 py-2.5 text-[12px] leading-relaxed text-fg">
                  {message.content}
                </p>
              </div>
            ) : (
              <div key={message.id} className="flex gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand/7 text-brand">
                  <Icon name="bot" size={14} />
                </span>
                <div className="min-w-0 flex-1 whitespace-pre-line border-l-2 border-line pl-3 text-[12px] leading-[1.75] text-fg/90">
                  {message.content}
                </div>
              </div>
            ),
          )}

          {sending && (
            <div className="flex gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand/7 text-brand">
                <Icon name="bot" size={14} />
              </span>
              <div className="flex items-center gap-1 border-l-2 border-line pl-3 pt-1">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:150ms]" />
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-brand [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {error && (
          <p role="alert" className="mx-5 mb-2 rounded-lg bg-down/8 px-3 py-2 text-[11px] text-down">
            {error}
          </p>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void send(draft);
          }}
          className="border-t border-line p-4"
        >
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
              rows={2}
              maxLength={2000}
              placeholder="Ask about your performance, your risk, or what to fix…"
              aria-label="Message FloAI"
              className="field h-auto resize-none py-2.5 text-[12px] leading-relaxed"
            />
            <button type="submit" disabled={sending || !draft.trim()} className="btn-primary h-10 px-4">
              <Icon name="arrow" size={14} />
              Send
            </button>
          </div>
          <p className="mt-2 text-[9px] text-dim">
            FloAI only reads your own journal. It never places a trade or tells you what to risk.
          </p>
        </form>
      </section>
    </div>
  );
}
