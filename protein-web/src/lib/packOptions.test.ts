import { describe, it, expect } from "vitest";
import { packCount, flavourKey, packOptionsFor, PackVariant } from "./packOptions";

const v = (id: string, variant_name: string, net_weight_g: number): PackVariant => ({ id, variant_name, net_weight_g });

describe("packCount", () => {
  it("reads single items as 1", () => {
    expect(packCount("Single bar (50g)")).toBe(1);
    expect(packCount("Chocolate Brownie (Single bar, 65g)")).toBe(1);
    expect(packCount("Blueberry 180ml")).toBe(1);
  });
  it("reads pack counts from the common name shapes", () => {
    expect(packCount("Pack of 8 x 50g")).toBe(8);
    expect(packCount("Box of 5 (67g bars)")).toBe(5);
    expect(packCount("Kesar Pista Kulfi 1kg x 2")).toBe(2);
    expect(packCount("Pista Kulfi 2 x 1kg")).toBe(2);
    expect(packCount("Chocolate 30 Sachets")).toBe(30);
  });
});

describe("flavourKey", () => {
  it("drops pack and size words so the same flavour matches", () => {
    expect(flavourKey("Single bar (50g)")).toBe(flavourKey("Pack of 8 x 50g"));
    expect(flavourKey("Chocolate Brownie (Single bar, 65g)")).toBe("chocolate brownie");
    expect(flavourKey("Chocolate Brownie (Pack of 12)")).toBe("chocolate brownie");
    expect(flavourKey("Mocha Nut Fudge (Pack of 12)")).not.toBe(flavourKey("Chocolate Brownie (Pack of 12)"));
  });
});

describe("packOptionsFor", () => {
  it("offers Single and the pack for a bar card, smallest first", () => {
    const vs = [v("pack", "Pack of 8 x 50g", 400), v("one", "Single bar (50g)", 50)];
    const opts = packOptionsFor(vs, vs[1]);
    expect(opts.map((o) => o.label)).toEqual(["Single", "Pack of 8"]);
    expect(opts[0].variant.id).toBe("one");
  });

  it("only offers packs of the flavour the card is showing", () => {
    const vs = [
      v("cb1", "Chocolate Brownie (Single bar, 65g)", 65),
      v("cb12", "Chocolate Brownie (Pack of 12)", 780),
      v("mf1", "Mocha Nut Fudge (Single bar, 65g)", 65),
      v("mf12", "Mocha Nut Fudge (Pack of 12)", 780),
    ];
    expect(packOptionsFor(vs, vs[0]).map((o) => o.variant.id)).toEqual(["cb1", "cb12"]);
  });

  it("shows nothing for tub sizes or flavours without a multi-unit pack", () => {
    const vs = [v("a", "Chocolate 1kg", 1000), v("b", "Chocolate 2kg", 2000), v("c", "Vanilla 1kg", 1000)];
    expect(packOptionsFor(vs, vs[0])).toEqual([]);
  });

  it("leaves out a pack whose unit is a different item (sachets next to a tub)", () => {
    const vs = [v("tub", "Vanilla Ice Cream 907g (2 lbs)", 907), v("sachets", "Vanilla Ice Cream (Pack of 5)", 165)];
    expect(packOptionsFor(vs, vs[0])).toEqual([]);
  });

  it("returns nothing for a card with one variant", () => {
    const vs = [v("a", "Pack of 8 x 50g", 400)];
    expect(packOptionsFor(vs, vs[0])).toEqual([]);
  });
});
