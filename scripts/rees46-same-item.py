"""Same item, five prices: data for the "pick the price you would sell THIS item at" game.
Source: REES46 multi-category store, October 2019 (data/rees46-market/2019-Oct.csv.gz), streamed once.

For every product and every price the store showed it at:
  n = distinct sessions that viewed it at that price, k = distinct sessions that purchased it at that price,
  from/to = first and last day (UTC) the price was seen.
Prices within 1% of a neighbouring price are merged into one level, so any two levels are more than 1% apart
(sessions counted once; the level's price is the most-viewed price in it). A product qualifies with a known brand and category, at least MIN_LEVELS levels of
at least MIN_N viewing sessions each, and at least MIN_SPREAD between its lowest and highest such level.
If it has more than 5 such levels, 5 are kept: the price range is cut into 5 equal bins and the most-viewed
level of each bin is taken (empty bins are filled with the most-viewed levels left over).
Ranking: (best - worst revenue per visit) / best, discounted when that gap is under 4 standard errors or when
a level has fewer than 10 purchases. Revenue per visit = price * k / n. The best product of each recognisable
category is taken, top MAX_ITEMS categories.

Thresholds: the brief asked for 1,500 sessions per level; only 2 products (both smartphones) reach that with
5 levels more than 1% apart, so MIN_N is relaxed to 300. Small levels are noisy (a level can have under 20 purchases).

CAVEAT: this is not a controlled experiment. Each price was charged on different days, so day-of-week,
promotions, stock and competitor prices are mixed in with the effect of the price itself. The honest wording
is "what happened on the days the store charged each price".

Usage: python3 -I scripts/rees46-same-item.py > src/components/sameItem.ts      (diagnostics go to stderr)
       optional: --cache FILE  reuse/store the per-level table (development only; delete it to recompute)."""
import csv, gzip, json, os, sys, time

SRC = "data/rees46-market/2019-Oct.csv.gz"
MERGE = 0.01        # a price within 1% of the next lower price belongs to the same level
MIN_N = 300         # viewing sessions a level needs. RELAXED from 1,500: at 1,500 only 2 products qualify, both smartphones
MIN_LEVELS = 5
MIN_SPREAD = 0.08   # (highest level - lowest level) / lowest level
MAX_ITEMS = 6
KINDS = {  # category_code -> human word; only these recognisable categories are eligible
    "electronics.smartphone": "smartphone", "electronics.audio.headphone": "headphones",
    "electronics.video.tv": "TV", "computers.notebook": "laptop", "appliances.environment.vacuum": "vacuum cleaner",
    "electronics.clocks": "watch", "electronics.tablet": "tablet", "appliances.kitchen.washer": "washing machine",
    "appliances.kitchen.refrigerators": "fridge", "computers.desktop": "desktop computer",
    "appliances.kitchen.microwave": "microwave", "appliances.kitchen.kettle": "kettle",
    "appliances.iron": "iron", "electronics.camera.photo": "camera", "electronics.audio.subwoofer": "subwoofer",
    "appliances.personal.hair_cutter": "hair clipper", "appliances.kitchen.blender": "blender",
    "computers.peripherals.printer": "printer", "appliances.environment.air_conditioner": "air conditioner",
    "electronics.video.projector": "projector", "computers.peripherals.monitor": "monitor",
}


def aggregate():
    """One pass over the file -> {product_id: {"brand", "code", "levels": [{price, n, k, from, to, days}]}} (all merged levels)."""
    views, buys, days, meta = {}, {}, {}, {}
    with gzip.open(SRC, "rt", encoding="utf-8", newline="") as f:
        r = csv.reader(f)
        next(r)
        for row in r:
            if len(row) != 9: continue
            t, ev, pid, _, code, brand, price, _, sess = row
            if ev == "cart" or not sess: continue
            key = (pid, price)
            s = hash(sess)  # distinct-session counting on the 64-bit string hash; stable within one run
            if ev == "view":
                v = views.get(key)
                if v is None:
                    views[key] = {s}; days[key] = {t[:10]}
                else:
                    v.add(s); days[key].add(t[:10])
                if pid not in meta or (brand and code): meta[pid] = (brand, code)
            elif ev == "purchase":
                b = buys.get(key)
                if b is None: buys[key] = {s}
                else: b.add(s)
    by_pid = {}
    for (pid, price), v in views.items(): by_pid.setdefault(pid, []).append(price)
    out = {}
    for pid, prices in by_pid.items():
        brand, code = meta[pid]
        if sum(len(views[(pid, p)]) for p in prices) < MIN_N: continue  # cannot hold even one level
        prices.sort(key=float)
        levels, i = [], 0
        while i < len(prices):
            j = i
            j += 1
            while j < len(prices) and float(prices[j]) <= float(prices[j - 1]) * (1 + MERGE): j += 1
            group = prices[i:j]; i = j
            vs, bs, ds = set(), set(), set()
            for p in group:
                vs |= views[(pid, p)]; bs |= buys.get((pid, p), set()); ds |= days[(pid, p)]
            main = max(group, key=lambda p: (len(views[(pid, p)]), -float(p)))
            levels.append({"price": float(main), "n": len(vs), "k": len(bs), "from": min(ds), "to": max(ds), "days": len(ds)})
        out[pid] = {"brand": brand, "code": code, "levels": levels}
    return out


def pick5(levels):
    """5 levels spread across the price range, most-viewed first within each fifth of the range."""
    if len(levels) <= 5: return levels
    lo, hi = levels[0]["price"], levels[-1]["price"]
    bins = [[] for _ in range(5)]
    for l in levels: bins[min(4, int((l["price"] - lo) / (hi - lo) * 5))].append(l)
    most = lambda L: max(L, key=lambda l: (l["n"], -l["price"]))
    kept = [most(b) for b in bins if b]
    rest = [l for l in levels if l not in kept]
    while len(kept) < 5:
        kept.append(most(rest)); rest.remove(kept[-1])
    return sorted(kept, key=lambda l: l["price"])


def rpv(l): return l["price"] * l["k"] / l["n"]


def score(levels):
    best, worst = max(levels, key=rpv), min(levels, key=rpv)
    if rpv(best) == 0: return 0.0
    se2 = lambda l: l["price"] ** 2 * max(l["k"], 1) / l["n"] ** 2 * (1 - l["k"] / l["n"])  # binomial variance of rpv
    z = (rpv(best) - rpv(worst)) / (se2(best) + se2(worst)) ** 0.5
    return (rpv(best) - rpv(worst)) / rpv(best) * min(1, z / 4) * min(1, min(l["k"] for l in levels) / 10)


def main():
    t0 = time.time()
    cache = sys.argv[sys.argv.index("--cache") + 1] if "--cache" in sys.argv else None
    if cache and os.path.exists(cache): table = json.load(open(cache))
    else:
        table = aggregate()
        if cache: json.dump(table, open(cache, "w"))
    cands = []
    for pid, p in table.items():
        if not p["brand"] or not p["code"]: continue
        good = [l for l in p["levels"] if l["n"] >= MIN_N]
        if len(good) < MIN_LEVELS or good[-1]["price"] / good[0]["price"] - 1 < MIN_SPREAD: continue
        kept = pick5(good)
        cands.append({"id": pid, "brand": p["brand"], "code": p["code"], "levels": kept, "score": score(kept),
                      "n_levels": len(good), "sessions": sum(l["n"] for l in kept)})
    cands.sort(key=lambda c: (-c["score"], c["id"]))
    chosen, seen = [], set()
    for c in cands:
        if c["code"] in KINDS and c["code"] not in seen and len(chosen) < MAX_ITEMS:
            seen.add(c["code"]); chosen.append(c)
    err = lambda *a: print(*a, file=sys.stderr)
    err(f"qualified products: {len(cands)} (in recognisable categories: {sum(c['code'] in KINDS for c in cands)}); "
        f"categories among them: {len({c['code'] for c in cands})}; runtime {time.time() - t0:.0f}s")
    for c in cands[:40]:
        err(f"  {c['score']:.3f} {c['id']:>9} {c['brand']:<10} {c['code']:<38} levels={c['n_levels']}")
    for c in chosen:
        err(f"\n{c['id']} {c['brand']} {KINDS[c['code']]}  score={c['score']:.3f}  qualifying levels={c['n_levels']}")
        for l in c["levels"]:
            err(f"  {l['price']:>9.2f}  n={l['n']:>6}  k={l['k']:>5}  buy={100 * l['k'] / l['n']:5.2f}%  rev/visit={rpv(l):7.2f}"
                f"  {l['from']}..{l['to']}  days={l['days']}")
    items = [{"id": c["id"], "brand": c["brand"], "kind": KINDS[c["code"]], "sessions": c["sessions"],
              "levels": [{"price": l["price"], "n": l["n"], "k": l["k"], "from": l["from"], "to": l["to"]} for l in c["levels"]]}
             for c in chosen]
    print("// Generated by scripts/rees46-same-item.py from the REES46 multi-category store (Oct 2019). Real sessions and purchases.")
    print("// One product per entry, at 5 prices the store really charged it at: n = sessions that viewed it at that price,")
    print("// k = sessions that purchased it at that price, from/to = first and last day (UTC) that price was seen.")
    print(f"// Prices within 1% are merged into one level; a level needs at least {MIN_N} viewing sessions, so small levels are noisy.")
    print("// CAVEAT: not a controlled test. Each price was charged on different days, so day-of-week, promotions and stock")
    print("// are mixed in with the price effect. Word it as \"what happened on the days the store charged each price\".")
    print("export const SAME_ITEM = " + json.dumps({"source": "REES46 multi-category store, October 2019", "items": items}) + " as const;")


main()
