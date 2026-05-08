import { describe, it, expect } from "vitest";

describe("Project Setup", () => {
  it("should have vitest configured correctly", () => {
    expect(true).toBe(true);
  });

  it("should resolve path aliases", async () => {
    // Verify that the @ alias resolves correctly
    const healthModule = await import("@/app/api/health/route");
    expect(healthModule.GET).toBeDefined();
  });
});
