"""Add brand and category_code to a REES46 per-product table (one more pass over the events file).
Usage: python3 -I scripts/rees46-names.py <events.csv.gz> <products.json>"""
import csv, gzip, json, sys
P = json.load(open(sys.argv[2])); want = {p["id"]: p for p in P}; left = len(want)
with gzip.open(sys.argv[1], "rt", newline="") as f:
    for row in csv.DictReader(f):
        p = want.get(row["product_id"])
        if p is not None and "brand" not in p:
            p["brand"] = row["brand"]; p["code"] = row["category_code"]; left -= 1
            if left == 0: break
json.dump(P, open(sys.argv[2], "w")); print("named", len(P) - left, "of", len(P))
