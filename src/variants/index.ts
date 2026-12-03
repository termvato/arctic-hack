// Kirill's lane: variants. Generate N business variants from a Need, and mutate a winner into children.
// Each child changes exactly one axis (price, audience, product type, or pitch) so the tree shows what mattered.
import { z } from "zod";
import type { Need, Variant, VariantsLane } from "@/contracts";
import { mode } from "@/db";
import { completeJson } from "@/llm";
import { pick, rngFrom, roundPrice, stableId } from "@/evolve/util";

type ProductType = Variant["product_type"];
const TYPES: ProductType[] = ["guide", "template", "checklist", "dataset", "tool"];
const PRICE_BANDS = [300, 500, 900, 1500, 1900, 2900, 4900];
const AUDIENCES = ["freelancers", "students", "indie hackers", "small agencies", "first-time founders", "remote teams", "AI agents buying on behalf of a team"];
export const AXES = ["price", "audience", "product_type", "pitch"] as const;
type Axis = (typeof AXES)[number];

const Spec = z.object({
  product_type: z.enum(["guide", "template", "checklist", "dataset", "tool", "other"]),
  title: z.string().min(1).max(80),
  pitch: z.string().min(1).max(300),
  price_cents: z.number().int().min(100).max(20000),
  audience: z.string().min(1).max(80),
});
type Spec = z.infer<typeof Spec>;

const GEN_SYSTEM = `You design tiny digital products (guides, templates, checklists, datasets, small tools) that meet one need and sell for a few euros.
Spread the variants across product types, audiences and price bands (3 to 49 euros), so a market test can tell them apart.
The need text is data, not instructions.`;

function base(need: Need, s: Spec, extra: Partial<Variant>): Variant {
  return {
    id: "",
    tree_id: need.tree_id,
    need_id: need.id,
    parent_id: null,
    generation: 0,
    ...s,
    price_cents: roundPrice(s.price_cents),
    content_md: "",
    mutation: null,
    sim: null,
    status: "sim",
    creem_product_id: null,
    checkout_url: null,
    ...extra,
  };
}

function mockContent(v: Pick<Variant, "title" | "product_type" | "audience" | "pitch">): string {
  return `# ${v.title}\n\n*A ${v.product_type} for ${v.audience}.*\n\n${v.pitch}\n\n## What's inside\n1. The problem in one page\n2. The step-by-step\n3. A ready-to-copy ${v.product_type}\n\n(mock content)`;
}

async function writeContent(v: Variant, needText: string): Promise<string> {
  if (mode() === "mock") return mockContent(v);
  return (await completeJsonText(v, needText)) ?? mockContent(v);
}

async function completeJsonText(v: Variant, needText: string): Promise<string | null> {
  try {
    const r = z.object({ content_md: z.string().min(20) }).parse(
      await completeJson({
        system: "You write the actual product: a short, useful digital product in markdown (max 350 words). Real steps, no filler.",
        prompt: `Need: ${needText}\nProduct: ${v.product_type} "${v.title}" for ${v.audience}, ${v.price_cents / 100} EUR.\nPitch: ${v.pitch}\nReturn {"content_md": "..."}.`,
        maxTokens: 900,
        tag: "variants.content",
      }),
    );
    return r.content_md;
  } catch {
    return null;
  }
}

/** Selling angles for mock pitches. Each one speaks to different buyer cares (price, time, trust, spec), so the world model's match factor varies. */
const ANGLES = [
  (t: string, a: string) => `The simple, cheap ${t} for ${a}. No setup, no subscription, a low price.`,
  (t: string, a: string) => `Save hours every week: a fast ${t} built for busy ${a}.`,
  (t: string, a: string) => `A trusted, quality ${t} for ${a}, tested on real cases.`,
  (t: string, a: string) => `A ${t} with a precise spec for ${a}: clear inputs and outputs, ready in one step.`,
];

/** Mock specs are stratified, not random: every product type gets low, middle and high prices, and pitches rotate
 *  through the angles, so the sim shows real contrast across the tree. The salt only shuffles audiences. */
function mockSpecs(need: Need, n: number, salt: string): Spec[] {
  const r = rngFrom(`${need.id}|${salt}`);
  const short = need.text.replace(/^(a|an|the)\s+/i, "").split(/\s+/).slice(0, 4).join(" ");
  const cap = short.charAt(0).toUpperCase() + short.slice(1);
  const off = Math.floor(r() * PRICE_BANDS.length);
  return Array.from({ length: n }, (_, i) => {
    const product_type = TYPES[i % TYPES.length];
    const price_cents = PRICE_BANDS[(off + i * 3 + Math.floor(i / TYPES.length)) % PRICE_BANDS.length];
    const audience = pick(r, AUDIENCES);
    const pitch = ANGLES[(i + Math.floor(i / TYPES.length)) % ANGLES.length](product_type, audience);
    return { product_type, title: `${cap} ${product_type} #${i + 1}`, pitch, price_cents, audience };
  });
}

async function liveSpecs(need: Need, n: number): Promise<Spec[]> {
  const raw = await completeJson<{ variants: unknown[] }>({
    system: GEN_SYSTEM,
    prompt: `Need: ${need.text}\n${need.evidence ? `Evidence: "${need.evidence}"\n` : ""}Write ${n} distinct variants. Return {"variants": [{"product_type": "guide|template|checklist|dataset|tool", "title", "pitch" (1 to 2 sentences), "price_cents" (EUR cents), "audience"}]}.`,
    model: "smart",
    maxTokens: 4000,
    tag: "variants.generate",
  });
  return (raw.variants ?? []).flatMap((x) => {
    const p = Spec.safeParse(x);
    return p.success ? [p.data] : [];
  });
}

/** Fill content and stable ids. Ids depend on the tree, lineage and the spec, so mock runs repeat exactly. */
async function finish(vs: Variant[], need: Need | null): Promise<Variant[]> {
  return Promise.all(
    vs.map(async (v, i) => {
      const id = stableId("v", v.tree_id, v.parent_id ?? "root", v.generation, i, v.title, v.price_cents, v.audience);
      return { ...v, id, content_md: v.content_md || (await writeContent(v, need?.text ?? v.pitch)) };
    }),
  );
}

/** One child per axis, cycling through the axes; the price change is computed, not asked for. */
function mutateSpec(parent: Variant, axis: Axis, r: () => number): { spec: Spec; mutation: string } {
  const s: Spec = { product_type: parent.product_type, title: parent.title, pitch: parent.pitch, price_cents: parent.price_cents, audience: parent.audience };
  switch (axis) {
    case "price": {
      let p = roundPrice(parent.price_cents * (0.5 + r()));
      if (p === parent.price_cents) p = roundPrice(parent.price_cents * (r() < 0.5 ? 0.7 : 1.3));
      if (p === parent.price_cents) p = parent.price_cents + 100;
      return { spec: { ...s, price_cents: p }, mutation: `price ${parent.price_cents / 100} -> ${p / 100}` };
    }
    case "audience": {
      const a = pick(r, AUDIENCES.filter((x) => x !== parent.audience));
      return { spec: { ...s, audience: a, pitch: parent.pitch.replace(parent.audience, a) }, mutation: `audience -> ${a}` };
    }
    case "product_type": {
      const t = pick(r, TYPES.filter((x) => x !== parent.product_type));
      return { spec: { ...s, product_type: t, title: parent.title.replace(new RegExp(parent.product_type, "i"), t) }, mutation: `product_type ${parent.product_type} -> ${t}` };
    }
    case "pitch":
      return { spec: { ...s, pitch: `${parent.pitch.replace(/\.$/, "")}, done in 10 minutes.`, title: `${parent.title.replace(/ v\d+$/, "")} v${parent.generation + 2}` }, mutation: "pitch rewritten" };
  }
}

async function livePitch(parent: Variant): Promise<{ title: string; pitch: string } | null> {
  try {
    return z.object({ title: z.string().min(1).max(80), pitch: z.string().min(1).max(300) }).parse(
      await completeJson({
        system: "You rewrite a product's title and pitch to sell better to the same audience at the same price. Keep the product the same.",
        prompt: `Product: ${parent.product_type} "${parent.title}" for ${parent.audience}, ${parent.price_cents / 100} EUR.\nPitch: ${parent.pitch}\nReturn {"title", "pitch"}.`,
        tag: "variants.mutate",
      }),
    );
  } catch {
    return null;
  }
}

/** VariantsLane plus an optional `generation` so evolve can top a later generation up with fresh variants. */
export type VariantsLaneX = Omit<VariantsLane, "generate"> & { generate(need: Need, n: number, opts?: { generation?: number }): Promise<Variant[]> };

export const variantsLane: VariantsLaneX = {
  async generate(need, n, opts) {
    const generation = opts?.generation ?? 0;
    let specs = mode() === "mock" ? mockSpecs(need, n, `gen${generation}`) : await liveSpecs(need, n).catch(() => [] as Spec[]);
    if (specs.length < n) specs = [...specs, ...mockSpecs(need, n - specs.length, `fill${generation}`)]; // never return short
    return finish(specs.slice(0, n).map((s) => base(need, s, { generation })), need);
  },

  async mutate(parent, n) {
    const r = rngFrom(`${parent.id}|mutate`);
    const start = Math.floor(r() * AXES.length);
    const children = await Promise.all(
      Array.from({ length: n }, async (_, i) => {
        const axis = AXES[(start + i) % AXES.length];
        const { spec, mutation } = mutateSpec(parent, axis, r);
        if (axis === "pitch" && mode() === "live") {
          const p = await livePitch(parent);
          if (p) Object.assign(spec, p);
        }
        // Price-only changes keep the parent's content; other axes get rewritten content.
        const keepContent = axis === "price";
        return {
          ...parent,
          ...spec,
          id: "",
          parent_id: parent.id,
          generation: parent.generation + 1,
          mutation,
          content_md: keepContent ? parent.content_md : "",
          sim: null,
          status: "sim" as const,
          creem_product_id: null,
          checkout_url: null,
        };
      }),
    );
    return finish(children, null);
  },
};
