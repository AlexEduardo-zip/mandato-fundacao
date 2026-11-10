import { describe, expect, it } from "vitest";
import { CLI_READY } from "./index.js";

describe("cli", () => {
  it("exports its entry points", () => {
    expect(CLI_READY).toBe(true);
  });
});
