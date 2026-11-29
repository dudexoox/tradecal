import type { StrategyDirection, StrategyMarket, StrategyStatus } from "@/db/schema";

/**
 * The bundled trade-plan presets — the "Select Preset" library a trader
 * starts a plan from. Every preset is a complete draft: the trader edits
 * what does not fit instead of writing it all from scratch.
 */

export type EdgePreset = {
  key: string;
  name: string;
  /** One line explaining the idea. */
  tagline: string;
  market: StrategyMarket;
  timeframe: string;
  session: string;
  direction: StrategyDirection;
  status: StrategyStatus;
  /** The plan's risk rule, in the trader's own words. */
  risk: string;
  description: string;
  howItWorks: string;
  chartingProcess: string;
  entryWhere: string;
  entryWhy: string;
  entryCriteria: string;
  avoidCriteria: string;
  skipReasons: string;
  invalidation: string;
  target: string;
  managementRules: string;
  exitCriteria: string;
  tradingNotes: string;
};

export const EDGE_PRESETS: EdgePreset[] = [
  {
    key: "weekly-range",
    name: "Weekly Range",
    tagline: "Trade the edges of the week's range, never the middle.",
    market: "FX",
    timeframe: "H1",
    session: "London",
    direction: "both",
    status: "testing",
    risk: "Fixed 1% per trade, two attempts a week maximum.",
    description:
      "A range plan. The week's high and low are marked on Monday, and every trade is taken at one of those levels with the range invalidation behind it.",
    howItWorks:
      "The range is defined by the extremes of the first trading days of the week. Price that reaches one of those levels and reacts is the setup. The middle of the range is left alone.",
    chartingProcess:
      "Mark the weekly high and weekly low on the H1 chart.\nNote the Monday range and the direction it closed.\nWait for price to reach a weekly extreme.\nCheck the reaction candle before entering.",
    entryWhere: "At the weekly high or weekly low, after the reaction candle closes.",
    entryWhy:
      "The extremes are where stops sit and where the market has to fight traders who bought or sold the first move.",
    entryCriteria:
      "Weekly high or low has been marked.\nPrice has reached the level and rejected.\nReaction candle closes back inside the range.\nSession is London or New York.\nSpread is normal.",
    avoidCriteria:
      "Price is in the middle of the range.\nThe weekly level has already been taken twice.\nThe reaction candle is huge and closes outside the range.\nA high-impact release is minutes away.",
    skipReasons: "The middle of a range is where trends start, not where they end.",
    invalidation: "A clean close beyond the weekly extreme.",
    target: "The opposite side of the range, or 2R.",
    managementRules:
      "Move the stop to break-even once 1R is reached.\nTake half off at 1R and let the rest run.\nDo not widen the stop, ever.",
    exitCriteria:
      "Target reached — close the trade.\nStop hit — no re-entry on the same level.\nSession closed with the position still open — close it.",
    tradingNotes: "Check where the weekly range came from before you trade its edges.",
  },
  {
    key: "monitor-mechanic",
    name: "Monitor Mechanic",
    tagline: "Watch one structure and let it come to you.",
    market: "FX",
    timeframe: "M15",
    session: "Any",
    direction: "both",
    status: "testing",
    risk: "Fixed 0.5% until the setup has a sample size of 30 trades.",
    description:
      "A single-structure plan. One setup is monitored on one timeframe and taken only when every condition is present.",
    howItWorks:
      "A structure is defined once and written down. The chart is watched for that structure and nothing else. No structure, no trade.",
    chartingProcess:
      "Draw the structure on the M15 chart.\nWait for price to return to it.\nCheck the higher timeframe bias.\nEnter only on the retest.",
    entryWhere: "The retest of the marked structure.",
    entryWhy: "A retest is where the risk is smallest and the setup is confirmed.",
    entryCriteria:
      "Structure has been marked and still valid.\nPrice returned to the structure.\nThe reaction candle closed in your direction.\nHigher timeframe is not against the trade.",
    avoidCriteria: "Structure is broken. Trade is counter to the higher timeframe. Session is over.",
    skipReasons: "A setup that needs a new story is a setup that is not ready.",
    invalidation: "A close through the structure.",
    target: "2R fixed, no discretion.",
    managementRules: "Risk stays the same on every trade. Stop moves to break-even at 1R. No averaging.",
    exitCriteria: "2R target. Stop hit. Structure invalidated.",
    tradingNotes: "Write down every miss. The misses are where the real edge is.",
  },
  {
    key: "london-breakout",
    name: "London Breakout",
    tagline: "The first hour of London, one direction, one plan.",
    market: "FX",
    timeframe: "M5",
    session: "London",
    direction: "both",
    status: "testing",
    risk: "Fixed 1%, one trade in the first hour.",
    description:
      "A session-open plan. The Asia range is marked, the London open is watched, and only a clean break with a retest is traded.",
    howItWorks:
      "The high and low of the Asian session are marked. London opens, price breaks one side, retests it and continues. The other side is ignored.",
    chartingProcess:
      "Mark the Asia range high and low.\nMark the 1-minute open of London.\nWait for a 5-minute close outside the range.\nWait for the retest and enter.",
    entryWhere: "The retest of the broken Asia range level.",
    entryWhy: "London often continues the break after the first pullback, with stops already placed behind it.",
    entryCriteria:
      "Asia range is marked.\nA 5-minute candle closed outside the range.\nThe retest held the level.\nThe trade is in the direction of the break.\nStill inside the first hour.",
    avoidCriteria: "No clean close outside the range. Spread is wide. A release is due.",
    skipReasons: "A false break is the normal case — let it go.",
    invalidation: "A 5-minute close back inside the range.",
    target: "1.5R to 2R, scaled at the previous day high or low.",
    managementRules: "One attempt only in the session. No second trade if the first one loses.",
    exitCriteria: "Target reached. Stop hit. Session over — close anything left.",
    tradingNotes: "The London open is the most crowded hour of the week. Size down if you need to.",
  },
  {
    key: "asia-sweep",
    name: "Asia Sweep",
    tagline: "Take the liquidity, then take the reversal.",
    market: "FX",
    timeframe: "M15",
    session: "Asia",
    direction: "both",
    status: "testing",
    risk: "Fixed 0.75%, one position at a time.",
    description:
      "A liquidity plan. The session high or low is swept, price closes back inside, and the reversal is taken toward the opposite side of the range.",
    howItWorks:
      "The Asia range is marked. Price sweeps one end, closes back inside and the trade is taken toward the middle of the range.",
    chartingProcess:
      "Mark the Asia range.\nWatch for a sweep of the high or the low.\nConfirm a close back inside the range.\nEnter on the first lower high or higher low after the sweep.",
    entryWhere: "After a sweep and a close back inside the range.",
    entryWhy: "A swept extreme leaves the stops of one side of the market exposed.",
    entryCriteria:
      "Asia range is marked.\nOne extreme was swept.\nA candle closed back inside the range.\nA retest in the opposite direction formed.",
    avoidCriteria: "No sweep. Sweep happened in the middle of the session. Range is tiny.",
    skipReasons: "If the range has nothing to sweep, there is no trade.",
    invalidation: "A close beyond the swept extreme.",
    target: "The middle of the range, then the opposite extreme.",
    managementRules: "Stop goes just beyond the swept extreme. Take partial at the range middle.",
    exitCriteria: "Range middle or opposite extreme reached. Stop hit.",
    tradingNotes: "Check the news calendar first — sweeps around a release are traps.",
  },
  {
    key: "trend-continuation",
    name: "Trend Continuation",
    tagline: "Only trade with the trend, only at the pullback.",
    market: "FX",
    timeframe: "H1",
    session: "Any",
    direction: "both",
    status: "testing",
    risk: "Fixed 1%, reduced to 0.5% in a counter-trend market.",
    description:
      "A trend plan. The higher timeframe defines the direction, the entry timeframe defines the pullback, and the trade is taken in the direction of the trend.",
    howItWorks:
      "The H4 trend is marked. On H1, price pulls back into the area of interest and reacts. The trade is taken in the direction of the trend.",
    chartingProcess:
      "Mark the H4 trend with a higher high and higher low structure.\nMark the area of interest.\nWait for the H1 pullback.\nEnter on the reaction from the area.",
    entryWhere: "The pullback into the area of interest on H1.",
    entryWhy: "Pullbacks in an established trend offer a tighter stop than the extension.",
    entryCriteria:
      "H4 trend is clearly defined.\nPrice is in the area of interest.\nAn H1 rejection candle formed.\nThe trade is with the H4 trend.",
    avoidCriteria: "Trend is not defined. Price is chasing far from the area. Counter-trend conditions.",
    skipReasons: "Counter-trend trades are a different plan — do not mix them in.",
    invalidation: "A H1 close beyond the last swing point.",
    target: "3R or the next major level, whichever comes first.",
    managementRules: "Trail behind the last higher low. Never add to the position.",
    exitCriteria: "Target reached. Trend structure broken on H4.",
    tradingNotes: "A trend that is already extended is a trend that needs a pullback, not an entry.",
  },
  {
    key: "news-trader",
    name: "News Trader",
    tagline: "A planned reaction to a scheduled release.",
    market: "FX",
    timeframe: "M5",
    session: "Any",
    direction: "both",
    status: "testing",
    risk: "Fixed 0.5% — reduced risk around scheduled events.",
    description:
      "A news plan. The event is on the calendar, the levels are marked in advance, and the trade is taken on the reaction rather than the spike.",
    howItWorks:
      "The release time is known. Levels are marked before it. The first spike is ignored; the trade is taken when the market accepts the new price.",
    chartingProcess:
      "Check the economic calendar before the session.\nMark the level that matters for the pair.\nMark the levels either side of it.\nWait for the reaction candle.",
    entryWhere: "The retest of the marked level after the release.",
    entryWhy: "The reaction after a release shows which side actually has control.",
    entryCriteria:
      "Event is on the calendar and is high impact.\nLevels were marked before the release.\nThe spread normalised after the spike.\nA reaction candle formed.",
    avoidCriteria: "Event has passed. Levels were not marked in advance. Spread is still wide.",
    skipReasons: "A release with no plan is a coin flip.",
    invalidation: "A close back through the marked level.",
    target: "1R to 1.5R — news moves are fast and often partial.",
    managementRules: "Half the normal risk. No trade in the first minute after the release.",
    exitCriteria: "Target reached. Stop hit. No trade by 30 minutes after the release.",
    tradingNotes: "Check the calendar in the News tab every morning.",
  },
];

export function findPreset(key: string | null | undefined): EdgePreset | null {
  if (!key) return null;
  return EDGE_PRESETS.find((preset) => preset.key === key) ?? null;
}
