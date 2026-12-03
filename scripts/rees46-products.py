"""Per-product table from REES46 (real cosmetics shop, Oct 2019): product, category, median price, sessions that viewed it,
sessions that bought it. Writes data/rees46/products.json for the policy test. Usage: python3 -I scripts/rees46-products.py data/rees46/2019-Oct.csv.gz"""
import csv, gzip, json, sys
from collections import defaultdict
views = defaultdict(set); buys = defaultdict(set); prices = defaultdict(list); cat = {}
with gzip.open(sys.argv[1], "rt", newline="") as f:
    for row in csv.DictReader(f):
        pid = row["product_id"]; s = row["user_session"]
        if row["event_type"] == "view":
            views[pid].add(s); cat[pid] = row["category_id"]
            try: prices[pid].append(float(row["price"]))
            except ValueError: pass
        elif row["event_type"] == "purchase": buys[pid].add(s)
out = []
for pid, vs in views.items():
    if len(vs) < 50 or not prices[pid]: continue
    p = sorted(prices[pid])[len(prices[pid]) // 2]
    if p <= 0: continue
    out.append({"id": pid, "cat": cat[pid], "price": p, "n": len(vs), "k": len(buys[pid] & vs)})
json.dump(out, open(sys.argv[2] if len(sys.argv) > 2 else "data/rees46/products.json", "w"))
print(len(out), "products with >= 50 views")
