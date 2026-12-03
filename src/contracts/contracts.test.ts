import { expect, test } from "vitest";
import { AppState } from "@/contracts";
import { mockState } from "@/mock/seed";
test("mock state matches contracts and is deterministic", () => {
  expect(() => AppState.parse(mockState())).not.toThrow();
  expect(JSON.stringify(mockState())).toBe(JSON.stringify(mockState()));
});
