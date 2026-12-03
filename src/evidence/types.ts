// Shapes shared by the evidence pass, the verdict maths and the UI. No imports: safe in the browser.
export const STANCES = ["wants", "served", "complains", "hostile", "irrelevant"] as const;
export type Stance = (typeof STANCES)[number];
export const STANCE_LABEL: Record<Stance, string> = {
  wants: "want this",
  served: "have the problem, already served",
  complains: "complain about existing options",
  hostile: "not interested or hostile",
  irrelevant: "irrelevant",
};
export type Sentiment = { n: number; relevant: number; counts: Record<Stance, number>; shares: Record<Stance, number>; enough: boolean };


export const FEATURES = ["wants", "complains", "served", "hostile", "price_position"] as const;
export type Features = Record<(typeof FEATURES)[number], number>;

export type Fit = {
  n: number;
  generated_at: string;
  /** Leave-one-out rank correlation with what happened, per model. */
  loo: { price: number; world: number; evidence: number; both: number };
  in_sample: { price: number; world: number; naive: number };
  use_evidence: boolean;
  rule: string;
  means: Features;
  sds: Features;
  /** Weights on standardised features, in standard deviations of the outcome rank score. All zero when use_evidence is false. */
  weights: Features;
  /** Class cut points on the world score log(price x p_buy), and how the classes did in the backtest (leave-one-out). */
  cuts: { low: number; high: number };
  /** Lowest and highest launch price in the backtest; the class is not given far outside it. */
  price_range_cents: [number, number];
  record: Record<VerdictClass, { n: number; strong: number; middling: number; weak: number }>;
};
export type VerdictClass = "weak" | "unclear" | "chance";
export type Reason = { text: string; url: string | null; quote: string | null };
export type Verdict = {
  cls: VerdictClass;
  in_range: boolean;
  line: string;
  per_1000: { sales: number; lo: number; hi: number; revenue_cents: number; revenue_lo_cents: number; revenue_hi_cents: number };
  rate: number;
  base: { rate: number; source: string };
  price_factor: number;
  competitor_median_cents: number | null;
  adjustment: number; // log units; 0 when the backtest gave the evidence no weight
  world_score: number | null;
  fail: Reason[];
  work: Reason | null;
};

export type Quoted = { stance: Stance; url: string; quote: string | null };


/** One retrieved page excerpt. Everything here came from Keenable; nothing is generated. */
export type EvidenceItem = { url: string; source: string; date: string | null; title: string; snippet: string; query: string; lens: "demand" | "voices" | "competitors" | "pricing" };
/** An item after sentiment analysis: `quote` is a verbatim span of `snippet` (null when the model's span was not found in it). */
export type RatedItem = EvidenceItem & { stance: Stance; quote: string | null };
export type CompetitorPrice = { cents: number; url: string; source: string; quote: string };
export type Evidence = {
  tree_id: string;
  idea: string;
  price_cents: number;
  /** "live": researched now for this idea. "recorded": a stored example shown in fixture mode, not this idea. "as-of": Time Machine, backtest. */
  origin: "live" | "recorded" | "as-of";
  as_of: string | null;
  gathered_at: string;
  queries: string[];
  items: RatedItem[];
  sentiment: Sentiment;
  competitor: CompetitorPrice[];
  verdict: Verdict;
  backtest: { n: number; loo: Fit["loo"]; in_sample: Fit["in_sample"]; use_evidence: boolean; record: Fit["record"] };
};
