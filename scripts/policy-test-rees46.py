"""Test Primordial's launch-and-kill policies on REAL purchase data (REES46, 1.6M sessions).
Each trial: 24 real products from one category form the pool (like 24 variants). Each round, buyer visits are split over
the live shelf; a visit buys with that product's REAL measured conversion (sales/visitors in Oct 2019).
Policies (what the app did, or does now):
  old_kill   5 live, kill after >= 3 visits with 0 sales (the rule before PR #20), refill at random
  post_kill  5 live, kill when P(rate < half the best) > 0.9 (PR #20), refill at random
  thompson   the model decides: Thompson draws give P(revenue-best) for all 24; launch the fewest covering 90%, at most 5 (now)
  random     5 at random, never changed (no learning)
  ab_test    a proper A/B test (explore then commit): split visits evenly over all 24 for the first AB_FRAC of the budget,
             then put every visit on the best one seen. AB_FRAC is tuned in hindsight to the best of 10/20/30/50% (favours A/B).
  spend_kill practitioner rule from dropshipping guides: 5 live; kill a product after 2x the visits one sale should take
             (2 / 2.86% = 70 visits) with no sale; refill at random
  top_price  price-aware, no learning: launch the 5 most expensive, even split, never changed
  thompson_prop  as thompson, but visits go to products in proportion to P(revenue-best) (no 2-5 shelf, no even split)
  thompson_sharp thompson_prop with posterior reshaping (Chapelle & Li 2011): Beta parameters multiplied by SHARP = 4,
             so the draws are tighter and fewer visits go to exploring. SHARP tuned on cosmetics Oct only.
  thompson_pooled_sharp  thompson_sharp plus an empirical-Bayes prior mean: instead of the fixed cosmetics rate M0, the prior
             mean is the trial's own pooled rate so far, (M0*KH + all sales) / (KH + all visits). Uses prices and its own
             observed sales only. Its final pick uses the same pooled prior. Notes: docs/LAUNCH_RULE.md
  oracle     always the single best product (upper bound)
Score: revenue per visit as % of the oracle; and whether the policy's final top product is truly in the category's top 3.
Usage: python3 -I scripts/policy-test-rees46.py [visits_per_round] [rounds] [trials] [products.json]"""
import json, random, sys
from collections import defaultdict
V = int(sys.argv[1]) if len(sys.argv) > 1 else 40
R = int(sys.argv[2]) if len(sys.argv) > 2 else 10
T = int(sys.argv[3]) if len(sys.argv) > 3 else 400
P = json.load(open(sys.argv[4] if len(sys.argv) > 4 else "data/rees46/products.json"))
bycat = defaultdict(list)
for p in P: bycat[p["cat"]].append(p)
cats = [c for c, L in bycat.items() if len(L) >= 24]
M0, K0 = 0.0286, 80  # pooled real conversion and spread (scripts/rees46.py): the prior, same for every product
SHARP = 4  # posterior reshaping: tuned on cosmetics Oct only (grid 1,2,3,4,6,8,12); Nov and the second shop are held out
KH = 80    # weight (in visits) of M0 in the pooled prior mean; set equal to K0, not tuned
TS = ("thompson", "thompson_prop", "thompson_sharp", "thompson_pooled_sharp")

def betadraw(rng, a, b): return rng.betavariate(a, b)

def run(policy, pool, rng):
    rate = [p["k"] / p["n"] for p in pool]; price = [p["price"] for p in pool]
    n = [0] * 24; k = [0] * 24; dead = set(); rev = 0.0
    live = rng.sample(range(24), 5)
    best_idx = max(range(24), key=lambda i: rate[i] * price[i])
    if policy.startswith("ab_"): live = list(range(24))
    if policy == "top_price": live = sorted(range(24), key=lambda i: -price[i])[:5]
    sharp = SHARP if policy in ("thompson_sharp", "thompson_pooled_sharp") else 1
    m0 = M0
    for _r in range(R):
        if policy == "oracle": live = [best_idx]
        if policy in TS:
            if policy == "thompson_pooled_sharp": m0 = (M0 * KH + sum(k)) / (KH + sum(n))  # empirical-Bayes prior mean from this trial's own sales
            wins = [0] * 24
            for _ in range(400):
                d = [price[i] * betadraw(rng, sharp * (m0 * K0 + k[i]), sharp * ((1 - m0) * K0 + n[i] - k[i])) for i in range(24)]
                wins[max(range(24), key=lambda i: d[i])] += 1
            order = sorted(range(24), key=lambda i: -wins[i])
            acc, m = 0, 0
            while acc < 0.9 * 400 and m < 24: acc += wins[order[m]]; m += 1
            live = order[:max(2, min(5, m))]
            if policy != "thompson": live = rng.choices(range(24), weights=wins, k=V)  # visits in proportion to P(best), no even split
        if not live: live = [rng.choice([x for x in range(24) if x not in dead] or list(range(24)))]  # everything killed: relaunch one
        for j in range(V):
            i = live[j % len(live)]
            n[i] += 1
            if rng.random() < rate[i]: k[i] += 1; rev += price[i]
        if policy == "spend_kill":
            for i in list(live):
                if k[i] == 0 and n[i] >= 70:
                    dead.add(i); live.remove(i)
                    fresh = [x for x in range(24) if x not in dead and x not in live]
                    if fresh: live.append(rng.choice(fresh))
        if policy.startswith("ab_"):
            frac = int(policy[3:]) / 100
            if (_r + 1) >= frac * R: live = [max(range(24), key=lambda i: (k[i] / n[i] if n[i] else 0) * price[i])]
        if policy in ("old_kill", "post_kill"):
            mean = {i: (M0 * K0 + k[i]) / (K0 + n[i]) for i in live}
            best = max(mean.values())
            for i in list(live):
                if policy == "old_kill": kill = n[i] >= 3 and k[i] == 0
                else:
                    a, b = 1 + k[i], 1 + n[i] - k[i]  # PR #20 uses the model posterior; flat prior here
                    kill = n[i] >= 3 and mean[i] < best and sum(betadraw(rng, a, b) < 0.5 * best for _ in range(300)) / 300 > 0.9
                if kill:
                    dead.add(i); live.remove(i)
                    fresh = [x for x in range(24) if x not in dead and x not in live]
                    if fresh: live.append(rng.choice(fresh))
    if policy == "thompson_pooled_sharp": m0 = (M0 * KH + sum(k)) / (KH + sum(n))  # final pick with the rule's own prior
    final = max(range(24), key=lambda i: (m0 * K0 + k[i]) / (K0 + n[i]) * price[i]) if policy != "oracle" else best_idx
    top3 = sorted(range(24), key=lambda i: -rate[i] * price[i])[:3]
    return rev / (V * R), final in top3

POLS = ["oracle", "random", "top_price", "old_kill", "post_kill", "spend_kill", "ab_10", "ab_20", "ab_30", "ab_50", "thompson", "thompson_prop",
        "thompson_sharp", "thompson_pooled_sharp"]
res = defaultdict(lambda: [0.0, 0, 0.0])
rng = random.Random(1)
for t in range(T):
    pool = rng.sample(bycat[rng.choice(cats)], 24)
    for pol in POLS:
        r, hit = run(pol, pool, random.Random(t * 7 + len(pol)))
        res[pol][0] += r; res[pol][1] += hit
o = res["oracle"][0]
print(f"{T} trials, {V} visits per round, {R} rounds; {len(cats)} real categories; products' real conversion")
for pol in POLS[1:] + ["oracle"]:
    print(f"  {pol:21s} revenue {100*res[pol][0]/o:5.1f}% of oracle   final pick in true top 3: {100*res[pol][1]/T:5.1f}%")
