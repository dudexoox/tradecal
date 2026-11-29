/**
 * The Sanctuary: short, practical sessions for the moments around a trade.
 *
 * Every session is described in code — no audio files, no accounts. The
 * timer draws the pattern and plays a soft tone at each phase change, so it
 * works offline and stays out of the way.
 */

export type BreathPhase = "inhale" | "hold" | "exhale" | "rest";

export type SanctuarySession = {
  key: string;
  name: string;
  /** One line on when to use it. */
  tagline: string;
  category: "breathing" | "grounding" | "meditation";
  minutes: number;
  /** The breathing pattern, in seconds. Only for breathing sessions. */
  pattern?: { inhale: number; hold: number; exhale: number; rest: number };
  /** What the session does, step by step. */
  steps: string[];
};

export const SANCTUARY_SESSIONS: SanctuarySession[] = [
  {
    key: "box-breathing",
    name: "Box breathing",
    tagline: "Four seconds in, four held, four out, four held.",
    category: "breathing",
    minutes: 5,
    pattern: { inhale: 4, hold: 4, exhale: 4, rest: 4 },
    steps: [
      "Sit with both feet on the floor and your hands on your thighs.",
      "Breathe in through the nose for four counts.",
      "Hold for four counts without straining.",
      "Breathe out through the mouth for four counts.",
      "Hold empty for four counts, then begin again.",
    ],
  },
  {
    key: "478-breathing",
    name: "4-7-8 breathing",
    tagline: "A long exhale that slows the heart quickly.",
    category: "breathing",
    minutes: 5,
    pattern: { inhale: 4, hold: 7, exhale: 8, rest: 0 },
    steps: [
      "Breathe in through the nose for four counts.",
      "Hold for seven counts.",
      "Exhale slowly through the mouth for eight counts.",
      "Start again after a short pause.",
    ],
  },
  {
    key: "coherent-breathing",
    name: "Coherent breathing",
    tagline: "Five and a half breaths a minute — the calm pace.",
    category: "breathing",
    minutes: 10,
    pattern: { inhale: 5, hold: 0, exhale: 5, rest: 0 },
    steps: [
      "Breathe in for five counts and out for five counts.",
      "Keep the rhythm even — no pauses between cycles.",
      "Let the breath do the work; do not force it deeper.",
    ],
  },
  {
    key: "grounding-54321",
    name: "5-4-3-2-1 grounding",
    tagline: "Come back to the room when the noise in your head takes over.",
    category: "grounding",
    minutes: 3,
    steps: [
      "Name five things you can see.",
      "Name four things you can feel.",
      "Name three things you can hear.",
      "Name two things you can smell.",
      "Name one thing you can taste.",
      "Finish by naming where you are and what time it is.",
    ],
  },
  {
    key: "pre-market-reset",
    name: "Pre-market reset",
    tagline: "Three minutes before the session opens.",
    category: "meditation",
    minutes: 3,
    steps: [
      "Put the charts down. You have already done the work.",
      "Name the one setup you are waiting for.",
      "Name the condition that would make you skip it.",
      "Remind yourself that a missed trade costs nothing.",
      "Open the charts when the timer ends.",
    ],
  },
  {
    key: "post-loss-reset",
    name: "After a loss reset",
    tagline: "Separate the trade from the person who took it.",
    category: "meditation",
    minutes: 5,
    steps: [
      "Take three slow breaths before you look at anything else.",
      "Say what happened, in one sentence, without judgement.",
      "Say what you would do differently — if anything.",
      "Write one sentence you want to read before the next session.",
      "Close the trade. It is closed.",
    ],
  },
  {
    key: "body-scan",
    name: "Body scan",
    tagline: "Find the tension you did not know you were holding.",
    category: "meditation",
    minutes: 10,
    steps: [
      "Lie down or sit back, and close your eyes.",
      "Move your attention to your forehead, then your jaw, your shoulders.",
      "Notice where you are holding on.",
      "Breathe out for a little longer than you breathe in.",
      "Finish with three slow breaths, eyes still closed.",
    ],
  },
  {
    key: "sleep-downshift",
    name: "Downshift for sleep",
    tagline: "Long exhales to stop the day from following you upstairs.",
    category: "breathing",
    minutes: 15,
    pattern: { inhale: 4, hold: 0, exhale: 8, rest: 0 },
    steps: [
      "Lie down. Keep the phone face down and the lights low.",
      "Breathe in for four and out for eight.",
      "Let each exhale be longer than the last.",
      "Do not try to fall asleep — just let the body slow down.",
    ],
  },
];

export function findSession(key: string | null | undefined): SanctuarySession | null {
  if (!key) return null;
  return SANCTUARY_SESSIONS.find((session) => session.key === key) ?? null;
}

export const CATEGORY_LABEL: Record<SanctuarySession["category"], string> = {
  breathing: "Breathing",
  grounding: "Grounding",
  meditation: "Meditation",
};

/**
 * The mental toolkit: short prompts for the moments when the decision, not
 * the analysis, is what is in the way.
 */
export type ToolkitCard = {
  key: string;
  title: string;
  body: string;
  /** When this card is most useful. */
  when: string;
};

export const TOOLKIT_CARDS: ToolkitCard[] = [
  {
    key: "name-the-emotion",
    title: "Name the emotion",
    body: "Say it out loud, plainly: frustrated, bored, anxious, greedy, tired. An emotion you have named loses half its grip. An emotion you cannot name decides for you.",
    when: "Before you open the chart",
  },
  {
    key: "next-trade-is-new",
    title: "The next trade is a new trade",
    body: "The last one is closed. It cannot be changed by what you do now. The only thing the next trade inherits is the risk you take — and that is still your choice.",
    when: "After a loss",
  },
  {
    key: "what-would-my-plan-say",
    title: "What would my plan say?",
    body: "Read the plan you wrote this morning. Then ask: does this trade satisfy it, yes or no? Not almost. Not if the candle had closed differently. Yes or no.",
    when: "When the setup feels close but not exact",
  },
  {
    key: "evidence-both-ways",
    title: "Evidence both ways",
    body: "Write one reason the trade is right and one reason it is wrong. If the wrong reason is weak, you have a trade. If you cannot find a wrong reason, you are not thinking — you are hoping.",
    when: "When you are certain",
  },
  {
    key: "the-cost-of-waiting",
    title: "The cost of waiting",
    body: "Ask what you lose by not trading. Usually the answer is: nothing. No setup, no entry, no loss, no revenge, no broken rule. Then ask what you lose by forcing it: usually a lot.",
    when: "When you feel you are missing out",
  },
  {
    key: "smaller-is-a-trade",
    title: "A smaller trade is still a trade",
    body: "If the full size feels wrong, the size is wrong. Halve it, or skip it. There is no prize for taking the whole position when the plan says half.",
    when: "When confidence is low but the setup is real",
  },
];

export function findToolkitCard(key: string | null | undefined): ToolkitCard | null {
  if (!key) return null;
  return TOOLKIT_CARDS.find((card) => card.key === key) ?? null;
}
