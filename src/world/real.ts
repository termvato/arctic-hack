// Real-shopper scale. Agent buyers are 10-25x more eager than people, so their buy rates are not a forecast.
// REES46 Open CDP (cosmetics shop, Oct 2019, free with attribution): 1,605,671 product views in real sessions,
// 45,857 same-session purchases. Fitted by scripts/rees46.py (data/rees46/fit.json).
export const REAL = { views: 1_605_671, conversion: 0.0286, kappa: 80, elasticity: -0.25 };

const logit = (p: number) => Math.log(p / (1 - p));
const clamp = (p: number) => Math.min(0.98, Math.max(0.02, p));

/** Expected real-shopper buy rate for a product. The level comes from real sessions (REAL.conversion); the product's
 *  position comes from our agents: its odds of a sale against the average agent odds. `k` of `n` agent visits bought;
 *  `agentMean` is the pooled agent buy rate. Few visits shrink towards the average (4 pseudo-visits).
 *  Assumption (untested): what agents prefer, people prefer too. Only the level is measured on people. */
export function realRate(k: number, n: number, agentMean: number): number {
  const m = clamp(agentMean);
  const rate = clamp((k + 4 * m) / (n + 4));
  return 1 / (1 + Math.exp(-(logit(REAL.conversion) + logit(rate) - logit(m))));
}
