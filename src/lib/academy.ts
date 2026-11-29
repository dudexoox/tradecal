/**
 * The Academy: short courses that turn into checklists, not homework.
 *
 * Every course lives in code — the lessons are written here so they can be
 * improved without a content pipeline, and the trader's progress is stored
 * per lesson in the database.
 */

export type AcademyLesson = {
  key: string;
  title: string;
  minutes: number;
  /** The one thing the lesson is about. */
  summary: string;
  /** The lesson body. Plain paragraphs, separated by a blank line. */
  body: string[];
  /** What to do differently afterwards. */
  takeaways: string[];
};

export type AcademyCourse = {
  key: string;
  title: string;
  tagline: string;
  /** Which part of trading this is about. */
  level: "foundation" | "intermediate" | "advanced";
  lessons: AcademyLesson[];
};

export const ACADEMY_COURSES: AcademyCourse[] = [
  {
    key: "trading-plan",
    title: "Writing a trading plan",
    tagline: "A plan is only useful if it can tell you not to trade.",
    level: "foundation",
    lessons: [
      {
        key: "why-a-plan",
        title: "What a plan is for",
        minutes: 4,
        summary: "The plan is a decision made before the emotion arrives.",
        body: [
          "A trading plan is not a description of a setup. It is a decision made in advance about what you will and will not do, written down while you are calm so that it can be followed while you are not.",
          "The test of a plan is simple: can it tell you to skip a trade? If your plan only describes when to enter, it is not a plan — it is a wish. The skip list is the part that saves you money.",
          "Write the plan for the version of you that will trade at 08:00 on a Tuesday after two losses. That person is not clever. They are tired, impatient, and certain the market owes them a trade. Write for them.",
        ],
        takeaways: [
          "A plan must be able to say no.",
          "Write for your worst trading version, not your best.",
        ],
      },
      {
        key: "the-sections",
        title: "The five sections",
        minutes: 6,
        summary: "Process, entry, management, exit, notes.",
        body: [
          "A complete plan has five parts. The charting process is the routine you follow before the session — which timeframe, which levels, which news. The entry criteria are the conditions that must all be true. The management rules cover what you do while the trade is open. The exit criteria say what closes it. The trading notes carry anything you want to remember next week.",
          "Write each part as a list. A list can be checked. A paragraph can only be admired.",
          "Keep the entry criteria short enough to read in under a minute. If it takes longer, you will stop reading it.",
        ],
        takeaways: [
          "Lists, not paragraphs.",
          "The entry checklist must be readable in under a minute.",
        ],
      },
      {
        key: "presets",
        title: "Start from a preset",
        minutes: 3,
        summary: "Borrow the shape, then write the words yourself.",
        body: [
          "You do not have to write a plan from a blank page. Start from a preset — a range plan, a breakout, a trend pullback — and edit it until it sounds like something you would actually do.",
          "Presets are scaffolding, not a strategy. If you would not have written it yourself, do not trade it. The value is in the editing.",
        ],
        takeaways: ["Edit a preset until it is yours, or do not use it."],
      },
      {
        key: "reviewing",
        title: "Reviewing the plan",
        minutes: 5,
        summary: "A plan that is never reviewed is a plan that slowly stops being true.",
        body: [
          "Mark the plan as reviewed at the end of every session you used it. It takes five seconds and it creates a record: on which days you actually worked from the plan.",
          "After thirty trades, read the plan again with the results in front of you. Two questions: which criterion was most often missing when you lost, and which one was present most often when you won. That single sentence is often worth more than a month of analysis.",
        ],
        takeaways: ["Mark every session you use the plan.", "After 30 trades, find the criterion that separates wins from losses."],
      },
    ],
  },
  {
    key: "risk",
    title: "Risk that survives",
    tagline: "Position sizing is the only risk control that always works.",
    level: "foundation",
    lessons: [
      {
        key: "fixed-fractional",
        title: "Fixed fractional risk",
        minutes: 5,
        summary: "Risk the same fraction of the balance on every trade.",
        body: [
          "Decide the fraction of your account you are willing to lose on a single trade, and risk exactly that on every trade. One percent is the common choice. Two is aggressive but survivable. Five is a coin flip with extra steps.",
          "The point of a fixed fraction is that it removes the decision from the moment. You are not deciding how much to risk when you are most convinced; you decided that weeks ago, when you were not.",
          "If the percentage is off-putting, size from the stop instead: risk a fixed amount of money, and let the position size work itself out from the distance to the stop. Then never adjust that amount by hand.",
        ],
        takeaways: [
          "One number, decided in advance, applied to every trade.",
          "Size from the stop, then never adjust by hand.",
        ],
      },
      {
        key: "risk-reward",
        title: "Reward-to-risk, honestly",
        minutes: 5,
        summary: "A 1:3 setup needs a 67% win rate to break even.",
        body: [
          "Reward-to-risk is easy to misread. At 1:2 you need to win one trade in three, before costs, to make money. At 1:3 you need to win one in four. A high reward-to-risk does not rescue a low win rate — it makes the arithmetic worse.",
          "Write your expected win rate down before you start. Then work out what reward-to-risk that win rate actually needs. Most traders are trading a 1:3 setup with a 40% win rate and wondering why the equity curve does nothing.",
          "Do not take a trade that needs 1:5 just because the stop is small. If the only way to make the numbers work is a tiny stop, the setup is not there.",
        ],
        takeaways: [
          "Work out the win rate your R:R actually needs.",
          "Do not shrink the stop to manufacture a better ratio.",
        ],
      },
      {
        key: "drawdown",
        title: "Drawdown is a position, not an event",
        minutes: 4,
        summary: "You are always in a drawdown. The question is how deep.",
        body: [
          "From any peak, you are in a drawdown until you exceed it. That means a drawdown is a position you hold, and it has a cost: your risk should shrink as it deepens.",
          "The practical version: when you are down, trade smaller, not bigger. The urge to recover is strongest exactly when your judgement is weakest.",
          "Set a level at which you stop for the week, and write down what you will do with the time. Stopping is a decision made in advance; it is not a decision made in the middle of a losing streak.",
        ],
        takeaways: ["Trade smaller as the drawdown deepens.", "Decide the stop-for-the-week level in advance."],
      },
      {
        key: "daily-limits",
        title: "Daily limits and the daily cap",
        minutes: 4,
        summary: "The most common way to blow an account is a bad afternoon.",
        body: [
          "A daily loss limit stops one bad day from becoming a bad week. A daily profit cap stops one good day from becoming a bad habit — overtrading after a win is one of the most reliable ways to give it all back.",
          "Set both, and set them low enough that you will actually respect them. A limit you have never once been tempted to break is probably too high to be doing any work.",
        ],
        takeaways: ["Set a daily loss limit and a daily profit cap.", "A limit you never feel tempted to break is too loose."],
      },
    ],
  },
  {
    key: "psychology",
    title: "The psychology of losing",
    tagline: "The trade was the easy part.",
    level: "intermediate",
    lessons: [
      {
        key: "loss-aversion",
        title: "Why a loss hurts more than a win helps",
        minutes: 4,
        summary: "The pain of losing is roughly twice the pleasure of winning.",
        body: [
          "Losses hurt more than equivalent gains please. A trader who wins $500 and loses $500 does not come out even — they come out behind, and they will trade more to make it right.",
          "This is why revenge trading is not a discipline problem. It is arithmetic you have not accounted for.",
          "One practical defence: make the loss small enough that it does not trigger anything. If the size of the loss would make you want to do something else, the size is wrong.",
        ],
        takeaways: ["Size the trade so the loss does not trigger a reaction."],
      },
      {
        key: "revenge",
        title: "The revenge trade",
        minutes: 4,
        summary: "It is never the trade you wanted. It is the trade you owed yourself.",
        body: [
          "A revenge trade has a tell: it is bigger than the last one, it has no setup, and it is taken sooner than usual. You know in the moment that it is wrong, and you take it anyway — which is the proof that it was never about the market.",
          "The only reliable defence is a rule that does not depend on your mood. A daily trade limit, a mandatory cooldown after a loss, a session window that closes. Rules win; willpower loses.",
        ],
        takeaways: ["Bigger, faster, no setup: that is a revenge trade.", "Defend with rules, not willpower."],
      },
      {
        key: "tilt",
        title: "Tilt has a body",
        minutes: 4,
        summary: "You can feel it before you notice it.",
        body: [
          "Tilt rarely arrives as a thought. It arrives as a body: jaw tight, shoulders forward, the urge to type something into a chat, the feeling that the screen is moving too slowly.",
          "Learn the signals in advance while you are calm, and write them down. Then treat them as information rather than weakness: if you notice three of them, you close the platform for the session.",
          "This is why the Sanctuary sessions exist. Ten minutes of breathing is not a spiritual practice; it is a circuit breaker.",
        ],
        takeaways: ["Write down your tilt signals while calm.", "Three signals means close the platform."],
      },
      {
        key: "confidence",
        title: "Confidence you can rely on",
        minutes: 4,
        summary: "Confidence should come from a sample, not from a feeling.",
        body: [
          "A feeling of confidence after one winning trade is not confidence. It is a mood, and moods do not scale into a strategy.",
          "Real confidence is a sample size: thirty trades of a checklist, a known risk, and a known target. It feels different — quieter, and slightly less exciting.",
          "Until you have the sample, size down. The size you can hold while uncertain is the size that keeps you in the game long enough to get the sample.",
        ],
        takeaways: ["Confidence is a sample size, not a feeling.", "Size down until you have thirty trades."],
      },
    ],
  },
  {
    key: "execution",
    title: "Execution",
    tagline: "The gap between the plan and the fill.",
    level: "intermediate",
    lessons: [
      {
        key: "pre-market",
        title: "The pre-market routine",
        minutes: 5,
        summary: "Ten minutes before the open decides more than the hour after it.",
        body: [
          "The pre-market routine is the last checkpoint before the emotions switch on. Check the calendar for high-impact releases. Review the plan for the day. Mark the levels you are waiting for. Write down the one condition that would make you skip.",
          "Keep it to one screen and ten minutes. The purpose is not to analyse more — it is to arrive at the session already knowing what you are doing, so the first candle does not have to decide it.",
        ],
        takeaways: [
          "Calendar, plan, levels, skip condition. Ten minutes.",
          "Decide before the first candle, not during it.",
        ],
      },
      {
        key: "entries",
        title: "Entries: be there, or do not be",
        minutes: 4,
        summary: "The setup needs every condition, not most of them.",
        body: [
          "The most common losing trade is the one that was almost a setup. Four of five conditions were met, the fifth was marginal, and the trade was taken anyway.",
          "Decide in advance what \"close enough\" means. Usually it means nothing: if a condition is not met, the trade does not exist.",
          "A missed setup costs nothing. A taken setup that was missing one condition costs the full risk, and it teaches you that conditions are optional.",
        ],
        takeaways: ["Every condition or no trade.", "A missed setup costs nothing."],
      },
      {
        key: "exits",
        title: "Exits and the enemy of good intentions",
        minutes: 4,
        summary: "Write the exit before the entry, and do not improve it later.",
        body: [
          "The exit is decided by you before the trade, and then improved by you while it is losing. That is the whole problem.",
          "Decide the exit first, write it in the plan, and then leave it alone. Move the stop to break-even at a pre-defined point, and take partials at a pre-defined point. Not when it feels right — when it was written down.",
          "The trade that saves your account is the one you planned to take and then closed without hope.",
        ],
        takeaways: ["Write the exit before the entry.", "Adjust only at pre-defined levels."],
      },
      {
        key: "review",
        title: "The post-session review",
        minutes: 5,
        summary: "Ten minutes of review beats two hours of chart staring.",
        body: [
          "After the session, answer three questions: did I follow the plan, was the setup good, and was the execution good? These are three separate things, and mixing them is why reviews feel inconclusive.",
          "Did you follow the plan is about behaviour, and it is the only one you can change tomorrow. Was the setup good is about the market — grade it A to F. Was the execution good is about the mechanics.",
          "Write the review in one sentence each. If you cannot, the problem was not the review — it was that the session was not really finished.",
        ],
        takeaways: ["Plan, setup, execution — three separate questions.", "Write one sentence per answer."],
      },
    ],
  },
];

export function findCourse(key: string | null | undefined): AcademyCourse | null {
  if (!key) return null;
  return ACADEMY_COURSES.find((course) => course.key === key) ?? null;
}

export function findLesson(course: AcademyCourse, key: string | null | undefined): AcademyLesson | null {
  if (!key) return null;
  return course.lessons.find((lesson) => lesson.key === key) ?? null;
}

export const LEVEL_LABEL: Record<AcademyCourse["level"], string> = {
  foundation: "Foundation",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** How much of a course is done, from the completed lesson keys. */
export function courseProgress(course: AcademyCourse, completed: Set<string>) {
  const done = course.lessons.filter((lesson) => completed.has(lesson.key)).length;
  const total = course.lessons.length;
  return {
    done,
    total,
    pct: total ? Math.round((done / total) * 100) : 0,
    complete: total > 0 && done === total,
  };
}
