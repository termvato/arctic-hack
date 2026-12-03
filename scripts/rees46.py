"""Calibrate the world model's untested assumptions on real recorded purchases (REES46 cosmetics shop, Oct 2019).

Per product: views = sessions that viewed it, buys = sessions that bought it (same session), price = median price.
Fits: (1) base conversion level, (2) beta-binomial overdispersion kappa across products, (3) price elasticity of
conversion within category (log-log, category fixed effects), (4) kill-rule check: how often a product that converts
well shows 0 buys in its first 3 views. Usage: python3 -I scripts/rees46.py data/rees46/2019-Oct.csv.gz
Data: REES46 Open CDP (https://rees46.com/en/open-cdp), free to use with attribution.
"""
import csv, gzip, json, math, random, sys
from collections import defaultdict

path = sys.argv[1]
views = defaultdict(set); buys = defaultdict(set); prices = defaultdict(list); cat = {}
first_views = defaultdict(list)  # product -> ordered list of sessions in view order (first 50)
with gzip.open(path, "rt", newline="") as f:
    for row in csv.DictReader(f):
        pid = row["product_id"]; s = row["user_session"]; ev = row["event_type"]
        if ev == "view":
            if s not in views[pid]:
                views[pid].add(s)
                if len(first_views[pid]) < 50: first_views[pid].append(s)
            try: prices[pid].append(float(row["price"]))
            except ValueError: pass
            cat[pid] = row["category_id"]
        elif ev == "purchase":
            buys[pid].add(s)

rows = []
for pid, vs in views.items():
    if not prices[pid]: continue
    k = len(buys[pid] & vs); n = len(vs)
    p = sorted(prices[pid])[len(prices[pid]) // 2]
    if p <= 0: continue
    rows.append((pid, n, k, p, cat.get(pid)))
N_all = sum(r[1] for r in rows); K_all = sum(r[2] for r in rows)
print(f"products with views: {len(rows)}; views {N_all}; buys (same session) {K_all}; pooled conversion {100*K_all/N_all:.2f}%")

big = [r for r in rows if r[1] >= 50]
rates = sorted(r[2] / r[1] for r in big)
q = lambda a: rates[int(a * (len(rates) - 1))]
print(f"products with >= 50 views: {len(big)}; per-product conversion p10 {100*q(.1):.2f}% p50 {100*q(.5):.2f}% p90 {100*q(.9):.2f}% p99 {100*q(.99):.2f}%")

# (2) beta-binomial MLE on (k, n) across products, grid over mean m and kappa
def lbeta(a, b): return math.lgamma(a) + math.lgamma(b) - math.lgamma(a + b)
def ll(m, kap):
    a, b = kap * m, kap * (1 - m)
    return sum(lbeta(k + a, n - k + b) - lbeta(a, b) for _, n, k, _, _ in big)
best = None
for m in [x / 1000 for x in range(2, 120, 2)]:
    for kap in [2, 3, 5, 8, 12, 20, 30, 50, 80, 120, 200, 400, 1000, 5000]:
        v = ll(m, kap)
        if best is None or v > best[0]: best = (v, m, kap)
_, m_hat, k_hat = best
for kap in [best[2] / 2, best[2], best[2] * 2]:
    pass
print(f"beta-binomial fit across products: mean {100*m_hat:.2f}%, kappa {k_hat} (our model assumes kappa 30 for repeat views of one product)")

# (3) price elasticity within category: demeaned log conversion on demeaned log price, products with >= 50 views and >= 1 buy
bycat = defaultdict(list)
for pid, n, k, p, c in big:
    bycat[c].append((math.log(p), math.log((k + 0.5) / (n + 1))))
xs, ys = [], []
for c, L in bycat.items():
    if len(L) < 5: continue
    mx = sum(x for x, _ in L) / len(L); my = sum(y for _, y in L) / len(L)
    for x, y in L: xs.append(x - mx); ys.append(y - my)
slope = sum(x * y for x, y in zip(xs, ys)) / sum(x * x for x in xs)
# bootstrap CI
random.seed(1); bs = []
idx = list(range(len(xs)))
for _ in range(300):
    smp = [random.choice(idx) for _ in idx]
    sx = sum(xs[i] * xs[i] for i in smp)
    bs.append(sum(xs[i] * ys[i] for i in smp) / sx)
bs.sort()
print(f"price elasticity of conversion within category (log-log, {len(xs)} products, {sum(1 for L in bycat.values() if len(L) >= 5)} categories): {slope:.2f} [90% {bs[15]:.2f}, {bs[284]:.2f}]")

# by price band
bands = [(0, 3), (3, 6), (6, 10), (10, 20), (20, 40), (40, 1e9)]
for lo, hi in bands:
    L = [r for r in rows if lo <= r[3] < hi]
    n = sum(r[1] for r in L); k = sum(r[2] for r in L)
    if n: print(f"  price ${lo}-{hi if hi < 1e9 else '+'}: {len(L)} products, conversion {100*k/n:.2f}%")

# (4) kill rule: products whose overall conversion is >= 5% (good): how often were their first 3 viewers 0 buyers?
good = [pid for pid, n, k, p, c in big if k / n >= 0.05]
zero3 = sum(1 for pid in good if not any(s in buys[pid] for s in first_views[pid][:3]))
print(f"kill rule '0 buys in first 3 views': {len(good)} products convert >= 5%; {100*zero3/max(1,len(good)):.0f}% of them would have been killed")

json.dump({"products": len(rows), "views": N_all, "buys": K_all, "pooled_conversion": K_all / N_all,
           "median_product_conversion": q(.5), "bb_mean": m_hat, "bb_kappa": k_hat, "elasticity": slope,
           "elasticity_ci90": [bs[15], bs[284]], "kill_rule_false_kill_rate": zero3 / max(1, len(good))},
          open("data/rees46/fit.json", "w"), indent=1)
print("wrote data/rees46/fit.json")
