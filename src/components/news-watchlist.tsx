"use client";

import { useState, useTransition } from "react";
import { addWatchlistSymbol, removeWatchlistSymbol } from "@/app/news-actions";
import { Icon } from "./icons";

/** The currencies the trader watches for economic releases. */
export function NewsWatchlist({ symbols }: { symbols: string[] }) {
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");

  const add = () => {
    const value = draft.trim().toUpperCase();
    if (!value) return;
    setError("");
    startTransition(async () => {
      const result = await addWatchlistSymbol(value);
      if (result.ok) setDraft("");
      else setError(result.error ?? "Could not add that currency.");
    });
  };

  const remove = (symbol: string) => {
    startTransition(async () => {
      await removeWatchlistSymbol(symbol);
    });
  };

  return (
    <div className="card p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-xs font-semibold">Watchlist</h2>
        <span className="text-[10px] text-muted">Only these currencies are highlighted</span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {symbols.map((symbol) => (
          <span
            key={symbol}
            className="inline-flex items-center gap-1.5 rounded-lg border border-brand/20 bg-brand/7 px-2.5 py-1 text-[11px] font-medium text-brand"
          >
            {symbol}
            <button
              type="button"
              onClick={() => remove(symbol)}
              disabled={pending}
              aria-label={`Stop watching ${symbol}`}
              className="rounded p-0.5 text-brand/60 transition-colors hover:text-down"
            >
              <Icon name="plus" size={10} className="rotate-45" />
            </button>
          </span>
        ))}
        {symbols.length === 0 && (
          <span className="text-[11px] text-dim">Nothing on the watchlist yet.</span>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          placeholder="Add a currency, e.g. EUR"
          aria-label="Add a currency to the watchlist"
          className="field h-9 flex-1"
        />
        <button type="button" onClick={add} disabled={pending} className="btn-ghost h-9 px-3 text-xs">
          <Icon name="plus" size={13} />
          Add
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-[10px] text-down">
          {error}
        </p>
      )}
    </div>
  );
}
