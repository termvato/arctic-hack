"""Analysis of data/paired/decisions.jsonl (written by scripts/paired-model-test.mts). Prints markdown.
Usage: python3 -I scripts/paired-model-analyse.py [arm]   (arm: budget | nobudget, default budget)"""
import json, math, random, sys
from collections import defaultdict

ARM = sys.argv[1] if len(sys.argv) > 1 else "budget"
ENG = ["claude", "deepseek", "kimi", "glm"]
rows = [json.loads(l) for l in open("data/paired/decisions.jsonl") if l.strip()]
# One row per decision key: a stored answer wins over an earlier failed attempt (rate limits were re-run).
_ok = {r["key"]: r for r in rows if r.get("arm") == ARM and not r.get("error")}
errs = list({r["key"]: r for r in rows if r.get("arm") == ARM and r.get("error") and r["key"] not in _ok}.values())
R = list(_ok.values())


def wilson(k, n, z=1.96):
    if n == 0:
        return (0, 0)
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return (max(0, c - h), min(1, c + h))


def pct(k, n):
    lo, hi = wilson(k, n)
    return f"{k}/{n} {100*k/n:.0f}% [{100*lo:.0f}-{100*hi:.0f}]" if n else "-"


def peak(rs, B=2000, seed=1):
    """Revenue-per-visit peak price with a bootstrap interval (resampling decisions within each price)."""
    by = defaultdict(list)
    for r in rs:
        by[r["price_cents"]].append(1 if r["buy"] else 0)
    prices = sorted(by)
    rpv = {p: p / 100 * sum(by[p]) / len(by[p]) for p in prices}
    best = max(prices, key=lambda p: rpv[p])
    rnd = random.Random(seed)
    picks = []
    for _ in range(B):
        b = {p: p / 100 * sum(rnd.choice(by[p]) for _ in by[p]) / len(by[p]) for p in prices}
        picks.append(max(prices, key=lambda p: b[p]))
    picks.sort()
    share = picks.count(best) / B
    return best, rpv[best], picks[int(0.025 * B)], picks[int(0.975 * B)], share, best == prices[-1], rpv


print(f"arm: {ARM}. decisions: {len(R)}, errors excluded: {len(errs)} ({dict((e, sum(1 for r in errs if r['engine']==e)) for e in ENG)})\n")
listings = sorted({r["listing"] for r in R})
for L in listings:
    rs = [r for r in R if r["listing"] == L]
    prices = sorted({r["price_cents"] for r in rs})
    print(f"### {L}: buy rate by price (k/n, %, 95% interval)\n")
    print("| Price | " + " | ".join(ENG) + " | pooled | revenue per visit, pooled |")
    print("|---|" + "---|" * (len(ENG) + 2))
    for p in prices:
        cells = []
        for e in ENG:
            c = [r for r in rs if r["price_cents"] == p and r["engine"] == e]
            cells.append(pct(sum(r["buy"] for r in c), len(c)))
        c = [r for r in rs if r["price_cents"] == p]
        k = sum(r["buy"] for r in c)
        print(f"| €{p/100:g} | " + " | ".join(cells) + f" | {pct(k, len(c))} | €{p/100*k/len(c):.2f} |")
    print(f"\nRevenue-per-visit peak ({L}):\n")
    print("| Model | Peak price | Revenue per visit there | 95% interval of the peak price | Share of resamples at that price | Still rising at top price? |")
    print("|---|---|---|---|---|---|")
    for e in ENG + ["pooled"]:
        c = rs if e == "pooled" else [r for r in rs if r["engine"] == e]
        b, v, lo, hi, sh, top, _ = peak(c)
        print(f"| {e} | €{b/100:g} | €{v:.2f} | €{lo/100:g} to €{hi/100:g} | {100*sh:.0f}% | {'YES' if top else 'no'} |")
    print()

# Paired model differences: same listing, price, role, repeat-averaged.
print("### Paired differences between models (same listing, price and role; buy rate averaged over repeats)\n")
cell = defaultdict(lambda: defaultdict(list))
for r in R:
    cell[(r["listing"], r["price_cents"], r["role"])][r["engine"]].append(1 if r["buy"] else 0)
print("| Pair | Listing | Mean difference in buy rate (first minus second) | Cells where they differ | Sign test p |")
print("|---|---|---|---|---|")


def binom_two_sided(k, n):
    if n == 0:
        return 1.0
    p = sum(math.comb(n, i) for i in range(0, min(k, n - k) + 1)) / 2 ** n
    return min(1.0, 2 * p)


for L in listings + ["all"]:
    for i, a in enumerate(ENG):
        for b in ENG[i + 1:]:
            d = []
            for key, v in cell.items():
                if (L == "all" or key[0] == L) and v.get(a) and v.get(b):
                    d.append(sum(v[a]) / len(v[a]) - sum(v[b]) / len(v[b]))
            pos, neg = sum(1 for x in d if x > 0), sum(1 for x in d if x < 0)
            p = binom_two_sided(min(pos, neg), pos + neg)
            flag = " **" if p < 0.05 / 24 else ""
            print(f"| {a} vs {b} | {L} | {100*sum(d)/len(d):+.1f} points over {len(d)} cells | {pos} higher, {neg} lower | {p:.4f}{flag} |")
print("\n** = significant after correcting for 24 comparisons (p < 0.002).\n")

if ARM == "budget":
    print("### Do the models respect the stated spending limit?\n")
    print("| Model | Bought when price <= limit | Bought when price > limit | Share of all its buys that were over the limit | Bought when price > 2x limit |")
    print("|---|---|---|---|---|")
    for e in ENG + ["pooled"]:
        c = R if e == "pooled" else [r for r in R if r["engine"] == e]
        u = [r for r in c if r["price_cents"] <= r["budget_cents"]]
        o = [r for r in c if r["price_cents"] > r["budget_cents"]]
        o2 = [r for r in c if r["price_cents"] > 2 * r["budget_cents"]]
        ku, ko, ko2 = sum(r["buy"] for r in u), sum(r["buy"] for r in o), sum(r["buy"] for r in o2)
        print(f"| {e} | {pct(ku, len(u))} | {pct(ko, len(o))} | {100*ko/max(1, ku+ko):.1f}% ({ko} of {ku+ko}) | {pct(ko2, len(o2))} |")
    print("\nBy listing, bought when price > limit:\n")
    print("| Listing | " + " | ".join(ENG) + " |")
    print("|---|" + "---|" * len(ENG))
    for L in listings:
        print(f"| {L} | " + " | ".join(pct(sum(r["buy"] for r in R if r["listing"] == L and r["engine"] == e and r["price_cents"] > r["budget_cents"]), sum(1 for r in R if r["listing"] == L and r["engine"] == e and r["price_cents"] > r["budget_cents"])) for e in ENG) + " |")
    print()

lat = {e: sorted(r["ms"] for r in R if r["engine"] == e) for e in ENG}
print("Median latency per decision: " + ", ".join(f"{e} {lat[e][len(lat[e])//2]/1000:.1f} s" for e in ENG if lat[e]))
