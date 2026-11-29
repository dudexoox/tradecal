"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

export type TimerPhase = "inhale" | "hold" | "exhale" | "rest" | "step";

export type TimerState = {
  /** Seconds left in the whole session. */
  remaining: number;
  /** Seconds left in the current phase. */
  phaseRemaining: number;
  phase: TimerPhase;
  /** The scale of the breathing circle, 0.45 → 1. */
  scale: number;
  running: boolean;
  finished: boolean;
  /** The step of a non-breathing session that is showing. */
  stepIndex: number;
};

/**
 * A guided timer for a breathing or meditation session.
 *
 * The circle follows the breathing pattern and a soft tone marks each phase
 * change. Nothing is downloaded: the sound is generated with the Web Audio
 * API, so it works offline.
 */
export function SanctuaryTimer({
  sessionKey,
  minutes,
  pattern,
  steps,
  onFinished,
}: {
  sessionKey: string;
  minutes: number;
  pattern?: { inhale: number; hold: number; exhale: number; rest: number };
  steps: string[];
  onFinished?: (seconds: number) => void;
}) {
  const total = Math.max(1, minutes) * 60;
  const [state, setState] = useState<TimerState>({
    remaining: total,
    phaseRemaining: pattern?.inhale ?? 0,
    phase: pattern ? "inhale" : "step",
    scale: 0.45,
    running: false,
    finished: false,
    stepIndex: 0,
  });

  const audioRef = useRef<AudioContext | null>(null);
  const lastPhaseRef = useRef<TimerPhase>(state.phase);
  const finishedRef = useRef(false);

  /** A short, soft tone. */
  const tone = useCallback((frequency: number, duration = 0.5) => {
    try {
      if (!audioRef.current) {
        const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;
        audioRef.current = new Ctor();
      }
      const ctx = audioRef.current;
      if (ctx.state === "suspended") void ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration + 0.05);
    } catch {
      // Sound is a nicety; never let it break the session.
    }
  }, []);

  useEffect(() => {
    return () => {
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!state.running) return;
    const timer = setInterval(() => {
      setState((current) => {
        if (!current.running || current.finished) return current;

        const nextRemaining = Math.max(0, current.remaining - 0.1);
        if (nextRemaining <= 0) {
          return { ...current, remaining: 0, running: false, finished: true, phaseRemaining: 0 };
        }

        if (!pattern) {
          // A meditation or grounding session steps through its list.
          const stepLength = total / steps.length;
          const elapsed = total - nextRemaining;
          const stepIndex = Math.min(steps.length - 1, Math.floor(elapsed / stepLength));
          return {
            ...current,
            remaining: nextRemaining,
            phaseRemaining: Math.max(0, stepLength - (elapsed % stepLength)),
            stepIndex,
            phase: "step",
          };
        }

        const cycle = pattern.inhale + pattern.hold + pattern.exhale + pattern.rest;
        const elapsed = total - nextRemaining;
        const position = elapsed % cycle;

        let phase: TimerPhase = "inhale";
        let phaseRemaining = pattern.inhale;
        let scale = 0.45;

        if (position < pattern.inhale) {
          phase = "inhale";
          phaseRemaining = pattern.inhale - position;
          scale = 0.45 + (position / Math.max(1, pattern.inhale)) * 0.55;
        } else if (position < pattern.inhale + pattern.hold) {
          phase = "hold";
          phaseRemaining = pattern.inhale + pattern.hold - position;
          scale = 1;
        } else if (position < pattern.inhale + pattern.hold + pattern.exhale) {
          phase = "exhale";
          const into = position - pattern.inhale - pattern.hold;
          phaseRemaining = pattern.inhale + pattern.hold + pattern.exhale - position;
          scale = 1 - (into / Math.max(1, pattern.exhale)) * 0.55;
        } else {
          phase = "rest";
          phaseRemaining = cycle - position;
          scale = 0.45;
        }

        return { ...current, remaining: nextRemaining, phase, phaseRemaining, scale };
      });
    }, 100);
    return () => clearInterval(timer);
  }, [state.running, pattern, steps.length, total]);

  // Mark the phase change with a tone.
  useEffect(() => {
    if (!state.running) return;
    if (state.phase === lastPhaseRef.current) return;
    lastPhaseRef.current = state.phase;
    tone(state.phase === "inhale" ? 396 : state.phase === "exhale" ? 294 : 330, 0.45);
  }, [state.phase, state.running, tone]);

  // Tell the page when the session ends.
  useEffect(() => {
    if (!state.finished || finishedRef.current) return;
    finishedRef.current = true;
    tone(523, 0.9);
    onFinished?.(total);
  }, [state.finished, onFinished, tone, total]);

  const start = () => {
    finishedRef.current = false;
    lastPhaseRef.current = state.phase;
    setState((current) => ({ ...current, running: true, finished: false }));
    tone(330, 0.3);
  };

  const pause = () => setState((current) => ({ ...current, running: false }));
  const reset = () => {
    finishedRef.current = false;
    lastPhaseRef.current = pattern ? "inhale" : "step";
    setState({
      remaining: total,
      phaseRemaining: pattern?.inhale ?? 0,
      phase: pattern ? "inhale" : "step",
      scale: 0.45,
      running: false,
      finished: false,
      stepIndex: 0,
    });
  };

  const minutesLeft = Math.floor(state.remaining / 60);
  const secondsLeft = Math.floor(state.remaining % 60);
  const phaseSeconds = Math.ceil(state.phaseRemaining);

  const phaseLabel =
    state.phase === "inhale"
      ? "Breathe in"
      : state.phase === "exhale"
        ? "Breathe out"
        : state.phase === "hold"
          ? "Hold"
          : state.phase === "rest"
            ? "Rest"
            : "";

  return (
    <div className="card p-6">
      <div className="flex flex-col items-center">
        <div className="relative flex h-[240px] w-[240px] items-center justify-center">
          <div
            className="absolute inset-0 rounded-full bg-brand/6 transition-transform duration-100 ease-linear"
            style={{ transform: `scale(${state.scale})` }}
          />
          <div
            className="absolute inset-6 rounded-full border border-brand/20 transition-transform duration-100 ease-linear"
            style={{ transform: `scale(${0.6 + state.scale * 0.4})` }}
          />
          <div className="relative z-10 text-center">
            <p className="num text-[34px] font-semibold leading-none tracking-[-1.4px]">
              {minutesLeft}:{String(secondsLeft).padStart(2, "0")}
            </p>
            {pattern && state.running && !state.finished && (
              <p className="mt-2 text-[11px] font-medium text-brand">
                {phaseLabel} · {phaseSeconds}
              </p>
            )}
            {state.finished && <p className="mt-2 text-[11px] font-medium text-up">Session complete</p>}
          </div>
        </div>

        {!pattern && state.running && !state.finished && (
          <p className="mt-6 max-w-sm text-center text-xs leading-relaxed text-muted">
            {steps[state.stepIndex]}
          </p>
        )}

        <div className="mt-6 flex items-center gap-2">
          {!state.running && !state.finished && (
            <button type="button" onClick={start} className="btn-primary">
              <Icon name="play" size={15} />
              {state.remaining === total ? "Start" : "Resume"}
            </button>
          )}
          {state.running && (
            <button type="button" onClick={pause} className="btn-ghost">
              <Icon name="pause" size={15} />
              Pause
            </button>
          )}
          {(state.finished || state.remaining < total) && !state.running && (
            <button type="button" onClick={reset} className="btn-ghost">
              <Icon name="refresh" size={15} />
              Start again
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
