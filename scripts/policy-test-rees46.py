"""Test Primordial's launch-and-kill policies on REAL purchase data (REES46, 1.6M sessions).
Each trial: 24 real products from one category form the pool (like 24 variants). Each round, buyer visits are split over
the live shelf; a visit buys with that product's REAL measured conversion (sales/visitors in Oct 2019).
Policies (what the app did, or does now):
  old_kill   5 live, kill after >= 3 visits with 0 sales (the rule before PR #20), refill at random
  post_kill  5 live, kill when P(rate < half the best) > 0.9 (PR #20), refill at random
  thompson   the model decides: Thompson draws give P(revenue-best) for all 24; launch the fewest covering 90%, at most 5 (now)
  random     5 at random, never changed (no learning)
  oracle     always the single best product (upper bound)
Score: revenue per visit as % of the oracle; and whether the policy's final top product is truly in the category's top 3.
Usage: python3 -I scripts/policy-test-rees46.py [visits_per_round] [rounds] [trials]"""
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

def betadraw(rng, a, b): return rng.betavariate(a, b)

def run(policy, pool, rng):
    rate = [p["k"] / p["n"] for p in pool]; price = [p["price"] for p in pool]
    n = [0] * 24; k = [0] * 24; dead = set(); rev = 0.0
    live = rng.sample(range(24), 5)
    best_idx = max(range(24), key=lambda i: rate[i] * price[i])
    for _ in range(R):
        if policy == "oracle": live = [best_idx]
        if policy == "thompson":
            wins = [0] * 24
            for _ in range(400):
                d = [price[i] * betadraw(rng, M0 * K0 + k[i], (1 - M0) * K0 + n[i] - k[i]) for i in range(24)]
                wins[max(range(24), key=lambda i: d[i])] += 1
            order = sorted(range(24), key=lambda i: -wins[i])
            acc, m = 0, 0
            while acc < 0.9 * 400 and m < 24: acc += wins[order[m]]; m += 1
            live = order[:max(2, min(5, m))]
        if not live: live = [rng.choice([x for x in range(24) if x not in dead] or list(range(24)))]  # everything killed: relaunch one
        for j in range(V):
            i = live[j % len(live)]
            n[i] += 1
            if rng.random() < rate[i]: k[i] += 1; rev += price[i]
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
    final = max(range(24), key=lambda i: (M0 * K0 + k[i]) / (K0 + n[i]) * price[i]) if policy != "oracle" else best_idx
    top3 = sorted(range(24), key=lambda i: -rate[i] * price[i])[:3]
    return rev / (V * R), final in top3

res = defaultdict(lambda: [0.0, 0, 0.0])
rng = random.Random(1)
for t in range(T):
    pool = rng.sample(bycat[rng.choice(cats)], 24)
    for pol in ["oracle", "random", "old_kill", "post_kill", "thompson"]:
        r, hit = run(pol, pool, random.Random(t * 7 + len(pol)))
        res[pol][0] += r; res[pol][1] += hit
o = res["oracle"][0]
print(f"{T} trials, {V} visits per round, {R} rounds; {len(cats)} real categories; products' real conversion")
for pol in ["random", "old_kill", "post_kill", "thompson", "oracle"]:
    print(f"  {pol:10s} revenue {100*res[pol][0]/o:5.1f}% of oracle   final pick in true top 3: {100*res[pol][1]/T:5.1f}%")
