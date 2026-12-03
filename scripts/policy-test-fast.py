"""Fast numpy version of scripts/policy-test-rees46.py: same product pools (same seed), same policies, same score.
All trials run at once as arrays, so 3,000 trials take minutes instead of hours. The visit noise differs from the
pure-Python script (different random generator), so results agree within noise, not digit for digit.
Policies and constants: see scripts/policy-test-rees46.py and docs/LAUNCH_RULE.md.

Usage:
  python3 -I scripts/policy-test-fast.py [visits_per_round] [rounds] [trials] [products.json]
      prints the table, plus the margin of thompson_pooled_sharp over the best A/B test with a paired bootstrap standard error
  python3 -I scripts/policy-test-fast.py 100 20 3000 --write
      runs the three datasets and writes data/rees46/baselines.json (curves, revenue, top 3, margins)
      and src/components/raceData.ts (the app's chart and table)"""
import json, random, sys
from collections import defaultdict
import numpy as np

M0, K0 = 0.0286, 80  # prior, same as the pure-Python script
SHARP = 4            # tuned on cosmetics Oct only
KH = 80              # not tuned
DRAWS = 400
CHUNK = 500          # trials per array batch (memory)
POLS = ["oracle", "random", "top_price", "old_kill", "post_kill", "spend_kill", "ab_10", "ab_20", "ab_30", "ab_50", "thompson",
        "thompson_prop", "thompson_sharp", "thompson_pooled_sharp"]
ABS = ["ab_10", "ab_20", "ab_30", "ab_50"]
OURS = "thompson_pooled_sharp"
DATASETS = {"oct": "data/rees46/products.json", "nov": "data/rees46/products-nov.json", "market": "data/rees46-market/products.json"}


def pools(path, T):
    """The same 24-product pools as the pure-Python script (random.Random(1), same call order)."""
    P = json.load(open(path))
    bycat = defaultdict(list)
    for p in P: bycat[p["cat"]].append(p)
    cats = [c for c, L in bycat.items() if len(L) >= 24]
    rng = random.Random(1); rate = []; price = []
    for _ in range(T):
        pool = rng.sample(bycat[rng.choice(cats)], 24)
        rate.append([p["k"] / p["n"] for p in pool]); price.append([p["price"] for p in pool])
    return np.array(rate), np.array(price, dtype=float), len(cats)


def split(pos, m, V):
    """Round-robin V visits over a live list: pos = place in the list (-1 = not live), m = list length."""
    m = m[:, None]
    return np.where(pos >= 0, V // m + (pos < V % m), 0).astype(np.int64)


def mask_pos(mask):
    return np.where(mask, np.cumsum(mask, 1) - 1, -1)


def wins(g, n, k, price, m0, sharp):
    """How often each product has the highest price x conversion draw, out of DRAWS Thompson draws."""
    a = sharp * (m0 * K0 + k); b = sharp * ((1 - m0) * K0 + n - k)
    d = g.beta(a[:, None, :], b[:, None, :], size=(n.shape[0], DRAWS, 24)) * price[:, None, :]
    idx = d.argmax(2)
    return np.stack([(idx == j).sum(1) for j in range(24)], 1)


def refill(g, live, dead, kill):
    """Kill the marked live products and replace each with a random product that is neither dead nor live."""
    dead |= kill
    fresh = ~dead & ~live
    live &= ~kill
    key = np.where(fresh, g.random(live.shape), 2.0)
    rank = key.argsort(1).argsort(1)
    live |= fresh & (rank < kill.sum(1)[:, None])


def run(policy, rate, price, V, R, seed):
    """One policy on a batch of trials. Returns per-trial cumulative revenue after each round (T, R) and final-pick-in-top-3 (T,)."""
    g = np.random.default_rng(seed)
    T = rate.shape[0]; rows = np.arange(T)
    n = np.zeros((T, 24)); k = np.zeros((T, 24)); rev = np.zeros(T); cum = np.zeros((T, R))
    rp = rate * price
    best = rp.argmax(1)
    live = np.zeros((T, 24), bool); dead = np.zeros((T, 24), bool)
    live[rows[:, None], g.random((T, 24)).argsort(1)[:, :5]] = True  # 5 at random
    if policy.startswith("ab_"): live[:] = True
    if policy == "top_price":
        live[:] = False; live[rows[:, None], np.argsort(-price, 1, kind="stable")[:, :5]] = True
    if policy == "oracle":
        live[:] = False; live[rows, best] = True
    sharp = SHARP if policy in ("thompson_sharp", OURS) else 1
    m0 = np.full((T, 1), M0)
    for r in range(R):
        if policy.startswith("thompson"):
            if policy == OURS: m0 = (M0 * KH + k.sum(1, keepdims=True)) / (KH + n.sum(1, keepdims=True))
            w = wins(g, n, k, price, m0, sharp)
            if policy == "thompson":  # fewest products covering 90% of the wins, 2 to 5, even split
                order = np.argsort(-w, 1, kind="stable")
                acc = np.take_along_axis(w, order, 1).cumsum(1)
                m = np.clip((acc < 0.9 * DRAWS).sum(1) + 1, 2, 5)
                place = np.empty((T, 24), np.int64); np.put_along_axis(place, order, np.broadcast_to(np.arange(24), (T, 24)), 1)
                c = split(np.where(place < m[:, None], place, -1), m, V)
            else:  # visits in proportion to the wins
                c = g.multinomial(V, w / DRAWS)
        else:
            empty = ~live.any(1)
            if empty.any():  # everything killed: relaunch one that is not dead (or any)
                ok = np.where((~dead).any(1, keepdims=True), ~dead, True)
                pick = np.where(ok, g.random((T, 24)), 2.0).argmin(1)
                live[rows[empty], pick[empty]] = True
            c = split(mask_pos(live), live.sum(1), V)
        s = g.binomial(c, rate)
        n += c; k += s; rev += (s * price).sum(1); cum[:, r] = rev
        if policy == "spend_kill":
            refill(g, live, dead, live & (k == 0) & (n >= 70))
        if policy.startswith("ab_") and (r + 1) >= int(policy[3:]) / 100 * R:
            est = np.where(n > 0, k / np.maximum(n, 1), 0) * price
            live[:] = False; live[rows, est.argmax(1)] = True
        if policy in ("old_kill", "post_kill"):
            mean = (M0 * K0 + k) / (K0 + n)
            top = np.where(live, mean, -1).max(1, keepdims=True)
            if policy == "old_kill": kill = live & (n >= 3) & (k == 0)
            else:
                low = (g.beta((1 + k)[:, None, :], (1 + n - k)[:, None, :], size=(T, 300, 24)) < 0.5 * top[:, None, :]).mean(1)
                kill = live & (n >= 3) & (mean < top) & (low > 0.9)
            refill(g, live, dead, kill)
    if policy == OURS: m0 = (M0 * KH + k.sum(1, keepdims=True)) / (KH + n.sum(1, keepdims=True))
    final = best if policy == "oracle" else ((m0 * K0 + k) / (K0 + n) * price).argmax(1)
    top3 = np.argsort(-rp, 1, kind="stable")[:, :3]
    return cum, (top3 == final[:, None]).any(1)


def boot_se(diff, oracle, B=1000, seed=5):
    """Paired bootstrap over trials: standard error of 100 * sum(diff) / sum(oracle)."""
    g = np.random.default_rng(seed); T = len(diff); out = np.empty(B)
    for b in range(B):
        i = g.integers(0, T, T); out[b] = 100 * diff[i].sum() / oracle[i].sum()
    return float(out.std())


def test(path, V, R, T):
    rate, price, ncats = pools(path, T)
    cum = {}; hit = {}
    for pi, pol in enumerate(POLS):
        parts = [run(pol, rate[a:a + CHUNK], price[a:a + CHUNK], V, R, [pi, a]) for a in range(0, T, CHUNK)]
        cum[pol] = np.concatenate([p[0] for p in parts]); hit[pol] = np.concatenate([p[1] for p in parts])
    o = cum["oracle"][:, -1]
    rev = {p: float(cum[p][:, -1].sum() / o.sum()) for p in POLS}
    top3 = {p: float(hit[p].mean()) for p in POLS}
    best_ab = max(ABS, key=lambda p: rev[p])  # tuned in hindsight on this dataset: favours A/B
    diff = cum[OURS][:, -1] - cum[best_ab][:, -1]
    return {"trials": T, "visits_per_round": V, "rounds": R, "categories": ncats, "best_ab": best_ab,
            "curves": {p: [float(x) for x in cum[p].mean(0)] for p in POLS}, "rev": rev, "top3": top3,
            "margin": {"policy": OURS, "against": best_ab, "points": float(100 * diff.sum() / o.sum()), "se": boot_se(diff, o),
                       "top3_se": float(100 * np.sqrt(top3[OURS] * (1 - top3[OURS]) / T))}}


def show(res):
    print(f"{res['trials']} trials, {res['visits_per_round']} visits per round, {res['rounds']} rounds; {res['categories']} real categories; products' real conversion (numpy)")
    for pol in POLS[1:] + ["oracle"]:
        print(f"  {pol:21s} revenue {100*res['rev'][pol]:5.1f}% of oracle   final pick in true top 3: {100*res['top3'][pol]:5.1f}%")
    m = res["margin"]
    print(f"  {OURS} against the best A/B test ({m['against']}, tuned in hindsight): {m['points']:+.1f} points of revenue (se {m['se']:.1f}, paired bootstrap)")


def race_ts(all_res):
    """src/components/raceData.ts: curves for the chart (cosmetics Oct) and the measured table for all three datasets."""
    sets = ["oct", "nov", "market"]; oct_ = all_res["oct"]
    keys = {"oracle": "oracle", "random": "random", "spend_kill": "spend_kill", "top_price": "top_price", "ab": oct_["best_ab"], OURS: OURS}
    race = {name: [round(x, 1) for x in oct_["curves"][pol]] for name, pol in keys.items()}
    def row(pol): return {"rev": [round(100 * all_res[s]["rev"][pol(s)], 1) for s in sets], "top3": [round(100 * all_res[s]["top3"][pol(s)]) for s in sets]}
    measured = {name: row(lambda s, p=pol: p) for name, pol in
                [("random", "random"), ("spend_kill", "spend_kill"), ("top_price", "top_price"), ("thompson", "thompson"), (OURS, OURS)]}
    measured["ab"] = row(lambda s: all_res[s]["best_ab"])
    meta = {"trials": oct_["trials"], "visits": oct_["visits_per_round"] * oct_["rounds"],
            "abSplit": [int(all_res[s]["best_ab"][3:]) for s in sets],
            "margin": [round(all_res[s]["margin"]["points"], 1) for s in sets], "marginSe": [round(all_res[s]["margin"]["se"], 1) for s in sets]}
    V, R, T = oct_["visits_per_round"], oct_["rounds"], oct_["trials"]
    return (f"// Generated by scripts/policy-test-fast.py {V} {R} {T} --write (also writes data/rees46/baselines.json). Do not edit by hand.\n"
            f"// Average cumulative revenue ($) after each {V} simulated visits at real conversion rates, {T:,} trials, REES46 cosmetics Oct 2019.\n"
            f"// `ab` is an A/B test with its split tuned in hindsight per dataset. `thompson_pooled_sharp` is Primordial's launch rule (docs/LAUNCH_RULE.md).\n"
            f"export const RACE: Record<string, number[]> = {json.dumps(race)};\n"
            "// Measured, per dataset [cosmetics Oct, cosmetics Nov (hold-out), second shop]: revenue as % of best possible, and % of trials whose final\n"
            "// pick is truly top 3. `thompson` is the old rule (2 to 5 live, even split).\n"
            f"export const MEASURED = {json.dumps(measured)};\n"
            "// margin = revenue of thompson_pooled_sharp minus the best A/B test, in points of best possible; marginSe = paired bootstrap standard error.\n"
            f"export const META = {json.dumps(meta)};\n")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    V = int(args[0]) if len(args) > 0 else 100
    R = int(args[1]) if len(args) > 1 else 20
    T = int(args[2]) if len(args) > 2 else 3000
    if "--write" in sys.argv:
        out = {}
        for name, path in DATASETS.items():
            out[name] = test(path, V, R, T); print(name); show(out[name]); sys.stdout.flush()
        json.dump(out, open("data/rees46/baselines.json", "w"))
        open("src/components/raceData.ts", "w").write(race_ts(out))
        print("wrote data/rees46/baselines.json and src/components/raceData.ts")
    else:
        show(test(args[3] if len(args) > 3 else DATASETS["oct"], V, R, T))
