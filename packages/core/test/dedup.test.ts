import { describe, it, expect } from "vitest";
import { dedupWithinBatch, filterExisting } from "../src/dedup.js";

const n = (id: string) => ({ sourceId: id, type: "chat", source: "chatgpt", title: id, date: "2026-07-14", body: "", media: [], links: [], raw: {} }) as any;

describe("dedup", () => {
  it("removes duplicate sourceIds within a batch", () => {
    expect(dedupWithinBatch([n("a"), n("a"), n("b")]).map(x => x.sourceId)).toEqual(["a", "b"]);
  });
  it("splits fresh vs already-in-vault", () => {
    const { fresh, skipped } = filterExisting([n("a"), n("b")], new Set(["a"]));
    expect(fresh.map(x => x.sourceId)).toEqual(["b"]);
    expect(skipped.map(x => x.sourceId)).toEqual(["a"]);
  });
});
