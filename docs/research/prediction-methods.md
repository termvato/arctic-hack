# Prediction methods brief: world model for Primordial

3 Dec 2026. Scope: `src/world/index.ts` (read at md5 `742cb659…`), its tests (`src/world/world.test.ts`), and the literature. "(unverified)" means I did not read the source, only an abstract or snippet, or that a number is my own choice and still needs a backtest.

## Build these, in order

| # | What | Impact | Min | Exact change in `src/world` |
|---|---|---|---|---|
| 1 | **Beta-binomial likelihood** instead of binomial | Fixes the root cause of collapse: LLM agent buyers are correlated, so 1000 views ≠ 1000 independent draws | 20 | In `update()`, replace `k·log p + (n−k)·log(1−p)` with `logBB(k,n,p,κ)` (§1.1), κ = 30. Add a 10-line `lgamma` (Lanczos). |
| 2 | **Adaptive tempering + MH rejuvenation** in place of kill/clone | No 40–49/50 deaths; particles move toward the truth instead of copying survivors | 45 | Rewrite the body of `update()` after `loglik` (§1.2). Delete `KILL_FRACTION` and the `JITTER` clone path. Keep `died_generation`/`born_generation` semantics so the tests and genealogy UI still pass. |
| 3 | **Wider prior + defensive particles + surprise check** | Targets the "truth outside prior, improves only 7/12" failure | 15 | `samplePrior`: `interest_rate` log-uniform 0.01–0.9, not 0.05–0.4. Draw 10% of twins from a 2×-wider prior. Compute a prior-predictive surprise (§1.3). |
| 4 | **Beta posterior per variant, using the twins as the prior** | Calibrated p_buy and intervals for the 3–20-view variants; feeds #5 | 20 | New `posterior(v)`: moment-match the twin predictive to Beta(κ₀m, κ₀(1−m)), add (k, n−k), cap κ₀ at 20 (§3.2). `score()` returns mean and an 80% interval. |
| 5 | **Launch picker: exploration sampling on revenue per view** | Picks the 5 variants that learn most about which one is best | 25 | New `pickLive(variants, twins)`: q_v = P(v is best by price × p_buy), score q_v(1−q_v), slot 1 is the greedy pick, and at most 2 of the 5 share a product_type (§4). |
| 6 | **One evaluation chart**: log loss per view for prior, naive LLM guess and world model | The judge-facing proof | 40 | `scripts/eval-world.ts` (outside `src/world`), using `predict`/`score` (§5). |
| 7 | **PPI++ interval on the winner's real p_buy** | A valid CI that mixes many Haiku buyers with a few real ones | 30 | `ppiMean(yReal, fReal, fSynth)` in `src/world/ppi.ts` (§2.3). Needs a sim probability for the same persona each real agent buyer used. |
| 8 | **Split-conformal band on p_buy** | A distribution-free band, about 15 lines | 15 | Pool logit residuals from all observed variants and take the ⌈(n+1)(1−α)⌉-th one (§6). |

Items 1–3 fix the filter, 4–5 improve decisions, and 6–8 are for the demo. Together that is about 3.5 h. If time runs short, do 1, 2, 4, 5, 6.

---

## 1. Particle filter degeneracy

### 1.1 Diagnosis (from the code)

- **The likelihood is overconfident.** In the binomial log-likelihood, the gap between two twins grows with n: Δℓ ≈ n·Δp² / (2p(1−p)). At p = 0.05 and n = 1000, a twin that is off by 0.03 loses Δℓ ≈ 9.5, which is a weight of e^-9.5. With 50 particles in a 9-dimensional space, almost nothing lies that close, so 40–49 twins die. The views also violate the independence assumption: they come from one LLM with similar prompts, and LLM shoppers concentrate demand on a few "modal" products ([Allouah et al. 2025, ACES](https://arxiv.org/abs/2508.02630)). A correlated likelihood is the root fix, and tempering is the computational fix.
- **Clones never move.** Jittering by 5% log-sd without an accept step only blurs the survivors. It does not search, and it inflates variance every generation because there is no Liu–West shrinkage.
- **The parameters are only weakly identified.** `interest_rate × aff_type` is a product, and `wtp_scale` and `price_elasticity` trade off against each other. The posterior is a ridge, so proposals must follow the particle covariance.

**Beta-binomial (overdispersed) likelihood:**

log BB(k | n, p, κ) = lnB(k + κp, n − k + κ(1−p)) − lnB(κp, κ(1−p))

The variance is inflated by 1 + (n−1)/(κ+1), so the effective sample size is n_eff ≈ n(κ+1)/(n+κ). With κ = 30, n = 1000 gives n_eff ≈ 30, while n = 10 gives n_eff ≈ 8 and so stays close to binomial. Choose κ by marginal likelihood over observed variants on a grid {10, 30, 100, 300}. Use 30 until there is data. (unverified choice: tune on the backtest.) The related robust-Bayes view is the coarsened posterior, likelihood^ζ with ζ = α/(α+n) ([Miller & Dunson 2019, JASA](https://arxiv.org/abs/1506.06101)). The beta-binomial does the same job per variant.

### 1.2 Algorithm: adaptive tempered SMC with resample-move

This follows tempered SMC ([Del Moral, Doucet & Jasra 2006](https://doi.org/10.1111/j.1467-9868.2006.00553.x)), adaptive steps chosen by ESS bisection ([Beskos, Jasra, Kantas & Thiery 2016](https://arxiv.org/abs/1306.6462); ESS(λ) is monotone, so bisection is safe), resample-move for static parameters ([Chopin 2002](https://doi.org/10.1093/biomet/89.3.539)), and waste-free reuse of MCMC states ([Dau & Chopin 2022](https://arxiv.org/abs/2011.02328)).

`update()` sees only the current round's data, not the history. So the MH target uses the **pre-update cloud as the prior**: a Gaussian in log space with weighted mean μ₀ and covariance Σ₀ (a Liu–West-style kernel approximation). The `WorldLane` interface does not change.

```ts
// θ = log-params (interest_rate in logit), d = 9. ℓ(θ) = Σ_v logBB(k_v, n_v, predict(θ,v), κ)
const N = 50, ESS_FRAC = 0.5, K_MH = 5;
let logw = alive.map(t => Math.log(t.weight));
const [mu0, S0] = weightedMeanCov(thetas, w);     // prior for the MH moves
const ll = thetas.map(loglik);
let beta = 0;
while (beta < 1) {
  // largest δ ≤ 1−β with ESS(logw + δ·ll) ≥ ESS_FRAC·N; 30 bisection steps
  const d = essBisect(logw, ll, 1 - beta, ESS_FRAC * N);
  logw = logw.map((x, i) => x + d * ll[i]); beta += d;
  if (ess(logw) < N / 2) {                         // resample only when ESS < N/2
    const idx = systematicResample(normalize(logw), N);   // keep the existing systematic code
    thetas = idx.map(i => thetas[i]); logw.fill(-Math.log(N));
    // rejuvenate: K random-walk MH steps targeting  N(θ; μ0, S0) · exp(β·ℓ(θ))
    const L = chol(weightedCov(thetas)); let s = 2.38 / Math.sqrt(9);
    for (let k = 0; k < K_MH; k++) {
      let acc = 0;
      thetas = thetas.map((th, i) => {
        const prop = add(th, scale(matVec(L, randn(9)), s));
        const lp = logN(prop, mu0, S0) + beta * loglik(prop) - logN(th, mu0, S0) - beta * llCur[i];
        if (Math.log(r()) < lp) { acc++; return prop; } return th;
      });
      const a = acc / N; s *= a < 0.15 ? 0.5 : a > 0.5 ? 1.5 : 1;   // crude adaptation
    }
    // recompute ll for the moved particles
  }
}
// Bookkeeping for the UI/tests: an index not selected in any resample → died_generation = g;
// a moved copy → new id, born_generation = g. Normalise weights; there are always 50 alive.
```

Cost: 50 particles × 5 MH steps × about 3 temperatures × 5 variants × 5 buyer types is roughly 20k `predict` calls, which takes milliseconds. **N = 50 is a UI choice, not a compute limit.** You can run 1000 internally and persist or show a resample of 50. (inference, not checked against the DB size)

**Cheaper alternative (no MH):** Liu–West regularised resampling ([Liu & West 2001](https://doi.org/10.1007/978-1-4757-3437-9_10)). Set θ̃ᵢ = aθᵢ + (1−a)θ̄ and draw θᵢ' ~ N(θ̃ᵢ, h²Σ), with a = (3δ−1)/(2δ) and h² = 1 − a². With δ = 0.98, a ≈ 0.990 and h ≈ 0.14. This is shrinkage plus jitter that preserves variance. It is better than the current jitter, but it does not climb toward the truth when the truth is outside the cloud. MH does.

### 1.3 Truth outside the prior

- `interest_rate` is capped at 0.4 and `aff` has a median of 1. Claude buyers on a checkout may buy at more than 40%, which no twin can represent. Widen the range to 0.01–0.9.
- Use **defensive mixture** sampling: 10% of particles come from a 2×-sd prior ([Hesterberg 1995](https://doi.org/10.1080/00401706.1995.10484303), unverified). Tempering plus MH can then walk out to the truth.
- Add a **surprise flag**: the prior-predictive tail probability of each observed k under the ensemble, P(K ≥ k) or P(K ≤ k), in the style of [Evans & Moshonov 2006](https://doi.org/10.1214/06-BA117) (unverified). If it is below 0.01 for 2 or more of the 5 variants, rebuild the buyer types with the observed rates in the prompt. That is a "the world model changed its mind" moment for the demo.

## 2. Calibrating LLM-simulated buyers

### 2.1 What the literature says (direction of bias is NOT stable)

- **[Brand, Israeli & Ngwe, "Using LLMs for Market Research" (SSRN 4395751)](https://papers.ssrn.com/abstract=4395751).** The 2023 version found realistic WTP magnitudes for GPT-3.5. The revised abstract (2026) says LLM WTP is "often inaccurate and in some cases wrong-signed" and works as a supplement, not a substitute.
- **[Horton 2023, "Homo silicus"](https://arxiv.org/abs/2301.07543)** and **[Argyle et al. 2023, "Out of One, Many"](https://doi.org/10.1017/pan.2023.2)** are the origins of silicon samples: LLMs reproduce qualitative economic and survey patterns, conditional on the persona.
- **[Reusens et al. 2026](https://arxiv.org/abs/2602.09802).** LLMs **overestimate** human WTP, most of all with expensive options or business personas. Conditioning on a preference for cheap options reduces the gap.
- **[Chen 2026, "Simulated Customers Never Walk Away"](https://arxiv.org/abs/2606.20708).** Across 793 verified-payment conversations, simulators match real buyers but push non-buyers toward purchase: expressed resistance falls from 25.1% to 13.5%. An "you may disengage" instruction cuts marginal bias about 5×, but the gap does not close. **Implication: simulated p_buy is inflated through non-buyers. Add the disengage instruction to the Haiku buyer prompt.**
- **[Gui & Toubia 2023](https://arxiv.org/abs/2312.15524).** Changing the price in a prompt also changes what the LLM infers about the product (confounding). Hold the description fixed and vary only the price. (unverified detail)
- **A NeurIPS 2026 paper, "Can LLMs serve as synthetic respondents for consumer demand estimation?"** ([listing](https://neurips.cc/virtual/2026/169654)), finds attribute rankings flip relative to humans even when aggregate error looks fine. One laptop study puts GPT-3.5 WTP at 64–90% of human values (cited in [Tigre & Souto 2026](https://arxiv.org/abs/2609.13148), unverified). So **learn the bias; do not hard-code its sign.**
- **[Maier et al. 2025, Semantic Similarity Rating](https://arxiv.org/abs/2510.08338).** Mapping free-text answers through embeddings to Likert scales reproduced 57 real purchase-intent surveys at about 90% of test–retest reliability (unverified figure). **[Sun & Zhang 2025, "model belief"](https://arxiv.org/abs/2512.23184):** use the token probability of "buy" instead of a sampled choice. Same expectation, lower variance, about 20× less compute. **Do this for Haiku buyers** by reading `P(yes)` from logprobs, or by averaging K = 5 samples if logprobs are unavailable.

### 2.2 Debiasing: a residual model (the sim-to-real map)

**Sim gives shape, real gives level.** Fit a calibration map across every variant observed so far:

logit p_real(v) = a + b · logit p_sim(v) + c · 1[buyer is agent],  with priors a ~ N(0, 1), b ~ N(1, 0.3²), c ~ N(0, 1)

Fit it by Laplace/MAP using a beta-binomial likelihood on the (k_v, n_v) pairs. With 5 to 15 observed variants, this 2–3-parameter model is all the data supports. Market-research precedents: [Wang, Zhang & Zhang 2024/2025, Marketing Science](https://arxiv.org/abs/2412.19363) debias LLM conjoint data with a small human sample and save 25–80% of the data. [Zhang, …, Chernozhukov et al. 2025, "Agentic Economic Modeling"](https://arxiv.org/abs/2510.25743) fit a bias-correction model on 10% of regions and recover a field-experiment effect of −65 ± 10 bps against a human estimate of −60 ± 8. In the world model, a and b can simply be two more twin parameters, so the filter learns them.

### 2.3 PPI / PPI++ for a valid CI on real p_buy

**Prediction-powered inference** ([Angelopoulos et al. 2023, Science](https://arxiv.org/abs/2301.09633)) and **PPI++** ([Angelopoulos, Duchi & Zrnic 2023](https://arxiv.org/abs/2311.01453)). For one variant v:

- Real buyers i = 1..n, each with persona Xᵢ and outcome Yᵢ ∈ {0,1}. Prediction fᵢ = f(Xᵢ, v) is the Haiku P(buy) **for the same persona** (pairing is what makes PPI work).
- Synthetic personas j = 1..N are drawn from the same persona distribution, with predictions f̃ⱼ.

θ̂_λ = λ·mean(f̃) + mean(Y − λf),   λ̂ = Cov̂(Y, f) / ((1 + n/N)·Var̂(f))

Var̂ = λ²·Var̂(f̃)/N + Var̂(Y − λf)/n,   CI = θ̂ ± z₁₋α/₂·√Var̂

θ̂ is unbiased for any λ. With λ = 0 it is the classical estimate, and λ̂ is never meaningfully worse.

**Caveats.**

1. If f does not vary across real buyers (unknown humans, so f = f̄_v), the rectifier is constant and PPI gives **no gain**. You need the persona-level pairing that agent buyers give us.
2. The gain is roughly a factor of 1/(1−ρ²) in effective n, where ρ = corr(Y, f). [Broska, Howes & van Loon 2025](https://ideas.repec.org/a/sae/somere/v54y2025i3p1074-1109.html) report realistic gains of only about 15% for LLM subjects ([blog](https://statmodeling.stat.columbia.edu/2025/12/19/validating-language-models-as-study-participants-how-its-being-done-why-it-fails-and-what-works-instead/)).
3. With n < 20 the normal CI is shaky. Report a bootstrap percentile CI as well.

Pitch it as **"honest intervals"**, not "free data". [Active inference (Zrnic & Candès 2024)](https://arxiv.org/abs/2403.03208) extends this to choosing which real labels to collect. (unverified fit)

## 3. Small-data demand estimation

### 3.1 Partial pooling

Hierarchical logit:

logit p_v = μ + α_type[v] + β·log(price_v / 900) + u_v,   α ~ N(0, τ_α²), u_v ~ N(0, τ_u²)

The twins already encode this: `aff_type` plays the role of α_type, and elasticity plays the role of β. With 5 variants per generation, **do not add audience effects**, because they are not identified. Enforce diversity across product types at launch instead (§4) so that α_type gets data.

### 3.2 Beta-binomial with the sim as prior (empirical Bayes)

For each variant, take m_v = E_twins[p] and s_v² = Var_twins[p]. Moment-matching gives κ_v = m(1−m)/s² − 1, which you clip to κ₀ ∈ [2, 20] so the sim never outweighs about 20 real views. Then:

p_v | data ~ Beta(κ₀m + k,  κ₀(1−m) + n − k)

Choose the cap by maximising the beta-binomial marginal likelihood over observed variants on a grid {2, 5, 10, 20, 50}. If the sim is good, κ₀ rises; if it is biased, κ₀ falls. That number is itself a demo metric: "the sim is worth X real views".

### 3.3 Price response with 3–20 observations

- **Fit one parameter from real data.** Fit the level (a in §2.2) and take the slope from the sim. Run a **Gabor-Granger** ladder on sim personas ("would you buy at €5/9/14/19/29?") to get the curve's shape, then shift it in logit space to match real k/n.
- **Van Westendorp** (four price questions) gives an acceptable range. Use it to set each buyer type's `wtp_median_cents` and `wtp_spread` from Haiku personas rather than a single LLM guess. Apply the "you may walk away" and "prefers cheap" fixes from §2.1.
- Optimise **revenue per view**, price × p(price), not p_buy. Under logit demand p = σ(a − b·log price), the optimal price satisfies b(1 − p) = 1. Precedent for bandit price testing: [Misra, Schwartz & Abernethy 2019, Marketing Science](https://doi.org/10.1287/mksc.2018.1129).

## 4. Choosing the 5 live variants

- **Thompson sampling** wastes pulls on the incumbent. **Top-two TS** ([Russo 2016/2020](https://arxiv.org/abs/1602.08448)) and **exploration sampling** ([Kasy & Sautmann 2021, Econometrica](https://maxkasy.github.io/home/files/papers/adaptiveexperimentspolicy.pdf)) target *identifying* the best arm. Exploration sampling assigns in proportion to q(1−q), where q = P(arm is best), and beats plain TS in waves, which is exactly our generation structure. **IDS** ([Russo & Van Roy 2014](https://arxiv.org/abs/1403.5556)) trades regret against information. **BALD** ([Houlsby et al. 2011](https://arxiv.org/abs/1112.5745)) on the twins is I(y; θ) = H(E_θ p_v) − E_θ H(p_v), with H the binary entropy, computed exactly over the 50 weighted twins in one line.

**Recommendation (`pickLive`):**

```
for s in 1..2000: draw a twin j ~ w, then p_v ~ Beta posterior (§3.2) around predict(θ_j, v)
R_v^s = price_v · p_v^s;    q_v = mean_s 1[v = argmax R^s]
slot 1: argmax_v E[R_v]                               (exploit; shown in the demo as "best bet")
slots 2–5: highest q_v(1 − q_v) + 0.1·BALD_v/max BALD, with ≤ 2 per product_type
```

Score revenue per view, not p_buy, because a €2 checklist always wins on p_buy alone. The 0.1 BALD weight and the type cap are my choices (unverified). Check them in the sim loop against pure TS by simple regret after 5 generations.

## 5. Evaluation: one chart

**Metric.** Use log loss per view, LL = −(1/Σn) Σ_v [k_v log p̂_v + (n_v − k_v) log(1 − p̂_v)], which is proper and pools tiny n correctly. Report the Brier skill score relative to the prior as well: BSS = 1 − BS_model/BS_prior. Do not use |p̂ − k/n|, the current `error`: with n = 10 its noise floor is about √(p(1−p)/n) ≈ 0.07, larger than the signal.

**Chart.** Plot generations on the x-axis and log loss per view on the y-axis, with three lines: (a) the **prior** twins, (b) a **naive LLM guess** (one prompt: "what % of visitors buy this at €X?"), and (c) the **world model** after the update. Shade each line with a bootstrap band. An inset shows predicted p̂_v (80% interval) against observed k/n (Wilson interval) for every launched variant. With fewer than 30 points this scatter is more honest than a binned reliability diagram. If there is a binned panel, use **CORP** (isotonic/PAV, no bin choice; [Dimitriadis, Gneiting & Jordan 2021, PNAS](https://doi.org/10.1073/pnas.2016191118)).

**Backtest on 19 launches.** The outcome is revenue, not p_buy, because views are unknown. Score:

1. **Pairwise ranking accuracy** over the 171 pairs: does predicted price × p̂ order log-revenue correctly? 0.5 is chance.
2. **Spearman ρ** with a permutation p-value. At n = 19 the 95% CI is about ±0.4, so say that.
3. **Brier on P(revenue above median)**, using rank-based calibration.

**No leakage:** `build(need)` uses Keenable with `as_of = launch_date − 1 day`, and launches run in date order. The model's parametric memory can still leak if the LLM's training cutoff is after July 2026. [Glasserman & Lin 2023](https://arxiv.org/abs/2309.17322) show look-ahead bias in GPT. Run a check: ask the model "do you know product X, and how did it sell?" and drop any launch it recognises. (unverified: Haiku and Claude cutoffs against the launch dates)

## 6. Sharper ideas for technical judges

- **Sim-to-real framing (robotics people).** The twins are **domain randomization** over market physics. The update is **BayesSim-style posterior DR** ([Ramos, Possas & Fox 2019, RSS](https://arxiv.org/abs/1906.01728)): a posterior over simulator parameters from a few real rollouts. §2.2 is a **residual model** on top of the simulator. One slide: "real sales narrow the randomization; the residual absorbs what the sim cannot represent."
- **Conformal band ([Angelopoulos & Bates](https://arxiv.org/abs/2107.07511)).** Take residuals rᵢ = |logit((kᵢ+½)/(nᵢ+1)) − logit p̂ᵢ| over all observed variants. The band is logit p̂ ± r₍⌈(n+1)(1−α)⌉₎. You need n ≥ 4 for α = 0.2 and n ≥ 9 for α = 0.1. **Caveat:** we launch variants we *selected*, which breaks exchangeability. Cite conformal selection ([Jin & Candès 2023](https://arxiv.org/abs/2210.01408), unverified fit) and say so.
- **A persona ensemble as the likelihood.** Each twin is a weighting over 20 Haiku personas, so p_buy(θ) = Σ_persona w_persona(θ)·P_haiku(buy | persona, v), cached once per variant. The filter then learns *which simulated buyers resemble reality*, which is sim-to-real by reweighting. This is like [Park et al. 2024, generative agents of 1,000 people](https://arxiv.org/abs/2411.10109) and the AIPW correction in [Tigre & Souto 2026](https://arxiv.org/abs/2609.13148). It costs 24 × 20 Haiku calls per generation with logprobs, about 1–2 h of work. It is the most "world-model" thing on this list.
- **For a payments company: price as an experiment.** Show the revenue-per-view frontier from §3.3, with the posterior over the optimal price narrowing generation by generation.
- **For a search company:** as_of retrieval is what makes the backtest valid. Show one launch where retrieval without as_of leaks the outcome and the score jumps; that demonstrates why time-travel search matters.

## Sources (all linked inline)

SMC: Del Moral et al. 2006; Beskos et al. 2016; Chopin 2002; Dau & Chopin 2022; Liu & West 2001; Miller & Dunson 2019. LLM buyers: Brand/Israeli/Ngwe; Horton 2023; Argyle 2023; Reusens 2026; Chen 2026; Allouah 2025; Maier 2025; Sun & Zhang 2025; Wang/Zhang/Zhang 2025; AEM 2025; Tigre & Souto 2026. Inference: PPI 2023; PPI++ 2023; Broska 2025; Zrnic & Candès 2024. Bandits: Russo 2020; Kasy & Sautmann 2021; Russo & Van Roy 2014; Houlsby 2011; Misra 2019. Evaluation: Dimitriadis 2021; Glasserman & Lin 2023; Angelopoulos & Bates; Ramos 2019.
