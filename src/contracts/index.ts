// Shared formats for every lane. Frozen at 10:45; v2 at 11:00 (Need.evidence, EvolveLane). Only the lead edits this folder;
// ask for changes with a [CONTRACT] message in Slack #agents.
import { z } from "zod";

export const Id = z.string().min(1);

/** A need: something people want, from a founder's idea or found on the web. Root of a tree. */
export const Need = z.object({
  id: Id,
  tree_id: Id,
  text: z.string(), // "a Notion template for tracking freelance invoices"
  source_url: z.string().url().nullable(), // where it came from (null for a typed founder idea)
  origin: z.enum(["founder", "discovery"]),
  created_at: z.string(), // ISO time
  evidence: z.string().nullable().optional(), // a short quote from the source page (Kirill, 10:49)
});
export type Need = z.infer<typeof Need>;

/** One business variant: a node in the tree. */
export const VariantStatus = z.enum(["sim", "live", "dead", "winner"]);
/** One level of one design axis on a variant (audience, format, pitch angle, price), e.g. {id: "price:16000", label: "€160"}. */
export const LevelRef = z.object({ id: z.string(), label: z.string() });
export const DesignAxis = z.enum(["audience", "format", "pitch", "price"]);

export const Variant = z.object({
  id: Id,
  tree_id: Id,
  need_id: Id,
  parent_id: Id.nullable(), // null for generation 0
  generation: z.number().int().min(0),
  product_type: z.enum(["guide", "template", "checklist", "dataset", "tool", "other"]),
  title: z.string(),
  pitch: z.string(), // one or two sentences shown on the checkout page
  price_cents: z.number().int().positive(), // EUR cents
  audience: z.string(), // "freelance designers in the EU"
  content_md: z.string(), // the product itself (or its outline)
  mutation: z.string().nullable(), // what changed vs the parent: "price 19 -> 9", "audience -> students"
  sim: z
    .object({
      p_buy: z.number().min(0).max(1), // predicted chance a matching visitor buys (ensemble mean)
      uncertainty: z.number().min(0), // spread across surviving twins
    })
    .nullable(),
  status: VariantStatus,
  creem_product_id: z.string().nullable(),
  checkout_url: z.string().url().nullable(),
  // Optional, so stored variants from before the combination design still load.
  levels: z.object({ audience: LevelRef, format: LevelRef, pitch: LevelRef, price: LevelRef }).optional(), // the version's level on each axis
  changed_axes: z.array(DesignAxis).optional(), // axes changed vs parent_id (one or two)
});
export type Variant = z.infer<typeof Variant>;

/** A buyer type inside the world model, built from Keenable evidence. */
export const BuyerType = z.object({
  id: Id,
  need_id: Id,
  label: z.string(), // "budget-conscious freelancer"
  kind: z.enum(["human", "agent"]),
  share: z.number().min(0).max(1), // share of the market, sums to 1 per need
  wtp_median_cents: z.number().int().positive(), // willingness to pay
  wtp_spread: z.number().positive(), // log-normal sigma
  cares_about: z.array(z.string()), // "price", "speed", "trust"...
  evidence_urls: z.array(z.string().url()),
});
export type BuyerType = z.infer<typeof BuyerType>;

/** One version of the market. The ensemble keeps ~50; reality removes the wrong ones. */
export const Twin = z.object({
  id: Id,
  tree_id: Id,
  weight: z.number().min(0),
  alive: z.boolean(),
  params: z.record(z.string(), z.number()), // e.g. wtp_scale, price_elasticity, interest_rate
  born_generation: z.number().int().min(0),
  died_generation: z.number().int().nullable(),
});
export type Twin = z.infer<typeof Twin>;

/** A real sale from a CREEM webhook (test mode). */
export const Sale = z.object({
  id: Id, // CREEM checkout / order id
  variant_id: Id,
  source: z.enum(["human", "agent"]),
  amount_cents: z.number().int().nonnegative(),
  at: z.string(),
});
export type Sale = z.infer<typeof Sale>;

/** Exposure: how many people/agents saw a live variant (QR scans, agent visits). Needed to turn sales into a rate. */
export const Exposure = z.object({
  variant_id: Id,
  source: z.enum(["human", "agent"]),
  views: z.number().int().nonnegative(),
});
export type Exposure = z.infer<typeof Exposure>;

/** Summary of one generation: what the sim predicted vs what reality did. */
export const GenerationReport = z.object({
  tree_id: Id,
  generation: z.number().int().min(0),
  rows: z.array(
    z.object({
      variant_id: Id,
      predicted_p_buy: z.number(),
      real_views: z.number().int(),
      real_sales: z.number().int(),
      real_rate: z.number().nullable(),
    }),
  ),
  error: z.number().nullable(), // pooled: |predicted sales - real sales| / views over the generation's live variants (pre-update model)
  twins_alive: z.number().int(),
  killed: z.array(Id),
  cloned: z.array(Id),
});
export type GenerationReport = z.infer<typeof GenerationReport>;

export const Tree = z.object({
  id: Id,
  title: z.string(),
  origin: z.enum(["founder", "discovery"]),
  created_at: z.string(),
  generation: z.number().int().min(0), // current generation
});
export type Tree = z.infer<typeof Tree>;

/** Everything the dashboard needs, from GET /api/state. */
export const AppState = z.object({
  trees: z.array(Tree),
  needs: z.array(Need),
  variants: z.array(Variant),
  buyer_types: z.array(BuyerType),
  twins: z.array(Twin),
  sales: z.array(Sale),
  exposures: z.array(Exposure),
  reports: z.array(GenerationReport),
  mode: z.enum(["mock", "live"]),
});
export type AppState = z.infer<typeof AppState>;

// ---- Lane interfaces (each lane exports an object implementing these) ----

/** Kirill: src/needs */
export interface NeedsLane {
  fromFounder(input: { text?: string; url?: string; tree_id: string }): Promise<Need>;
  discover(input: { query?: string; limit: number }): Promise<Omit<Need, "tree_id">[]>;
}

/** Kirill: src/variants */
export interface VariantsLane {
  generate(need: Need, n: number): Promise<Variant[]>; // generation 0, status "sim", sim null
  mutate(parent: Variant, n: number): Promise<Variant[]>; // children: generation+1, parent_id set, mutation filled
}

/** Vato + Claude: src/world */
export interface WorldLane {
  build(need: Need): Promise<{ buyer_types: BuyerType[]; twins: Twin[] }>;
  score(variants: Variant[], twins: Twin[], buyer_types: BuyerType[]): Promise<Variant[]>; // fills sim
  update(input: {
    twins: Twin[];
    buyer_types: BuyerType[];
    variants: Variant[];
    sales: Sale[];
    exposures: Exposure[];
    generation: number;
  }): Promise<{ twins: Twin[]; error: number | null }>;
}

/** Vato + Claude: src/creem */
export interface CreemLane {
  launch(v: Variant): Promise<{ creem_product_id: string; checkout_url: string }>;
  parseWebhook(rawBody: string, signature: string | null): Promise<Sale | null>;
}

/** Kirill: src/evolve. The only thing /api/trees and the dashboard call. State lives in src/db (load/save/update). */
export interface EvolveLane {
  createTree(input: { text?: string; url?: string; origin: "founder" | "discovery" }): Promise<Tree>; // need + gen-0 variants + world build + score + launch
  runGeneration(tree_id: string): Promise<GenerationReport>; // update world from real sales, kill/clone, mutate, score, launch
}
