import { expect, test } from "vitest";
import { Need } from "@/contracts";
import { needsLane } from "@/needs";

test("founder text becomes a valid need with a stable id (mock)", async () => {
  const a = await needsLane.fromFounder({ text: "  a planner for dog walkers ", tree_id: "t1" });
  const b = await needsLane.fromFounder({ text: "a planner for dog walkers", tree_id: "t1" });
  expect(() => Need.parse(a)).not.toThrow();
  expect(a.text).toBe("a planner for dog walkers");
  expect(a.id).toBe(b.id);
  expect(a.origin).toBe("founder");
});

test("founder input needs text or url", async () => {
  await expect(needsLane.fromFounder({ tree_id: "t1" })).rejects.toThrow();
});

test("discovery returns up to limit needs with sources (mock)", async () => {
  const ns = await needsLane.discover({ limit: 3 });
  expect(ns).toHaveLength(3);
  for (const n of ns) expect(() => Need.parse({ ...n, tree_id: "t" })).not.toThrow();
  expect(ns.every((n) => n.source_url && n.origin === "discovery")).toBe(true);
});
