import { describe, expect, it } from "vitest";
import { aegis } from "../store";

describe("store smoke", () => {
  it("loads initial state", () => {
    expect(aegis.getState().hero.xp.str).toBe(0);
  });
});
