"use client";

import { Fragment, type ReactNode } from "react";

/**
 * A tiny Markdown renderer for the notebook.
 *
 * It handles the marks a trader actually uses — headings, bullets, numbered
 * lists, quotes, code blocks, bold, italic and inline code — and nothing
 * else. Everything is rendered as React elements, never as raw HTML.
 */

type Block =
  | { kind: "heading"; level: 2 | 3 | 4; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; text: string }
  | { kind: "bullet"; items: string[] }
  | { kind: "ordered"; items: string[] }
  | { kind: "code"; lines: string[] };

function parseBlocks(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n/g, "\n").split("\n");

  let code: string[] | null = null;
  let paragraph: string[] = [];
  let quote: string[] = [];
  let bullets: string[] = [];
  let ordered: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
      paragraph = [];
    }
  };
  const flushQuote = () => {
    if (quote.length) {
      blocks.push({ kind: "quote", text: quote.join("\n") });
      quote = [];
    }
  };
  const flushBullets = () => {
    if (bullets.length) {
      blocks.push({ kind: "bullet", items: bullets });
      bullets = [];
    }
  };
  const flushOrdered = () => {
    if (ordered.length) {
      blocks.push({ kind: "ordered", items: ordered });
      ordered = [];
    }
  };
  const flushAll = () => {
    flushParagraph();
    flushQuote();
    flushBullets();
    flushOrdered();
  };

  for (const line of lines) {
    if (line.trim().startsWith("```")) {
      if (code) {
        blocks.push({ kind: "code", lines: code });
        code = null;
      } else {
        flushAll();
        code = [];
      }
      continue;
    }

    if (code) {
      code.push(line);
      continue;
    }

    const trimmed = line.trim();

    if (!trimmed) {
      flushAll();
      continue;
    }

    const heading = /^(#{2,4})\s+(.*)$/.exec(trimmed);
    if (heading) {
      flushAll();
      blocks.push({
        kind: "heading",
        level: heading[1].length as 2 | 3 | 4,
        text: heading[2],
      });
      continue;
    }

    if (trimmed.startsWith(">")) {
      flushParagraph();
      flushBullets();
      flushOrdered();
      quote.push(trimmed.replace(/^>\s?/, ""));
      continue;
    }

    const bullet = /^[-*]\s+(.*)$/.exec(trimmed);
    if (bullet) {
      flushParagraph();
      flushQuote();
      flushOrdered();
      bullets.push(bullet[1]);
      continue;
    }

    const numbered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (numbered) {
      flushParagraph();
      flushQuote();
      flushBullets();
      ordered.push(numbered[1]);
      continue;
    }

    flushQuote();
    flushBullets();
    flushOrdered();
    paragraph.push(trimmed);
  }

  if (code) blocks.push({ kind: "code", lines: code });
  flushAll();
  return blocks;
}

/** Renders the inline marks: **bold**, *italic* and `code`. */
function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) parts.push(text.slice(cursor, match.index));
    const token = match[0];
    if (token.startsWith("**")) {
      parts.push(
        <strong key={key++} className="font-semibold text-fg">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("`")) {
      parts.push(
        <code key={key++} className="rounded bg-panel-2 px-1 py-0.5 text-[12px]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    cursor = match.index + token.length;
  }

  if (cursor < text.length) parts.push(text.slice(cursor));
  return parts;
}

export function MarkdownLite({ text }: { text: string }) {
  const blocks = parseBlocks(text ?? "");

  if (blocks.length === 0) {
    return <p className="text-[12px] text-dim">Nothing written yet.</p>;
  }

  return (
    <div className="space-y-3">
      {blocks.map((block, index) => {
        if (block.kind === "heading") {
          const size =
            block.level === 2 ? "text-[15px]" : block.level === 3 ? "text-[13px]" : "text-[12px]";
          return (
            <p key={index} className={`${size} font-semibold tracking-[-0.2px] text-fg`}>
              {renderInline(block.text)}
            </p>
          );
        }
        if (block.kind === "quote") {
          return (
            <blockquote
              key={index}
              className="border-l-2 border-brand/40 pl-3 text-[12px] italic leading-relaxed text-muted"
            >
              {renderInline(block.text)}
            </blockquote>
          );
        }
        if (block.kind === "bullet") {
          return (
            <ul key={index} className="space-y-1">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex gap-2 text-[12px] leading-relaxed text-fg/90">
                  <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-brand/60" />
                  <span>{renderInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.kind === "ordered") {
          return (
            <ol key={index} className="space-y-1">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="flex gap-2 text-[12px] leading-relaxed text-fg/90">
                  <span className="num shrink-0 text-[10px] font-semibold text-brand">
                    {String(itemIndex + 1).padStart(2, "0")}
                  </span>
                  <span>{renderInline(item)}</span>
                </li>
              ))}
            </ol>
          );
        }
        if (block.kind === "code") {
          return (
            <pre
              key={index}
              className="overflow-x-auto rounded-lg bg-panel-2 p-3 text-[11px] leading-relaxed text-fg/85"
            >
              {block.lines.join("\n")}
            </pre>
          );
        }
        return (
          <p key={index} className="whitespace-pre-line text-[12px] leading-[1.8] text-fg/90">
            {renderInline(block.text)}
          </p>
        );
      })}
    </div>
  );
}

/** The marks the editor toolbar can insert. */
export const MARKDOWN_MARKS = [
  { key: "bold", label: "Bold", icon: "bold" as const, before: "**", after: "**", placeholder: "bold" },
  { key: "italic", label: "Italic", icon: "italic" as const, before: "*", after: "*", placeholder: "italic" },
  { key: "heading", label: "Heading", icon: "text" as const, before: "## ", after: "", placeholder: "Heading" },
  { key: "bullet", label: "Bullet list", icon: "list" as const, before: "- ", after: "", placeholder: "List item" },
  { key: "quote", label: "Quote", icon: "quote" as const, before: "> ", after: "", placeholder: "Quote" },
  { key: "code", label: "Code", icon: "code" as const, before: "`", after: "`", placeholder: "code" },
];
