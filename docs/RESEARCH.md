# Research: agent markets, human markets, and what the market twin can claim

3 Dec 2026. Answers the founder's question: "Is this for agentic markets, agents buying? Can we simulate human buying?"
Sources with links and quotes are in the table at the end. Primordial numbers come from the repo, not the papers.

## Where we stand

- Agent buyers on four models pay through CREEM test-mode checkout; test-mode orders update the market twin (200 candidate demand curves).
- Each curve's buy probability is buyer-type share × interest × affinity × P(log-normal WTP ≥ price) × fit (`predict`, `src/world/index.ts`): an S-curve in log price.
- Agent buyers buy 22-34% of visits. On the SO-101 dataset they bought 86% at €9 and 86% at €49 (`docs/hack/DECISIONS.md`).
- Recorded human sessions (REES46 cosmetics shop, Oct 2019) convert at 2.86%, with a within-category price elasticity of conversion of −0.25 (`REAL` in `src/world/real.ts`).

## A. Do LLM personas buy like people?

Partly: directions and rankings more often than levels.

- **Shape, not level.** Horton finds LLM agents give "qualitatively similar results" to classic experiments. Argyle et al. show that conditioning on real backstories reproduces subgroup response patterns ("algorithmic fidelity"). Both concern patterns, not purchase rates.
- **WTP is unreliable.** Brand, Israeli and Ngwe (2026 revision): LLM willingness to pay is "sometimes comparable to estimates from human studies, but often inaccurate and in some cases wrong-signed". Fine-tuning on same-category human surveys helps; new categories do not.
- **Price tests are confounded.** Gui and Toubia: changing the prompt price also shifts assumed buyer and competitor traits, giving "implausible demand curves" against a 40-product human experiment. Fix: reveal the design ("unblinding").
- **LLMs overstate WTP.** Reusens et al. find LLMs "tend to overestimate human WTP overall".
- **Elicitation matters.** Maier et al.: free text mapped to a scale reaches "90% of human test–retest reliability" for purchase intent (intent, not purchase).
- **Shopper agents have their own biases.** ACES (Allouah et al.): "strong position biases", demand concentrated on "modal" products, and price sensitivities that "vary sharply across models". ABxLab (Cherep et al.): biases "exceed human susceptibility across all measured dimensions". PriceBench (Kireyev): price sensitivity "spans more than an order of magnitude" across 28 LLMs. Magentic Marketplace (Bansal et al.): "severe first-proposal bias".

## B. Agents buying is its own market

- **Payment rails exist:** OpenAI and Stripe's Agentic Commerce Protocol, Google's AP2 (60+ partners), Mastercard Agent Pay, Visa's Trusted Agent Protocol. CREEM's Agentic Marketplace is "where AI agents shop", with owner-set spending limits.
- **Traffic is growing, but it is mostly humans.** Adobe: on Cyber Monday 2026, AI traffic to US retail sites rose 91% year on year and "converted 72% better". That is people clicking AI links, not agents paying.
- **Agent demand must be measured per model.** PriceBench: "measured per LLM, not inferred". ACES: model updates "can drastically reshuffle market shares".

In an agent market, agent buyers are the target population, not a stand-in (`docs/hack/DECISIONS.md`, 15:05).

## C. Human demand priors

- **Conversion:** 2.86% in our REES46 data. Dynamic Yield's benchmark gives 2.68% globally, from 0.69% (luxury) to 5.38% (beauty).
- **Price elasticity:** Bijmolt et al.'s meta-analysis of 1,851 elasticities averages −2.62 (sales, including brand switching). Our REES46 −0.25 is within-category conversion. Category ranges: UNVERIFIED.
- **Charm pricing:** Anderson and Simester: $9 endings raised demand in all three field experiments. Thomas and Morwitz: the effect appears only when the left digit changes. Strulov-Shlain: a one-cent rise from .99 acts like "more than a twenty-cent increase". Effect size for our products: UNVERIFIED.
- **Price signals quality:** Rao and Monroe's meta-analysis finds a positive, significant price–perceived-quality link.

## D. Recommendations (ranked)

### 1. Make the human estimate honest

1. **Keep two outputs:** "Agent market: measured" (test-mode orders) and "Human market: modelled" (calibrated estimate). Never mix them.
2. **Calibrate the level.** `realRate()` already shifts agent log-odds to 2.86%. Use Dynamic Yield's category rate when one matches, labelled `cited`.
3. **Calibrate the price slope too.** Agent price response is near flat (86% at €9 and €49). For humans use the REES46 −0.25 elasticity (WTP σ ≈ 1.6, `docs/hack/REVIEW.md` A1).
4. **Test the ranking transfer** (untested in `realRate()`): run agent buyers on the 12 REES46 smartphones in `src/components/challengeData.ts` and compare with recorded k/n.
5. **Reduce simulation artefacts.** Shuffle feed order and log position (ACES, Magentic). Unblind price tests (Gui and Toubia). Report results per engine (PriceBench). Try free-text elicitation for `p_buy` (Maier et al.).
6. **Add human data when it exists:** PPI++ (`docs/PREDICTION_METHODS.md` §2.3).

### 2. Claims

| We can claim | We cannot claim |
|---|---|
| Agent buyers on four models bought through CREEM test-mode checkout, and test-mode orders updated the market twin | A human demand forecast or human sales |
| The market twin predicts agent buy rates and learns from test-mode orders | Human price elasticity measured from agents |
| A human-level estimate scaled to 2.86% recorded conversion, labelled `modelled` | That agents rank products the way people do (untested) |

### 3. Positioning

Primordial is built for agent markets first: agent buyers are the customers there, and their choices can only be measured by running agents, which is what our test-mode pilots do. For human markets it gives a calibrated estimate, anchored to recorded human conversion and price response, never a forecast from agents alone.

## Sources

"Verified" means I opened the link on 3 Dec 2026 and read the quoted text (abstract, or full text where noted).

| # | Authors (year) | Title, venue | Link | Finding used | Verified |
|---|---|---|---|---|---|
| 1 | Brand, Israeli, Ngwe (2023, rev. 2026) | Using LLMs for Market Research, HBS WP 23-062 | [HBS pdf](https://www.hbs.edu/ris/Publication%20Files/23-062_1f58623a-ee21-44b9-a262-276047bc5543.pdf), [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4395751) | WTP "sometimes comparable... often inaccurate and in some cases wrong-signed"; "supplement to—not a substitute for—human studies" | Yes (abstract) |
| 2 | Horton; Filippas, Manning (2023) | LLMs as Simulated Economic Agents: Homo Silicus?, NBER WP 31122 | [NBER](https://www.nber.org/papers/w31122), [arXiv](https://arxiv.org/abs/2301.07543) | "qualitatively similar results to the original" | Yes |
| 3 | Argyle, Busby, Fulda, Gubler, Rytting, Wingate (2023) | Out of One, Many, Political Analysis 31:337-351 | [doi](https://doi.org/10.1017/pan.2023.2) | conditioning "will cause it to accurately emulate response distributions from a wide variety of human subgroups" | Yes |
| 4 | Gui, Toubia (2023, rev. 2025) | The Challenge of Using LLMs to Simulate Human Behavior, Columbia WP / arXiv | [arXiv](https://arxiv.org/abs/2312.15524) | price changes shift unspecified covariates and generate "implausible demand curves"; fix by unblinding | Yes |
| 5 | Reusens, Goethals, Calders, Martens (2026) | Would a LLM Pay Extra for a View?, Expert Systems with Applications | [arXiv](https://arxiv.org/abs/2602.09802) | LLMs "tend to overestimate human WTP overall" | Yes (abstract) |
| 6 | Maier et al. (2025) | LLMs Reproduce Human Purchase Intent via Semantic Similarity Elicitation, arXiv | [arXiv](https://arxiv.org/abs/2510.08338) | "90% of human test–retest reliability", KS similarity > 0.85 | Yes (abstract) |
| 7 | Allouah, Besbes, Figueroa, Kanoria, Kumar (2025) | What Is Your AI Agent Buying? (ACES), arXiv | [arXiv](https://arxiv.org/abs/2508.02630) | "strong position biases"; price sensitivities "vary sharply across models" | Yes (full text) |
| 8 | Cherep, Ma, Xu, Shaked, Maes, Singh (2025) | A Framework for Studying AI Agent Behavior (ABxLab), arXiv | [arXiv](https://arxiv.org/abs/2509.25609) | biases "exceed human susceptibility across all measured dimensions" | Yes |
| 9 | Kireyev (2026) | PriceBench, EMNLP Industry | [ACL](https://aclanthology.org/2026.emnlp-industry.57.pdf) | price sensitivity "spans more than an order of magnitude"; "must be measured per LLM, not inferred" | Yes (abstract) |
| 10 | Bansal et al. (2025) | Magentic Marketplace, Microsoft / arXiv | [arXiv](https://arxiv.org/abs/2510.25779) | "severe first-proposal bias, creating 10-30x advantages for response speed over quality" | Yes (abstract) |
| 11 | Stripe, OpenAI (2025) | Instant Checkout and Agentic Commerce Protocol | [Stripe](https://stripe.com/newsroom/news/stripe-openai-instant-checkout) | ACP, "an open standard codeveloped with OpenAI" | Yes |
| 12 | Google (2025) | Announcing Agent Payments Protocol (AP2) | [Google Cloud](https://cloud.google.com/blog/products/ai-machine-learning/announcing-agents-to-payments-ap2-protocol) | open protocol with "more than 60 organizations" | Yes |
| 13 | Mastercard (2025) | Mastercard unveils Agent Pay | [Mastercard](https://www.mastercard.com/news/press/2025/april/mastercard-unveils-agent-pay-pioneering-agentic-payments-technology-to-power-commerce-in-the-age-of-ai) | Agentic Tokens for agent payments | Yes |
| 14 | Visa (2025) | Trusted Agent Protocol | [Visa](https://usa.visa.com/about-visa/newsroom/press-releases.releaseId.21716.html) | "more AI agents browse and buy on behalf of consumers" | Yes |
| 15 | CREEM (2026) | Sell to AI Agents (Agentic Marketplace) | [docs](https://docs.creem.io/features/agentic-marketplace) | "where AI agents shop"; owner sets spending limits | Yes |
| 16 | Adobe (2026) | Cyber Monday hits record $15.6B | [Adobe](https://news.adobe.com/news/2026/12/us-cyber-monday-hits-record) | AI traffic +91% YoY; "AI traffic converted 72% better" (link clicks by people) | Yes |
| 17 | Dynamic Yield (rolling) | eCommerce conversion rate benchmarks | [Dynamic Yield](https://marketing.dynamicyield.com/benchmarks/conversion-rate/) | global 2.68%; 0.69% luxury to 5.38% beauty (12-month figures; page updates monthly) | Yes |
| 18 | Bijmolt, van Heerde, Pieters (2005) | New Empirical Generalizations on the Determinants of Price Elasticity, JMR 42(2) | [doi](https://doi.org/10.1509/jmkr.42.2.141.62296) | "the average price elasticity is −2.62" (1,851 elasticities, 81 studies) | Yes (abstract) |
| 19 | Anderson, Simester (2003) | Effects of $9 Price Endings on Retail Sales, QME 1:93-110 | [Springer](https://link.springer.com/article/10.1023/A:1023581927405) | "$9 price ending increased demand in all three experiments" | Yes (abstract); effect size UNVERIFIED |
| 20 | Thomas, Morwitz (2005) | Penny Wise and Pound Foolish, JCR 32(1) | [doi](https://doi.org/10.1086/429600) | the effect occurs "only when the leftmost digits of the prices differ" | Yes (abstract) |
| 21 | Strulov-Shlain (2023) | More Than a Penny's Worth, Review of Economic Studies 90(5) | [doi](https://doi.org/10.1093/restud/rdac082) | one-cent rise from .99 "as if it were more than a twenty-cent increase" | Yes (abstract) |
| 22 | Rao, Monroe (1989) | Effect of Price, Brand Name, and Store Name on Perceived Quality, JMR 26(3) | [SAGE](https://journals.sagepub.com/doi/10.1177/002224378902600309) | price–perceived quality relationship "positive and statistically significant" | Yes (abstract) |
| — | — | Elasticity ranges by product category | — | not found in an open source | UNVERIFIED |
