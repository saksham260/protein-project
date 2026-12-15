import { describe, it, expect } from "vitest";
import { createConcurrencyLimiter } from "./concurrencyLimit";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

describe("createConcurrencyLimiter", () => {
  it("never runs more than the limit at once and runs every task", async () => {
    const run = createConcurrencyLimiter(2);
    let active = 0;
    let peak = 0;
    const gates = [deferred(), deferred(), deferred(), deferred()];
    const results = gates.map((gate, i) =>
      run(async () => {
        active += 1;
        peak = Math.max(peak, active);
        await gate.promise;
        active -= 1;
        return i;
      })
    );
    await Promise.resolve();
    expect(active).toBe(2);
    gates.forEach((g) => g.resolve());
    expect(await Promise.all(results)).toEqual([0, 1, 2, 3]);
    expect(peak).toBe(2);
  });

  it("frees the slot when a task throws", async () => {
    const run = createConcurrencyLimiter(1);
    await expect(run(async () => { throw new Error("boom"); })).rejects.toThrow("boom");
    expect(await run(async () => "next")).toBe("next");
  });

  it("starts waiting tasks in order", async () => {
    const run = createConcurrencyLimiter(1);
    const order: number[] = [];
    const first = deferred();
    const a = run(async () => { await first.promise; order.push(0); });
    const b = run(async () => { order.push(1); });
    const c = run(async () => { order.push(2); });
    first.resolve();
    await Promise.all([a, b, c]);
    expect(order).toEqual([0, 1, 2]);
  });

  it("rejects a limit below 1", () => {
    expect(() => createConcurrencyLimiter(0)).toThrow();
  });
});
